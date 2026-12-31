import { arrivalInfo } from "./ownerBookingRules.js";

export const notificationPrefix = "matgourmand-owner-notifications-v1:";
export const notificationTitles = { NEW: "신규 예약", CANCELED: "예약 취소", CHANGED: "예약 변경", SOON: "방문 임박", LATE: "방문 지연" };
export const emptyNotificationState = { notifications: [], baseline: null, soundEnabled: true };

export function bookingNotification(row, type, at, key = `${type}:${at}`) {
  return {
    id: `${row.storeId}:${row.id}:${key}`, reservationId: row.id, storeId: row.storeId,
    type, at, name: row.customerName, partySize: row.partySize, reservationTime: row.reservationTime,
    requestNote: row.requestNote ?? "", read: false
  };
}

export function collectNotifications(state, reservations, now = Date.now()) {
  const notifications = [...state.notifications];
  const known = new Set(notifications.map(item => item.id));
  const baseline = {};
  function add(item) {
    if (known.has(item.id)) return;
    known.add(item.id);
    notifications.push(item);
  }
  for (const row of reservations) {
    if (row.ownerExample || row.walkIn) continue;
    const key = `${row.storeId}:${row.id}`;
    const previous = state.baseline?.[key];
    const revision = JSON.stringify([row.reservationTime, row.partySize, row.requestNote]);
    const ownerChanged = previous && previous.ownerChangedAt !== (row.ownerChangedAt ?? null);
    baseline[key] = { status: row.status, revision, ownerChangedAt: row.ownerChangedAt ?? null };
    for (const item of row.notificationEvents ?? []) add(item);
    if (state.baseline && !previous && row.customerId != null && row.status === "CONFIRMED" && !(row.notificationEvents ?? []).some(item => item.type === "NEW")) {
      add(bookingNotification(row, "NEW", row.createdAt || new Date(now).toISOString(), "new"));
    }
    if (previous && !ownerChanged) {
      if (previous.status !== "CANCELED" && row.status === "CANCELED" && !(row.notificationEvents ?? []).some(item => item.type === "CANCELED")) {
        add(bookingNotification(row, "CANCELED", new Date(now).toISOString(), `canceled:${revision}`));
      } else if (previous.revision !== revision && row.status === "CONFIRMED") {
        add(bookingNotification(row, "CHANGED", new Date(now).toISOString(), `changed:${revision}`));
      }
    }
    const arrival = arrivalInfo(row, now);
    const arrivalType = arrival?.group === "soon" ? "SOON" : ["late", "check"].includes(arrival?.group) ? "LATE" : null;
    if (arrivalType) add(bookingNotification(row, arrivalType, new Date(now).toISOString(), `${arrivalType}:${row.reservationTime}`));
  }
  notifications.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return { ...state, notifications, baseline };
}

export function readNotification(state, id) {
  return { ...state, notifications: state.notifications.map(item => id == null || item.id === id ? { ...item, read: true } : item) };
}
