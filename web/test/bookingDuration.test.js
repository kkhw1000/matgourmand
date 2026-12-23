import test from "node:test";
import assert from "node:assert/strict";
import { apiRequest } from "../src/api.js";
import { availableTables, changeBooking } from "../src/ownerBookingRules.js";

test("저장한 이용 시간을 예약별로 유지하고 앞뒤가 겹치는 신청을 차단한다", async () => {
  const headers = { Authorization: "Bearer demo-user-2" };
  const put = (section, fields) => apiRequest("/api/stores/1/" + section, {
    headers, method: "PUT", body: JSON.stringify(fields)
  });
  const store = await apiRequest("/api/stores/1");
  assert.equal(store.durationMinutes, 120);
  const hours = Array(7).fill({ closed: false, open: "10:00", close: "16:00" });
  await put("profile", { ...store, hours });
  const reserve = (time, durationMinutes) => apiRequest("/api/reservations", {
    method: "POST", headers: { Authorization: "Bearer demo-user-1" },
    body: JSON.stringify({ storeId: 1, reservationTime: "2099-01-06T" + time, partySize: 4, durationMinutes })
  });
  const first = await reserve("12:00", 120);
  for (const durationMinutes of [0, 1441, 2.5, null]) {
    await assert.rejects(put("tables", { durationMinutes }), /이용 시간/);
  }
  const changed = await put("tables", { durationMinutes: 90 });
  assert.equal(changed.durationMinutes, 90);
  assert.deepEqual(changed.tableTypes, store.tableTypes);
  assert.equal((await apiRequest("/api/reservations/" + first.id, { headers })).durationMinutes, 120);
  const slots = await apiRequest("/api/stores/1/available-times?date=2099-01-06&partySize=4");
  assert.deepEqual(slots, ["10:00", "10:30", "14:00", "14:30", "15:00", "15:30"]);
  await assert.rejects(reserve("14:00", 120), /이용 시간이 변경/);
  await assert.rejects(reserve("11:00", 90), /빈 테이블/);
  await assert.rejects(reserve("13:30", 90), /빈 테이블/);
  assert.equal((await reserve("10:30", 90)).durationMinutes, 90);
  assert.equal((await reserve("14:00", 90)).durationMinutes, 90);
});

test("입장 중에는 이용 시간이 지나도 퇴장 처리 전까지 실제 착석을 막는다", () => {
  const store = { id: 1, tableTypes: [{ seats: 2, quantity: 1 }] };
  const row = { id: 1, storeId: 1, partySize: 2, tableSeats: 2, tableNumber: 1, status: "SEATED",
    reservationTime: new Date(Date.now() - 180 * 60000).toISOString(), durationMinutes: 120 };
  const next = { ...row, id: 2, status: "CONFIRMED", reservationTime: new Date().toISOString() };
  assert.equal(availableTables(store, [row], next).length, 0);
  assert.throws(() => changeBooking(next, "seat", true, store, [row]), /사용 중/);
  for (const status of ["COMPLETED", "CANCELED", "NO_SHOW"]) {
    assert.equal(availableTables(store, [{ ...row, status, reservationTime: next.reservationTime }], next).length, 1);
  }
});

test("자정을 넘는 예약도 종료 시각 직전까지 재배정을 막는다", () => {
  const store = { id: 1, tableTypes: [{ seats: 4, quantity: 2 }] };
  const row = { id: 1, storeId: 1, partySize: 3, tableSeats: 4, tableNumber: 1,
    status: "CONFIRMED", reservationTime: "2099-01-06T23:30", durationMinutes: 60 };
  const next = { ...row, id: 2, tableNumber: 2, reservationTime: "2099-01-07T00:29" };
  assert.throws(() => changeBooking(next, "reassign", true, store, [row], row), /사용 중/);
  next.reservationTime = "2099-01-07T00:30";
  assert.equal(changeBooking(next, "reassign", true, store, [row], row).tableNumber, 1);
});
