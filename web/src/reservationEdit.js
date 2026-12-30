const offset = /(?:Z|[+-]\d{2}:\d{2})$/;
const dateFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });
const clockFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function reservationEditTime(value) {
  return Date.parse(typeof value === "string" && !offset.test(value) ? value + "+09:00" : value);
}

export function reservationEditParts(value) {
  const instant = reservationEditTime(value);
  return { date: dateFormat.format(instant), time: clockFormat.format(instant) };
}

export function canEditReservation(reservation, now = Date.now()) {
  return reservation.status === "CONFIRMED" && reservationEditTime(reservation.reservationTime) > now;
}

export function reservationEditRevision(reservation) {
  return JSON.stringify([reservation.id, reservation.status, reservation.reservationTime, reservation.partySize, reservation.tableSeats ?? null, reservation.tableNumber ?? null, reservation.durationMinutes ?? null]);
}
