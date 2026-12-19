export type PaymentStatus = "pending" | "completed" | "failed" | "refunded";

export interface Payment {
  id: string;
  orderId: string;
  amount: number;
  status: PaymentStatus;
  transactionId: string | null;
  paypalOrderId: string | null;
  captureId: string | null;
  createdAt: string;
  user?: {
    id: string;
    name: string;
    email: string;
  } | null;
  order?: {
    id: string;
    orderNumber: number;
    status: string;
    totalPrice: number;
    user?: {
      id: string;
      name: string;
      email: string;
    };
  };
}

export interface InitiatePaymentResult {
  approvalUrl: string;
  paymentId?: string;
  paypalOrderId?: string;
  transactionId?: string;
}
