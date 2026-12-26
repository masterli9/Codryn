export function calculatePrice(total: number, discountEnabled = false): number {
  return discountEnabled ? Math.round(total * 0.9) : total;
}
