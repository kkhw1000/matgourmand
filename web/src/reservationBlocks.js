import { formatSeoulDate, defaultDuration } from "./ownerBookingRules.js";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const offset = /(?:Z|[+-]\d{2}:\d{2})$/;
const seoulTime = value => Date.parse(offset.test(value) ? value : value + "+09:00");

export function validateReservationBlock(input, now = Date.now()) {
  const { date, mode, start, end, reason = "" } = input ?? {};
  if (typeof date !== "string" || !datePattern.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date || date < formatSeoulDate(now)) {
    throw new Error("오늘 이후의 날짜를 선택해 주세요.");
  }
  if (!["all", "time"].includes(mode)) throw new Error("차단 시간을 선택해 주세요.");
  if (mode === "time" && (!timePattern.test(start) || !timePattern.test(end) || start >= end)) throw new Error("종료 시간은 시작 시간보다 늦어야 합니다.");
  if (typeof reason !== "string" || reason.length > 60) throw new Error("차단 사유는 60자 이내로 입력해 주세요.");
  return { date, mode, start: mode === "all" ? "00:00" : start, end: mode === "all" ? "24:00" : end, reason: reason.trim() };
}

function bounds(block) {
  const start = seoulTime(`${block.date}T${block.start}:00`);
  const end = block.end === "24:00" ? seoulTime(`${block.date}T00:00:00`) + 86_400_000 : seoulTime(`${block.date}T${block.end}:00`);
  return [start, end];
}

const overlaps = (a, b) => a[0] < b[1] && b[0] < a[1];

export const blocksOverlap = (a, b) => overlaps(bounds(a), bounds(b));

export function blockOverlapsReservation(block, reservation, duration = defaultDuration) {
  const start = seoulTime(reservation.reservationTime);
  return overlaps(bounds(block), [start, start + (reservation.durationMinutes ?? duration) * 60000]);
}

export function overlappingReservations(block, reservations, duration) {
  return reservations.filter(row => ["CONFIRMED", "SEATED"].includes(row.status) && blockOverlapsReservation(block, row, duration));
}
