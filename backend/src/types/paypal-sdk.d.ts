declare module '@paypal/checkout-server-sdk' {
  export interface PayPalLink {
    rel: string;
    href: string;
    method?: string;
  }

  export interface PayPalOrderResult {
    id: string;
    status?: string;
    links?: PayPalLink[];
  }

  export interface PayPalExecuteResponse<T = PayPalOrderResult> {
    result: T;
    statusCode?: number;
  }

  export namespace core {
    export class SandboxEnvironment {
      constructor(clientId: string, clientSecret: string);
    }

    export class LiveEnvironment {
      constructor(clientId: string, clientSecret: string);
    }

    export class PayPalHttpClient {
      constructor(environment: SandboxEnvironment | LiveEnvironment);
      execute<T = PayPalOrderResult>(request: unknown): Promise<PayPalExecuteResponse<T>>;
    }
  }

  export namespace orders {
    export class OrdersCreateRequest {
      prefer(header: string): void;
      requestBody(body: Record<string, unknown>): void;
    }

    export class OrdersGetRequest {
      constructor(orderId: string);
    }

    export class OrdersCaptureRequest {
      constructor(orderId: string);
      requestBody(body: Record<string, unknown>): void;
    }
  }

  const checkoutNodeJssdk: {
    core: typeof core;
    orders: typeof orders;
  };
  export default checkoutNodeJssdk;
}
