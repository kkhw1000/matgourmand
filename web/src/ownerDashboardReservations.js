import { initialHours } from "./storeHours.js";

const timeZone = "Asia/Seoul";
const dateKey = new Intl.DateTimeFormat("sv-SE", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
const hourOfDay = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" });

export const dashboardDate = new Intl.DateTimeFormat("ko-KR", { timeZone, month: "long", day: "numeric", weekday: "long" });

function readReservationTime(value) {
  // The reservation API sends Seoul wall-clock time as a LocalDateTime.
  const localTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(value);
  return Date.parse(localTime ? `${value}+09:00` : value);
}

function minutes(value) {
  const [hour, minute] = (value ?? "").split(":").map(Number);
  return hour * 60 + minute;
}

export function getDashboardTimeline(weeklyHours, now, todayReservations) {
  const date = dateKey.format(now);
  const weekday = (new Date(date).getUTCDay() + 6) % 7;
  const hours = weeklyHours?.length === 7 ? weeklyHours[weekday] : initialHours[weekday];
  const open = minutes(hours?.open);
  const close = minutes(hours?.close);
  if (hours?.closed || !(open >= 0 && open < close && close <= 1440)) {
    return { closed: true, slots: [], breakTime: null, position: 0, inHours: false };
  }

  const midnight = Date.parse(date + "T00:00:00+09:00");
  const current = (now.getTime() - midnight) / 60000;
  const slots = [];
  const first = Math.floor(open / 60) * 60;
  for (let start = first; start <= close; start += 60) {
    const end = start + 60;
    const label = start / 60 + "시";
    const rows = todayReservations.filter(({ time }) =>
      time >= midnight + start * 60000 && time < midnight + end * 60000);
    const people = rows.reduce((sum, { reservation }) => sum + reservation.partySize, 0);
    slots.push({ start, end, label, rows, people });
  }
  // Each column covers a full hour, from :00 at its left edge to :59 at its right.
  const percent = minute => Math.max(0, Math.min(100, (minute - first) * 100 / (60 * slots.length)));
  const from = minutes(hours.breakStart);
  const to = minutes(hours.breakEnd);
  const breakTime = open <= from && from < to && to <= close ? {
    from, to, start: hours.breakStart, end: hours.breakEnd,
    left: percent(from), width: percent(to) - percent(from),
  } : null;
  return { closed: false, slots, breakTime, position: percent(current),
    inHours: current >= open && current < close };
}

export function getOwnerDashboardReservations(reservations, now) {
  const dates = [-1, 0, 1].map((offset) => dateKey.format(now.getTime() + offset * 86_400_000));
  const summary = dates.map(() => ({ teams: 0, people: 0 }));
  const peopleByHour = new Map();
  const todayReservations = [];

  for (const reservation of reservations) {
    if (!["CONFIRMED", "SEATED", "COMPLETED"].includes(reservation.status)) continue;
    const time = readReservationTime(reservation.reservationTime);
    if (!Number.isFinite(time)) continue;

    const day = dates.indexOf(dateKey.format(time));
    if (day < 0) continue;
    summary[day].teams += 1;
    summary[day].people += reservation.partySize;
    if (day !== 1) continue;

    todayReservations.push({ reservation, time });
    const hour = hourOfDay.format(time);
    peopleByHour.set(hour, (peopleByHour.get(hour) ?? 0) + reservation.partySize);
  }

  todayReservations.sort((a, b) => a.time - b.time);
  return {
    approvedTeams: summary[1].teams,
    approvedPeople: summary[1].people,
    summary,
    todayReservations,
    upcoming: todayReservations.filter(({ time, reservation }) => reservation.status === "CONFIRMED" && time >= now.getTime()),
    hourlyPeople: [...peopleByHour].sort(([a], [b]) => a.localeCompare(b)),
  };
}
