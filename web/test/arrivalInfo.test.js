import assert from "node:assert/strict";
import test from "node:test";
import { arrivalInfo, availableTables, changeBooking } from "../src/ownerBookingRules.js";

const visit = new Date(2026, 11, 18, 12).getTime();
const row = Object.freeze({ status: "CONFIRMED", reservationTime: new Date(visit).toISOString() });

test("방문 강조와 요약은 경계 시각에 중복 없이 전환된다", () => {
  for (const [seconds, key, group, minutes] of [
    [-1801, "normal", null, 31], [-1800, "soon", "soon", 30],
    [-601, "soon", "soon", 11], [-600, "imminent", "soon", 10],
    [-1, "imminent", "soon", 1], [0, "due", null, 0],
    [299, "due", null, 4], [300, "late", "late", 5],
    [899, "late", "late", 14], [900, "check", "check", 15]
  ]) {
    const info = arrivalInfo(row, visit + seconds * 1000);
    assert.deepEqual([info.key, info.group, info.minutes], [key, group, minutes]);
  }
});

test("오늘의 미입장 확정 예약만 강조한다", () => {
  for (const status of ["SEATED", "COMPLETED", "NO_SHOW", "CANCELED"]) {
    assert.equal(arrivalInfo({ ...row, status }, visit), null);
  }
  for (const days of [-1, 1]) assert.equal(arrivalInfo(row, visit + days * 86400000), null);
});

test("방문까지 30분 이내 녹색 카운트다운은 서울 기준 오늘의 방문 직전에만 표시한다", () => {
  const noon = Date.parse("2026-12-23T12:00:00+09:00");
  const booking = { status: "CONFIRMED", reservationTime: new Date(noon).toISOString() };
  assert.notEqual(arrivalInfo(booking, noon - 1800001).group, "soon");
  assert.equal(arrivalInfo(booking, noon - 1800000).group, "soon");
  assert.equal(arrivalInfo(booking, noon - 600000).group, "soon");
  assert.equal(arrivalInfo(booking, noon - 1).group, "soon");
  assert.notEqual(arrivalInfo(booking, noon).group, "soon");
  const midnightVisit = Date.parse("2026-12-23T00:15:00+09:00");
  const overnight = { ...booking, reservationTime: new Date(midnightVisit).toISOString() };
  assert.equal(arrivalInfo(overnight, midnightVisit - 1200000), null);
  assert.equal(arrivalInfo(overnight, midnightVisit - 900000).group, "soon");
});

test("지연 경고만으로 테이블을 해제하지 않고 점주가 노쇼 처리하면 해제한다", () => {
  const store = { id: 1, tableTypes: [{ seats: 2, minGuests: 1, quantity: 1 }] };
  const slot = { storeId: 1, partySize: 2, reservationTime: new Date(Date.now() - 960000).toISOString() };
  const booking = { ...row, ...slot, id: 1, tableSeats: 2, tableNumber: 1 };
  arrivalInfo(booking);
  assert.equal(availableTables(store, [booking], slot).length, 0);
  const absent = changeBooking(booking, "no-show", true);
  assert.equal(availableTables(store, [absent], slot).length, 1);
  assert.throws(() => changeBooking({ ...booking, reservationTime: new Date(Date.now() + 60000).toISOString() }, "no-show", true));
});
