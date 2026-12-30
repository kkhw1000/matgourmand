import { formatSeoulDate, ownerRows } from "./ownerBookingRules.js";

const dayMs = 86400000;
const compact = value => String(value ?? "").replace(/\s/g, "").toLowerCase();
const groupDateFormat = new Intl.DateTimeFormat("ko-KR", { timeZone: "UTC", month: "long", day: "numeric", weekday: "long" });
const otherYearDateFormat = new Intl.DateTimeFormat("ko-KR", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric", weekday: "long" });

export function groupReservationsByDate(rows, now) {
  const today = formatSeoulDate(now);
  const tomorrow = Date.parse(today) + dayMs;
  const groups = new Map();
  for (const row of rows) {
    const date = row.reservationTime.slice(0, 10);
    if (!groups.has(date)) {
      const formatter = date.slice(0, 4) === today.slice(0, 4) ? groupDateFormat : otherYearDateFormat;
      groups.set(date, {
        date,
        label: formatter.format(new Date(date)),
        tag: date === today ? "오늘" : Date.parse(date) === tomorrow ? "내일" : "",
        rows: []
      });
    }
    groups.get(date).rows.push(row);
  }
  return [...groups.values()];
}

export function filterReservations(rows, { period, startDate, endDate, query }, status, now, includePast = false) {
  const today = Date.parse(formatSeoulDate(now));
  const monday = today - ((new Date(today).getUTCDay() + 6) % 7) * dayMs;
  const defaultPeriod = period === undefined || period === "전체 기간";
  const keyword = compact(query);
  const digits = /^[\d()-]+$/.test(keyword) ? keyword.replace(/\D/g, "") : "";
  const matches = rows.filter(row => {
    const key = row.reservationTime.slice(0, 10);
    const day = Date.parse(key);
    if (period === "기간 선택") {
      if (!startDate || !endDate || key < startDate || key > endDate) return false;
    } else if (day < today && !(defaultPeriod && (includePast || row.status === "SEATED"))) return false;
    if (period === "오늘" && day !== today) return false;
    if (period === "내일" && day !== today + dayMs) return false;
    if (period === "이번 주" && day >= monday + 7 * dayMs) return false;
    return !keyword || compact(row.customerName).includes(keyword) ||
      String(row.id) === keyword.replace(/^#/, "") ||
      (digits && String(row.customerPhone ?? "").replace(/\D/g, "").endsWith(digits));
  });
  const { upcoming, past } = ownerRows(matches, now);
  const counts = { ALL: matches.length };

  const ordered = [...upcoming, ...past];
  const byStatus = [...upcoming, ...past.filter(row => includePast || row.status !== "CONFIRMED")];
  for (const row of byStatus) counts[row.status] = (counts[row.status] ?? 0) + 1;
  const visible = status === "ALL" ? ordered : byStatus.filter(row => row.status === status);
  return { visible, counts };
}
