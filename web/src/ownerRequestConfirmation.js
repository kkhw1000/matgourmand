export const requestConfirmationPrefix = "matgourmand-owner-request-confirmed-v1:";

export function requestConfirmationKey(ownerId, booking) {
  if (ownerId == null || booking.storeId == null || booking.id == null || typeof booking.createdAt !== "string") return null;
  const receivedAt = Date.parse(booking.createdAt);
  if (!Number.isFinite(receivedAt)) return null;
  return requestConfirmationPrefix + JSON.stringify([String(ownerId), String(booking.storeId), String(booking.id), receivedAt]);
}

export function requestConfirmationStored(key) {
  if (!key) return false;
  try {
    return globalThis.localStorage?.getItem(key) === "1";
  } catch {
    return false;
  }
}

export function storeRequestConfirmation(key) {
  try {
    globalThis.localStorage?.setItem(key, "1");
  } catch {
    // The current screen still remembers the confirmation when storage is unavailable.
  }
}
