import type { RequestHandler } from 'express';
import type { Prisma } from '@prisma/client';
import prisma from '../lib/prisma';
import {
  OrdersCaptureRequest,
  OrdersCreateRequest,
  OrdersGetRequest,
  client,
  extractCaptureId,
  type PayPalOrderResponse,
} from '../lib/paypal';
import { env } from '../config/env';
import { HttpError } from '../lib/http-error';
import { logger } from '../lib/logger';
import { markOrderPaid, refundOrder } from '../services/payments';
import type {
  CapturePaymentBody,
  InitiatePaymentBody,
  RefundOrderBody,
  RefundOrderParams,
  VerifyPaymentStatusQuery,
} from '../schemas/payment.schema';

export { getPaymentById, getUserPayments } from './payment-history.controller';

const ALREADY_PAID_ORDER_STATUSES = new Set(['paid', 'shipped', 'delivered']);
const PENDING_PAYPAL_STATUSES = new Set([
  'CREATED',
  'SAVED',
  'APPROVED',
  'PAYER_ACTION_REQUIRED',
]);

/**
 * Initiates a PayPal Checkout order for a user's pending order.
 */
export const initiatePayment: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new HttpError(401, 'Not authorized');
  }
  const userId = req.user.id;
  const { orderId } = req.valid?.body as InitiatePaymentBody;

  const order = await prisma.order.findFirst({
    where: { id: orderId, userId },
  });

  if (!order) {
    throw new HttpError(404, 'Order not found');
  }

  if (order.status !== 'pending') {
    throw new HttpError(400, `Cannot process payment for order with status: ${order.status}`);
  }

  const existingPayment = await prisma.payment.findUnique({
    where: { orderId },
  });

  if (existingPayment && existingPayment.status !== 'failed') {
    throw new HttpError(400, 'Payment already exists for this order');
  }

  const request = new OrdersCreateRequest();
  request.prefer('return=representation');
  request.requestBody({
    intent: 'CAPTURE',
    purchase_units: [
      {
        amount: {
          currency_code: 'USD',
          value: order.totalPrice.toFixed(2),
        },
        reference_id: orderId,
        custom_id: orderId,
      },
    ],
    application_context: {
      brand_name: 'E-Commerce Store',
      landing_page: 'BILLING',
      user_action: 'PAY_NOW',
      return_url: `${env.FRONTEND_URL}/payment/success`,
      cancel_url: `${env.FRONTEND_URL}/payment/cancel`,
    },
  });

  let paypalOrder: { result: PayPalOrderResponse };
  try {
    paypalOrder = (await client.execute(request)) as { result: PayPalOrderResponse };
  } catch (error) {
    logger.error({ err: error, orderId }, 'PayPal API error during payment initiation');
    throw new HttpError(502, 'Error initiating PayPal payment');
  }

  const approvalUrl = paypalOrder.result.links?.find((link) => link.rel === 'approve')?.href;
  if (!approvalUrl) {
    logger.error({ orderId, paypalOrderId: paypalOrder.result.id }, 'Missing PayPal approval URL');
    throw new HttpError(502, 'Missing PayPal approval URL');
  }

  const paypalOrderId = paypalOrder.result.id;
  const payment = existingPayment
    ? await prisma.payment.update({
        where: { id: existingPayment.id },
        data: {
          amount: order.totalPrice,
          status: 'pending',
          transactionId: paypalOrderId,
          paypalOrderId,
          captureId: null,
        },
      })
    : await prisma.payment.create({
        data: {
          orderId,
          userId,
          amount: order.totalPrice,
          status: 'pending',
          transactionId: paypalOrderId,
          paypalOrderId,
        },
      });

  res.status(200).json({
    message: 'Payment initiated successfully',
    data: {
      paymentId: payment.id,
      transactionId: paypalOrderId,
      paypalOrderId,
      approvalUrl,
    },
  });
};

/**
 * Verifies payment status against PayPal by token or legacy transactionId.
 */
export const verifyPaymentStatus: RequestHandler = async (req, res) => {
  const { token, transactionId } = req.valid?.query as VerifyPaymentStatusQuery;
  const ref = (token ?? transactionId)!;

  const payment = await prisma.payment.findFirst({
    where: {
      OR: [{ paypalOrderId: ref }, { transactionId: ref }],
    },
    include: { order: true },
  });

  if (!payment) {
    throw new HttpError(404, 'Payment not found');
  }

  const request = new OrdersGetRequest(ref);
  let paypalOrder: { result: PayPalOrderResponse };
  try {
    paypalOrder = (await client.execute(request)) as { result: PayPalOrderResponse };
  } catch (error) {
    logger.error({ err: error, ref }, 'PayPal API error verifying payment status');
    throw new HttpError(502, 'Error verifying PayPal payment status');
  }

  const paypalStatus = paypalOrder.result.status;

  if (paypalStatus === 'COMPLETED') {
    const captureId = extractCaptureId(paypalOrder.result);
    await prisma.$transaction(async (tx) => {
      await markOrderPaid(tx, payment.orderId, {
        paypalOrderId: ref,
        captureId,
        actorId: payment.userId,
      });
    });
  } else if (!paypalStatus || !PENDING_PAYPAL_STATUSES.has(paypalStatus)) {
    await prisma.payment.updateMany({
      where: { id: payment.id, status: 'pending' },
      data: { status: 'failed' },
    });
  }

  const updatedPayment = await prisma.payment.findUniqueOrThrow({
    where: { id: payment.id },
    include: { order: true },
  });

  res.status(200).json({
    message: 'Payment status verified',
    data: {
      ...updatedPayment,
      paymentId: updatedPayment.id,
      transactionId: updatedPayment.transactionId ?? ref,
      paypalStatus,
    },
  });
};

/**
 * Captures and confirms a PayPal payment by orderId or legacy transactionId.
 */
export const capturePayment: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new HttpError(401, 'Not authorized');
  }
  const userId = req.user.id;
  const { orderId, transactionId } = req.valid?.body as CapturePaymentBody;

  const where: Prisma.PaymentWhereInput = orderId
    ? {
        orderId,
        userId,
        ...(transactionId
          ? { OR: [{ paypalOrderId: transactionId }, { transactionId }] }
          : {}),
      }
    : {
        userId,
        OR: [{ paypalOrderId: transactionId }, { transactionId }],
      };

  const payment = await prisma.payment.findFirst({
    where,
    include: { order: true },
  });

  if (!payment) {
    throw new HttpError(404, 'Payment not found');
  }

  if (payment.status === 'completed' || ALREADY_PAID_ORDER_STATUSES.has(payment.order.status)) {
    if (payment.status === 'pending' && payment.order.status === 'paid') {
      await prisma.$transaction(async (tx) => {
        await markOrderPaid(tx, payment.orderId, { actorId: userId });
      });
    }
    const freshPayment = await prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
      include: { order: true },
    });
    res.status(200).json({
      message: 'Payment already completed',
      data: {
        ...freshPayment,
        paymentId: freshPayment.id,
      },
    });
    return;
  }

  if (payment.order.status !== 'pending' || payment.status === 'refunded') {
    throw new HttpError(
      409,
      `Cannot capture payment for order with status: ${payment.order.status}`,
    );
  }

  const paypalOrderId = payment.paypalOrderId ?? payment.transactionId;
  if (!paypalOrderId) {
    throw new HttpError(400, 'PayPal order ID missing on payment');
  }

  const request = new OrdersCaptureRequest(paypalOrderId);
  request.requestBody({});

  let capture: { result: PayPalOrderResponse };
  try {
    capture = (await client.execute(request)) as { result: PayPalOrderResponse };
  } catch (error) {
    logger.error({ err: error, orderId: payment.orderId, paypalOrderId }, 'PayPal capture error');
    await prisma.payment.updateMany({
      where: { id: payment.id, status: 'pending' },
      data: { status: 'failed' },
    });
    throw new HttpError(502, 'Error capturing PayPal payment');
  }

  if (capture.result.status !== 'COMPLETED') {
    await prisma.payment.updateMany({
      where: { id: payment.id, status: 'pending' },
      data: { status: 'failed' },
    });
    throw new HttpError(502, 'Payment capture failed');
  }

  const captureId = extractCaptureId(capture.result);

  await prisma.$transaction(async (tx) => {
    await markOrderPaid(tx, payment.orderId, {
      paypalOrderId,
      captureId,
      actorId: userId,
    });
  });

  const updatedPayment = await prisma.payment.findUniqueOrThrow({
    where: { id: payment.id },
    include: { order: true },
  });

  res.status(200).json({
    message: 'Payment captured successfully',
    data: {
      ...updatedPayment,
      paymentId: updatedPayment.id,
    },
  });
};

/**
 * Refunds a paid/shipped/delivered order (Admin only).
 */
export const refundOrderHandler: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new HttpError(401, 'Not authorized');
  }
  const { id } = req.valid?.params as RefundOrderParams;
  const { reason, restock } = req.valid?.body as RefundOrderBody;

  const order = await refundOrder(id, { id: req.user.id }, { reason, restock });

  res.status(200).json({
    message: 'Order refunded successfully',
    data: order,
  });
};
