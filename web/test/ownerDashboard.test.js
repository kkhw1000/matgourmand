import test from "node:test";
import assert from "node:assert/strict";
import { getOwnerDashboardReservations } from "../src/ownerDashboardReservations.js";

const now = new Date("2026-12-31T15:00:00Z");
const booking = (reservationTime, partySize, status = "CONFIRMED") => ({ reservationTime, partySize, status });

test("서울 방문일 기준으로 연도 경계의 승인 예약만 집계한다", () => {
  const data = getOwnerDashboardReservations([
    booking("2026-12-31T14:59:00Z", 3),
    booking("2027-01-01T00:00", 2),
    booking("2027-01-01T00:30", 4),
    booking("2027-01-01T12:30", 3, "PENDING"),
    booking("2027-01-01T12:30", 5, "CANCELED"),
    booking("2027-01-02T00:00", 5),
    booking("2027-01-03T00:00", 3),
    booking("invalid", 9),
  ], now);
  assert.deepEqual(data.summary, [{ teams: 1, people: 3 }, { teams: 2, people: 6 }, { teams: 1, people: 5 }]);
  assert.deepEqual(data.hourlyPeople, [["00", 6]]);
  assert.equal(data.upcoming.length, 2);
});

test("지난 예약은 오늘 합계에만 포함하고 남은 예약은 시간순으로 모두 반환한다", () => {
  const rows = Array.from({ length: 9 }, (_, i) => booking("2027-01-01T" + (18-i) + ":00", 2));
  const data = getOwnerDashboardReservations(rows, new Date("2027-01-01T11:30:00+09:00"));
  assert.equal(data.approvedTeams, 9);
  assert.equal(data.approvedPeople, 18);
  assert.equal(data.upcoming.length, 7);
  assert.equal(data.upcoming[0].reservation.reservationTime, "2027-01-01T12:00");
});
