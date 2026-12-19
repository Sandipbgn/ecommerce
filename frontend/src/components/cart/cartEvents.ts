export function notifyCartUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("cart:updated"));
  }
}
