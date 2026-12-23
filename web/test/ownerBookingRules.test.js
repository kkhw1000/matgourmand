import assert from "node:assert/strict";
import test from "node:test";
import { apiRequest } from "../src/api.js";
import { availableTables, ownerRows } from "../src/ownerBookingRules.js";

test("예약 슬롯별로 최소 인원을 만족하는 가장 작은 테이블부터 배정한다", () => {
  const store = { id: 1, tableTypes: [{ seats: 4, minGuests: 2, quantity: 2 }, { seats: 2, minGuests: 1, quantity: 1 }] };
  const item = { storeId: 1, reservationTime: "2099-01-01T12:00", partySize: 2 };
  const taken = { ...item, status: "CONFIRMED", tableSeats: 2, tableNumber: 1, id: 1 };
  const rows = [taken, { ...taken, id: 2, storeId: 2, tableSeats: 4 }, { ...taken, id: 3, tableSeats: 4, reservationTime: "2099-01-01T14:00" }];
  assert.deepEqual(availableTables(store, rows, item), [{ tableSeats: 4, tableNumber: 1 }, { tableSeats: 4, tableNumber: 2 }]);
  assert.deepEqual(availableTables(store, rows, { ...item, partySize: 1 }), []);
  assert.equal(availableTables(store, rows, taken)[0].tableSeats, 2);
  assert.equal(availableTables(store, rows, { ...item, partySize: 5 }).length, 0);
});

test("겹치는 미배정 예약이 이어질 때도 모든 팀의 자리 확보가 가능한 테이블만 선택할 수 있다", () => {
  const store = { id: 1, tableTypes: [{ seats: 2, quantity: 1 }, { seats: 4, minGuests: 2, quantity: 1 }] };
  const early = { id: 1, storeId: 1, status: "CONFIRMED", reservationTime: "2099-01-01T13:00", partySize: 4 };
  const middle = { id: 2, storeId: 1, status: "CONFIRMED", reservationTime: "2099-01-01T14:00", durationMinutes: 180, partySize: 2 };
  const late = { reservationTime: "2099-01-01T16:00", partySize: 2 };
  assert.deepEqual(availableTables(store, [early, middle], late), [{ tableSeats: 4, tableNumber: 1 }]);
});

test("입장 중에는 중복 입장을 막고 이용 완료 후 해제한다", async () => {
  const headers = { Authorization: "Bearer demo-user-2" };
  const list = () => apiRequest("/api/stores/1/reservations", { headers });
  const update = (id, action, table) => apiRequest("/api/reservations/" + id + "/" + action, {
    method: "PUT", headers, body: JSON.stringify(table)
  });
  const rows = await list();
  assert.equal(ownerRows(rows).upcoming.length, 3);
  await assert.rejects(update(-3, "no-show"), /현재 상태/);
  await assert.rejects(update(-3, "seat"), /현재 상태/);
  await assert.rejects(update(-1, "confirm"), /현재 상태/);
  assert.equal((await update(-1, "seat")).status, "SEATED");
  if (rows.find(row => row.id === -2).tableSeats === 2) await assert.rejects(update(-2, "seat"), /사용 중/);
  assert.equal((await update(-2, "reassign", { tableSeats: 4, tableNumber: 1 })).tableSeats, 4);
  assert.equal((await update(-1, "complete")).status, "COMPLETED");
  assert.equal((await update(-2, "reassign", { tableSeats: 2, tableNumber: 1 })).tableSeats, 2);
  assert.equal((await update(-2, "seat")).status, "SEATED");
  assert.equal((await update(-3, "cancel")).status, "CANCELED");
  await assert.rejects(update(-2, "cancel"), /현재 상태/);
});
