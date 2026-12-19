const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatPrice(
  amount: number | string | null | undefined
): string {
  const num = typeof amount === "string" ? Number(amount) : (amount ?? 0);
  if (!Number.isFinite(num)) return usdFormatter.format(0);
  return usdFormatter.format(num);
}
