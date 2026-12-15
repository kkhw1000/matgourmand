const timeZone = "Asia/Seoul";
const dateKey = new Intl.DateTimeFormat("sv-SE", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
const hourOfDay = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" });

export const dashboardDate = new Intl.DateTimeFormat("ko-KR", { timeZone, month: "long", day: "numeric", weekday: "long" });

function readReservationTime(value) {
  // The reservation API sends Seoul wall-clock time as a LocalDateTime.
  const localTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(value);
  return Date.parse(localTime ? `${value}+09:00` : value);
}

export function getOwnerDashboardReservations(reservations, now) {
  const dates = [-1, 0, 1].map((offset) => dateKey.format(now.getTime() + offset * 86_400_000));
  const summary = dates.map(() => ({ teams: 0, people: 0 }));
  const peopleByHour = new Map();
  const todayReservations = [];

  for (const reservation of reservations) {
    if (reservation.status !== "CONFIRMED") continue;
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
    upcoming: todayReservations.filter(({ time }) => time >= now.getTime()),
    hourlyPeople: [...peopleByHour].sort(([a], [b]) => a.localeCompare(b)),
  };
}
