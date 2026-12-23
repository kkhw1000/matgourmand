import test from "node:test";
import assert from "node:assert/strict";
import { getDashboardTimeline, getOwnerDashboardReservations } from "../src/ownerDashboardReservations.js";

const now = new Date("2026-12-31T15:00:00Z");
const booking = (reservationTime, partySize, status = "CONFIRMED") => ({ reservationTime, partySize, status });

test("서울 기준 금요일의 개점과 마감이 포함된 시간 칸 전체를 집계한다", () => {
  const hours = Array(7).fill({ closed: true });
  hours[4] = { open: "09:30", close: "11:15" };
  const { todayReservations } = getOwnerDashboardReservations(
    ["09:29", "09:30", "10:00", "11:14", "11:15"].map(time => booking("2027-01-01T" + time, 2)), now);
  const chart = getDashboardTimeline(hours, new Date("2027-01-01T09:45+09:00"), todayReservations);
  assert.deepEqual(chart.slots.map(s => [s.label, s.people]), [["9시", 4], ["10시", 2], ["11시", 4]]);
  assert.equal(chart.breakTime, null);
  assert.equal(chart.position, 25);
  assert.equal(chart.inHours, true);
  assert.equal(getDashboardTimeline(hours, now, []).inHours, false);
  assert.equal(getDashboardTimeline(hours, new Date("2027-01-01T11:15+09:00"), []).inHours, false);
  assert.equal(getDashboardTimeline(hours, new Date("2027-01-02T00:00+09:00"), []).closed, true);
});

test("설정 전에는 매장 기본 운영시간을 브레이크 타임까지 이어서 표시한다", () => {
  const chart = getDashboardTimeline(undefined, now, []);
  assert.equal(chart.slots[0].label, "11시");
  assert.equal(chart.slots.length, 10);
  assert.equal(chart.slots.at(-1).label, "20시");
  assert.deepEqual(chart.breakTime, {
    from: 780, to: 1050, start: "13:00", end: "17:30", left: 20, width: 45,
  });
});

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

test("입장 및 이용 완료 팀은 방문 집계에만 포함하고 취소와 노쇼는 제외한다", () => {
  const data = getOwnerDashboardReservations(
    ["CONFIRMED", "SEATED", "COMPLETED", "CANCELED", "NO_SHOW"].map(status =>
      booking("2027-01-01T11:00", 2, status)), now);
  assert.equal(data.approvedTeams, 3);
  assert.equal(data.approvedPeople, 6);
  assert.deepEqual(data.upcoming.map(row => row.reservation.status), ["CONFIRMED"]);
});
