import { fixedTables } from "./tableCapacity.js";

const seoulDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" });
export const formatSeoulDate = now => seoulDay.format(now);

export function ownerRows(reservations, now = Date.now()) {
  const today = formatSeoulDate(now);
  const upcoming = [];
  const past = [];
  for (const item of reservations) {
    if (item.status === "SEATED" || (item.status === "CONFIRMED" && item.reservationTime.slice(0, 10) >= today)) upcoming.push(item);
    else past.push(item);
  }
  return { upcoming, past: past.reverse() };
}

export const defaultDuration = 120;

export function bookingEnd(item, fallback = defaultDuration) {
  return Date.parse(item.reservationTime) + (item.durationMinutes ?? fallback) * 60000;
}

export const needsTable = item => item.status === "CONFIRMED" && !item.tableSeats;

function conflicts(store, item, other, now) {
  const slot = Date.parse(item.reservationTime);
  const otherEnd = bookingEnd(other, store.durationMinutes);
  const tomorrow = new Date(now).setHours(24, 0, 0, 0);
  return (slot < otherEnd && Date.parse(other.reservationTime) < bookingEnd(item, store.durationMinutes)) ||
    (other.status === "SEATED" && (item.status === "SEATED" || (otherEnd <= now && slot < tomorrow)));
}

function freeTables(store, reservations, item, now) {
  const taken = new Set();
  for (const other of reservations) {
    if (String(other.storeId) !== String(store.id) || (item.id != null && item.id === other.id)) continue;
    if (other.status !== "CONFIRMED" && other.status !== "SEATED") continue;
    if (other.tableSeats && conflicts(store, item, other, now)) {
      taken.add(other.tableSeats + ":" + other.tableNumber);
    }
  }
  const options = [];
  for (const { seats, quantity, minGuests } of fixedTables(store.tableTypes)) {
    if (item.partySize < minGuests || item.partySize > seats) continue;
    for (let number = 1; number <= quantity; number++) {
      if (!taken.has(seats + ":" + number)) options.push({ tableSeats: seats, tableNumber: number });
    }
  }
  return options;
}

// Test whether every waiting team can still fit without persisting tentative table numbers.
function placeWaiting(store, assigned, waiting, now) {
  if (waiting.length === 0) return true;
  const choices = waiting.map(item => ({ item, tables: freeTables(store, assigned, item, now) }))
    .sort((a, b) => a.tables.length - b.tables.length);
  const { item, tables } = choices[0];
  const remaining = waiting.filter(other => other !== item);
  return tables.some(table => placeWaiting(store, [...assigned, { ...item, ...table }], remaining, now));
}

export function canFitWaiting(store, reservations) {
  const now = Date.now();
  const waiting = reservations.filter(row => String(row.storeId) === String(store.id) && needsTable(row) && bookingEnd(row, store.durationMinutes) > now);
  return placeWaiting(store, reservations.filter(row => !needsTable(row)), waiting, now);
}

export function availableTables(store, reservations, item) {
  const now = Date.now();
  const otherBookings = reservations.filter(row => item.id == null || row.id !== item.id);
  const options = freeTables(store, otherBookings, item, now);
  // Only overlapping waiting reservations (including chains of overlaps) may be affected by this assignment.
  let remaining = otherBookings.filter(row => String(row.storeId) === String(store.id) && needsTable(row));
  const waiting = [];
  const candidate = { ...item, storeId: store.id, status: item.status ?? "CONFIRMED" };
  const affectedBookings = [candidate];
  for (const affected of affectedBookings) {
    const linked = remaining.filter(row => conflicts(store, row, affected, now));
    remaining = remaining.filter(row => !linked.includes(row));
    waiting.push(...linked);
    affectedBookings.push(...linked);
  }
  if (waiting.length === 0) return options;
  const assigned = otherBookings.filter(row => !needsTable(row));
  return options.filter(table => placeWaiting(store, [...assigned, { ...candidate, ...table }], waiting, now));
}

export function changeBooking(reservation, action, owner, store, reservations, requested) {
  const at = Date.parse(reservation.reservationTime);
  const today = new Date(at).toDateString() === new Date().toDateString();
  const confirmed = reservation.status === "CONFIRMED";
  const seated = reservation.status === "SEATED";
  if (action === "cancel" && confirmed && (owner || at > Date.now())) return { ...reservation, status: "CANCELED" };
  if (owner) {
    if (action === "no-show" && confirmed && at <= Date.now()) return { ...reservation, status: "NO_SHOW" };
    if (action === "complete" && seated) return { ...reservation, status: "COMPLETED", completedAt: new Date().toISOString() };
    const checkIn = action === "seat" && confirmed && today;
    if (checkIn || (action === "reassign" && (confirmed || seated))) {
      const target = requested?.tableSeats || !checkIn ? requested : reservation;
      const candidate = checkIn ? { ...reservation, status: "SEATED" } : reservation;
      const selected = availableTables(store, reservations, candidate).find(table =>
        table.tableSeats === target?.tableSeats && table.tableNumber === target?.tableNumber);
      if (!selected) throw new Error("해당 테이블은 사용 중이거나 인원 조건 또는 다른 예약의 배정 가능 조건에 맞지 않습니다.");
      return { ...reservation, ...selected, status: checkIn ? "SEATED" : reservation.status };
    }
  }
  throw new Error("현재 상태에서는 예약을 변경할 수 없습니다.");
}

// Arrival alerts are derived from the clock and never persisted as booking statuses.
export function arrivalInfo(booking, now = Date.now()) {
  if (booking.status !== "CONFIRMED") return null;
  const visit = new Date(booking.reservationTime);
  if (formatSeoulDate(visit) !== formatSeoulDate(now)) return null;

  const remaining = (visit.getTime() - now) / 60000;
  const minutes = Math.abs(Math.ceil(remaining));
  if (remaining > 30) return { key: "normal", label: "방문 예정", minutes, group: null };
  if (remaining > 10) return { key: "soon", label: "방문 임박", minutes, group: "soon" };
  if (remaining > 0) return { key: "imminent", label: "곧 방문", minutes, group: "soon" };
  if (remaining > -5) return { key: "due", label: "방문 시간 도착", minutes, group: null };
  if (remaining > -15) return { key: "late", label: "방문 지연", minutes, group: "late" };
  return { key: "check", label: "노쇼 확인 필요", minutes, group: "check" };
}

function reservationReceivedAt(booking) {
  if (booking.walkIn || (booking.ownerExample && !booking.newReservationExample) || typeof booking.createdAt !== "string") return NaN;
  return Date.parse(booking.createdAt);
}

export function newReservationInfo(booking, now = Date.now()) {
  const receivedAt = reservationReceivedAt(booking);
  const elapsed = now - receivedAt;
  if (!Number.isFinite(elapsed) || elapsed < 0 || elapsed >= 10 * 60000) return null;
  const minutes = Math.floor(elapsed / 60000);
  return {
    minutes,
    pulse: minutes === 0,
    nextUpdateAt: receivedAt + (minutes + 1) * 60000
  };
}

function hasRequestNote(booking) {
  return typeof booking.requestNote === "string" && !!booking.requestNote.trim();
}

export function needsRequestConfirmation(booking, now = Date.now()) {
  return ["CONFIRMED", "SEATED"].includes(booking.status) && hasRequestNote(booking) && reservationReceivedAt(booking) <= now;
}

export function reservationHighlightInfo(booking, requestConfirmed, now = Date.now()) {
  if (!hasRequestNote(booking)) return newReservationInfo(booking, now);
  if (requestConfirmed || !needsRequestConfirmation(booking, now)) return null;
  return newReservationInfo(booking, now) ?? { requestPending: true, pulse: false };
}
