"use client";

import { useEffect } from "react";
import { XCircle } from "lucide-react";
import { toast } from "react-hot-toast";
import { LinkButton } from "@/components/ui/Button";

export default function PaymentCancelPage() {
  useEffect(() => {
    toast.error("Payment was cancelled");
  }, []);

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <div className="rounded-2xl border border-line bg-tile p-6 sm:p-8">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-bad-soft text-bad">
            <XCircle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
            Payment cancelled
          </h1>
          <p className="mt-1.5 text-sm text-ink-soft">
            Your payment was cancelled before it completed. No charge was made.
          </p>
        </div>

        <div className="mt-6 rounded-xl border border-bad/20 bg-bad-soft px-4 py-3 text-sm text-bad">
          If an order was created, it remains pending. You can pay from your
          orders page or return to your cart to review your items.
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <LinkButton href="/orders" variant="primary" className="flex-1">
            View orders
          </LinkButton>
          <LinkButton href="/cart" variant="secondary" className="flex-1">
            Return to cart
          </LinkButton>
        </div>
      </div>
    </div>
  );
}
