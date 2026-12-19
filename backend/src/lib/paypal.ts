import checkoutNodeJssdk from '@paypal/checkout-server-sdk';
import { env } from '../config/env';

export interface PayPalLink {
  rel: string;
  href: string;
  method?: string;
}

export interface PayPalCaptureSummary {
  id: string;
  status?: string;
}

export interface PayPalOrderResponse {
  id: string;
  status?: string;
  links?: PayPalLink[];
  purchase_units?: Array<{
    payments?: {
      captures?: PayPalCaptureSummary[];
    };
  }>;
  verification_status?: string;
}

export interface PayPalRefundResponse {
  id: string;
  status?: string;
}

export interface PayPalWebhookVerifyResponse {
  verification_status?: string;
}

export interface PayPalRequestShape {
  path: string;
  verb: string;
  headers: Record<string, string>;
  body: unknown;
}

interface PayPalPaymentsNamespace {
  CapturesRefundRequest: new (captureId: string) => PayPalRequestShape & {
    prefer(header: string): void;
    payPalRequestId(id: string): void;
    requestBody(body: Record<string, unknown>): void;
  };
}

// 3rd-party boundary: @paypal/checkout-server-sdk exposes `payments.CapturesRefundRequest` at runtime without TS types.
const sdkWithPayments = checkoutNodeJssdk as unknown as {
  core: typeof checkoutNodeJssdk.core;
  orders: typeof checkoutNodeJssdk.orders;
  payments: PayPalPaymentsNamespace;
};

const environment =
  env.NODE_ENV === 'production'
    ? new sdkWithPayments.core.LiveEnvironment(env.PAYPAL_CLIENT_ID, env.PAYPAL_CLIENT_SECRET)
    : new sdkWithPayments.core.SandboxEnvironment(env.PAYPAL_CLIENT_ID, env.PAYPAL_CLIENT_SECRET);

export const client = new sdkWithPayments.core.PayPalHttpClient(environment);

export const OrdersCreateRequest = sdkWithPayments.orders.OrdersCreateRequest;
export const OrdersGetRequest = sdkWithPayments.orders.OrdersGetRequest;
export const OrdersCaptureRequest = sdkWithPayments.orders.OrdersCaptureRequest;
export const CapturesRefundRequest = sdkWithPayments.payments.CapturesRefundRequest;

/**
 * PayPal REST request for POST /v1/notifications/verify-webhook-signature.
 */
export class VerifyWebhookSignatureRequest implements PayPalRequestShape {
  public path = '/v1/notifications/verify-webhook-signature';
  public verb = 'POST';
  public headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  public body: Record<string, unknown>;

  constructor(payload: {
    auth_algo: string;
    cert_url: string;
    transmission_id: string;
    transmission_sig: string;
    transmission_time: string;
    webhook_id: string;
    webhook_event: unknown;
  }) {
    this.body = payload;
  }
}

/**
 * Extracts the PayPal capture ID from a PayPal Orders v2 response if present.
 */
export function extractCaptureId(result: unknown): string | undefined {
  if (!result || typeof result !== 'object') {
    return undefined;
  }
  const order = result as PayPalOrderResponse;
  const captureId = order.purchase_units?.[0]?.payments?.captures?.[0]?.id;
  return typeof captureId === 'string' && captureId.length > 0 ? captureId : undefined;
}
