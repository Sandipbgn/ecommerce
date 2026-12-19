import type { IncomingHttpHeaders } from 'node:http';
import type { Order, OrderStatus } from '@prisma/client';
import prisma, { Prisma } from '../lib/prisma';
import { env } from '../config/env';
import { HttpError } from '../lib/http-error';
import { logger } from '../lib/logger';
import {
  CapturesRefundRequest,
  VerifyWebhookSignatureRequest,
  client,
  type PayPalRefundResponse,
  type PayPalWebhookVerifyResponse,
} from '../lib/paypal';
import { adjustStock } from './inventory';
import { transitionOrder } from './orders';

const REFUNDABLE_STATUSES = new Set<OrderStatus>(['paid', 'shipped', 'delivered']);

async function lockOrderRow(
  tx: Prisma.TransactionClient,
  orderId: string,
): Promise<{ id: string; status: OrderStatus } | null> {
  const rows = await tx.$queryRaw<Array<{ id: string; status: OrderStatus }>>`
    SELECT "id", "status" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE
  `;
  return rows[0] ?? null;
}

/**
 * Marks an order as paid idempotently inside a transaction, updating its payment identifiers
 * and recording the pending -> paid transition via transitionOrder only once.
 */
export async function markOrderPaid(
  tx: Prisma.TransactionClient,
  orderId: string,
  p: { paypalOrderId?: string; captureId?: string; actorId?: string },
): Promise<{ changed: boolean }> {
  const lockedOrder = await lockOrderRow(tx, orderId);
  if (!lockedOrder) {
    throw new HttpError(404, 'Order not found');
  }

  const payment = await tx.payment.findUnique({ where: { orderId } });

  if (lockedOrder.status !== 'pending') {
    if (lockedOrder.status === 'paid' && payment) {
      const updates: Prisma.PaymentUpdateInput = {};
      if (payment.status === 'pending') {
        updates.status = 'completed';
      }
      if (p.paypalOrderId && !payment.paypalOrderId) {
        updates.paypalOrderId = p.paypalOrderId;
      }
      if (p.paypalOrderId && !payment.transactionId) {
        updates.transactionId = p.paypalOrderId;
      }
      if (p.captureId && !payment.captureId) {
        updates.captureId = p.captureId;
      }
      if (Object.keys(updates).length > 0) {
        await tx.payment.update({
          where: { id: payment.id },
          data: updates,
        });
      }
    }
    return { changed: false };
  }

  if (payment) {
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: 'completed',
        ...(p.paypalOrderId ? { paypalOrderId: p.paypalOrderId } : {}),
        ...(p.paypalOrderId && !payment.transactionId ? { transactionId: p.paypalOrderId } : {}),
        ...(p.captureId ? { captureId: p.captureId } : {}),
      },
    });
  }

  await transitionOrder(tx, orderId, 'paid', {
    actorId: p.actorId,
    note: p.captureId ? `PayPal payment captured (${p.captureId})` : 'PayPal payment captured',
  });

  return { changed: true };
}

/**
 * Refunds a paid/shipped/delivered order through PayPal, transitions local order and payment
 * state to refunded, optionally restocks line items, and writes an AuditLog row.
 */
export async function refundOrder(
  orderId: string,
  actor: { id: string },
  opts: { reason?: string; restock: boolean },
): Promise<Order> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: true,
      payments: true,
    },
  });

  if (!order) {
    throw new HttpError(404, 'Order not found');
  }

  if (order.status === 'refunded') {
    throw new HttpError(409, 'Order is already refunded');
  }

  if (!REFUNDABLE_STATUSES.has(order.status)) {
    throw new HttpError(409, `Cannot refund order with status: ${order.status}`);
  }

  const payment = order.payments.find((p) => p.status === 'completed');
  if (!payment) {
    throw new HttpError(409, 'No completed payment found for this order');
  }

  if (!payment.captureId) {
    throw new HttpError(400, 'Payment does not have a PayPal capture ID');
  }

  const request = new CapturesRefundRequest(payment.captureId);
  request.prefer('return=representation');
  request.requestBody(opts.reason ? { note_to_payer: opts.reason } : {});

  let paypalRefundId: string | undefined;
  let refundStatus: string | undefined;
  try {
    const response = (await client.execute(request)) as { result?: PayPalRefundResponse };
    paypalRefundId = response.result?.id;
    refundStatus = response.result?.status;
  } catch (error) {
    logger.error({ err: error, orderId, captureId: payment.captureId }, 'PayPal refund API error');
    throw new HttpError(502, 'Error refunding PayPal payment');
  }

  if (refundStatus === 'FAILED' || refundStatus === 'CANCELLED') {
    throw new HttpError(502, `PayPal refund failed with status: ${refundStatus}`);
  }

  return prisma.$transaction(async (tx) => {
    const lockedOrder = await lockOrderRow(tx, orderId);
    if (!lockedOrder) {
      throw new HttpError(404, 'Order not found');
    }
    if (lockedOrder.status === 'refunded') {
      throw new HttpError(409, 'Order is already refunded');
    }
    if (!REFUNDABLE_STATUSES.has(lockedOrder.status)) {
      throw new HttpError(409, `Cannot refund order with status: ${lockedOrder.status}`);
    }

    await tx.payment.update({
      where: { id: payment.id },
      data: { status: 'refunded' },
    });

    await transitionOrder(tx, orderId, 'refunded', {
      actorId: actor.id,
      note: opts.reason ?? 'Order refunded by admin',
    });

    if (opts.restock) {
      const sortedItems = [...order.items].sort((a, b) =>
        `${a.productId}:${a.variantId ?? ''}`.localeCompare(`${b.productId}:${b.variantId ?? ''}`),
      );
      for (const item of sortedItems) {
        await adjustStock(tx, {
          productId: item.productId,
          variantId: item.variantId,
          delta: item.quantity,
          reason: 'refund',
          refId: orderId,
          actorId: actor.id,
          note: opts.reason ?? `Restock on refund of order #${order.orderNumber}`,
        });
      }
    }

    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: 'refund',
        entity: 'order',
        entityId: orderId,
        meta: {
          reason: opts.reason ?? null,
          restock: opts.restock,
          paymentId: payment.id,
          captureId: payment.captureId,
          paypalRefundId: paypalRefundId ?? null,
        },
      },
    });

    return tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: {
        items: true,
        payments: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        user: { select: { id: true, name: true, email: true } },
      },
    });
  });
}

function getHeaderString(headers: IncomingHttpHeaders, key: string): string | null {
  const value = headers[key];
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim();
  }
  return null;
}

/**
 * Verifies a PayPal webhook request against PayPal's verify-webhook-signature API.
 */
export async function verifyWebhook(
  headers: IncomingHttpHeaders,
  rawBody: Buffer,
): Promise<boolean> {
  const authAlgo = getHeaderString(headers, 'paypal-auth-algo');
  const certUrl = getHeaderString(headers, 'paypal-cert-url');
  const transmissionId = getHeaderString(headers, 'paypal-transmission-id');
  const transmissionSig = getHeaderString(headers, 'paypal-transmission-sig');
  const transmissionTime = getHeaderString(headers, 'paypal-transmission-time');

  if (!authAlgo || !certUrl || !transmissionId || !transmissionSig || !transmissionTime) {
    return false;
  }

  if (rawBody.length === 0) {
    return false;
  }

  let webhookEvent: unknown;
  try {
    webhookEvent = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return false;
  }

  if (!webhookEvent || typeof webhookEvent !== 'object' || Array.isArray(webhookEvent)) {
    return false;
  }

  const request = new VerifyWebhookSignatureRequest({
    auth_algo: authAlgo,
    cert_url: certUrl,
    transmission_id: transmissionId,
    transmission_sig: transmissionSig,
    transmission_time: transmissionTime,
    webhook_id: env.PAYPAL_WEBHOOK_ID,
    webhook_event: webhookEvent,
  });

  try {
    const response = (await client.execute(request)) as {
      result?: PayPalWebhookVerifyResponse;
    };
    return response.result?.verification_status === 'SUCCESS';
  } catch (error) {
    logger.warn({ err: error }, 'PayPal webhook signature verification request failed');
    return false;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function getString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function extractCaptureIdFromLinks(links: unknown): string | undefined {
  if (!Array.isArray(links)) return undefined;
  for (const item of links) {
    const rec = asRecord(item);
    if (rec && rec.rel === 'up' && typeof rec.href === 'string') {
      const match = /\/captures\/([^/?]+)/.exec(rec.href);
      if (match?.[1]) {
        return match[1];
      }
    }
  }
  return undefined;
}

function extractResourceIdentifiers(
  eventType: string,
  resource: unknown,
): { captureId?: string; paypalOrderId?: string; localOrderId?: string } {
  const res = asRecord(resource);
  if (!res) return {};

  const supplementary = asRecord(res.supplementary_data);
  const relatedIds = asRecord(supplementary?.related_ids);
  const paypalOrderId = getString(relatedIds?.order_id);
  const localOrderId = getString(res.custom_id);

  if (eventType === 'PAYMENT.CAPTURE.REFUNDED') {
    const captureId =
      getString(res.capture_id) ??
      extractCaptureIdFromLinks(res.links) ??
      getString(res.id);
    return { captureId, paypalOrderId, localOrderId };
  }

  return {
    captureId: getString(res.id),
    paypalOrderId,
    localOrderId,
  };
}

/**
 * Processes a verified PayPal webhook event idempotently using WebhookEvent PK deduplication.
 */
export async function handleWebhookEvent(event: {
  id: string;
  event_type: string;
  resource: unknown;
}): Promise<void> {
  try {
    await prisma.$transaction(async (tx) => {
      await tx.webhookEvent.create({
        data: {
          id: event.id,
          type: event.event_type,
        },
      });

      const { captureId, paypalOrderId, localOrderId } = extractResourceIdentifiers(
        event.event_type,
        event.resource,
      );

      const conditions: Prisma.PaymentWhereInput[] = [];
      if (captureId) conditions.push({ captureId });
      if (paypalOrderId) {
        conditions.push({ paypalOrderId });
        conditions.push({ transactionId: paypalOrderId });
      }
      if (localOrderId) conditions.push({ orderId: localOrderId });

      if (conditions.length === 0) {
        logger.warn({ eventId: event.id, eventType: event.event_type }, 'Webhook missing payment identifiers');
        return;
      }

      const payment = await tx.payment.findFirst({
        where: { OR: conditions },
        include: { order: true },
      });

      if (!payment) {
        logger.warn(
          { eventId: event.id, eventType: event.event_type, captureId, paypalOrderId, localOrderId },
          'Webhook payment record not found',
        );
        return;
      }

      if (event.event_type === 'PAYMENT.CAPTURE.COMPLETED') {
        await markOrderPaid(tx, payment.orderId, { paypalOrderId, captureId });
      } else if (event.event_type === 'PAYMENT.CAPTURE.DENIED') {
        await tx.payment.updateMany({
          where: { id: payment.id, status: 'pending' },
          data: { status: 'failed' },
        });
      } else if (event.event_type === 'PAYMENT.CAPTURE.REFUNDED') {
        const lockedOrder = await lockOrderRow(tx, payment.orderId);
        if (!lockedOrder || lockedOrder.status === 'refunded') {
          return;
        }
        if (REFUNDABLE_STATUSES.has(lockedOrder.status)) {
          await tx.payment.update({
            where: { id: payment.id },
            data: { status: 'refunded' },
          });
          await transitionOrder(tx, payment.orderId, 'refunded', {
            note: 'PayPal capture refunded via webhook',
          });
        }
      }
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return;
    }
    throw error;
  }
}
