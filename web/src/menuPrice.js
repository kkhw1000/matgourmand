export function isValidMenuPrice(value) {
  if (typeof value !== "number" && typeof value !== "string") return false;
  const price = Number(value);
  return Number.isInteger(price) && price >= 100 && price <= 999999999 && price % 10 === 0;
}
