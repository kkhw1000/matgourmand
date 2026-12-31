import test from "node:test";
import assert from "node:assert/strict";
import { apiRequest } from "../src/api.js";
import { canEditReservation, reservationEditParts, reservationEditRevision } from "../src/reservationEdit.js";

const owner = { Authorization: "Bearer demo-user-2" };
const customer = { Authorization: "Bearer demo-user-1" };
const otherOwner = { Authorization: "Bearer demo-user--2" };
const date = "2099-04-08";

test("서울 기준 방문 예정 확정 예약만 변경할 수 있다", () => {
  const now = Date.parse("2026-12-24T09:00:00+09:00");
  const reservation = { status: "CONFIRMED", reservationTime: "2026-12-24T09:30:00" };
  assert.equal(canEditReservation(reservation, now), true);
  assert.equal(canEditReservation({ ...reservation, reservationTime: "2026-12-24T09:00:00" }, now), false);
  assert.equal(canEditReservation({ ...reservation, status: "SEATED" }, now), false);
  assert.deepEqual(reservationEditParts("2026-12-24T14:00:00Z"), { date: "2026-12-24", time: "23:00" });
});

test("예약 정보 변경의 테이블 조회, 권한, 차단, 충돌, 동시 변경과 저장 원자성을 검증한다", async t => {
  let saved = null;
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => saved, setItem: (_, value) => { saved = value; } } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  const storePath = "/api/stores/1";
  const store = await apiRequest(storePath);
  const profile = { ...store, hours: Array.from({ length: 7 }, () => ({ open: "09:00", close: "22:00", breakStart: "14:00", breakEnd: "17:00" })) };
  await apiRequest(`${storePath}/profile`, { method: "PUT", headers: owner, body: JSON.stringify(profile) });
  const book = (time, partySize, visitDate = date) => apiRequest("/api/reservations", { method: "POST", headers: customer, body: JSON.stringify({ storeId: 1, reservationTime: `${visitDate}T${time}:00`, partySize, requestNote: "요청 사항 유지" }) });
  const booking = await book("11:00", 2);
  const second = await book("11:00", 4);
  const path = `/api/reservations/${booking.id}`;
  const expectedRevision = reservationEditRevision(booking);
  const requested = { expectedRevision, reservationTime: `${date}T11:00:00`, partySize: 2, tableSeats: booking.tableSeats, tableNumber: booking.tableNumber };
  const options = (changes = {}, headers = owner) => {
    const { reservationTime, partySize, expectedRevision } = { ...requested, ...changes };
    return apiRequest(`${path}/edit-options?${new URLSearchParams({ reservationTime, partySize, expectedRevision })}`, { headers });
  };
  const update = (changes = {}, headers = owner) => apiRequest(`${path}/edit`, { method: "PUT", headers, body: JSON.stringify({ ...requested, ...changes }) });
  assert.ok((await options()).tables.some(table => table.tableSeats === booking.tableSeats && table.tableNumber === booking.tableNumber));
  assert.deepEqual((await options({ partySize: 4 })).tables, []);
  await assert.rejects(update({ partySize: 4, tableSeats: second.tableSeats, tableNumber: second.tableNumber }), /배정 가능/);
  await assert.rejects(update({}, customer), /점주만/);
  await assert.rejects(options({}, customer), /점주만/);
  await assert.rejects(update({}, otherOwner), /예약을 찾을 수 없습니다/);
  await assert.rejects(update({ reservationTime: `${date}T15:00:00` }), /영업시간/);
  await assert.rejects(update({ reservationTime: "2099-02-30T11:00:00" }), /날짜/);
  await assert.rejects(update({ partySize: 0 }), /인원/);
  const blockedDate = "2099-04-09";
  await apiRequest(`${storePath}/reservation-blocks`, { method: "POST", headers: owner, body: JSON.stringify({ date: blockedDate, mode: "time", start: "11:30", end: "13:00" }) });
  await assert.rejects(options({ reservationTime: `${blockedDate}T11:00:00` }), /차단/);
  await assert.rejects(update({ reservationTime: `${blockedDate}T11:00:00` }), /차단/);
  assert.deepEqual(await apiRequest(path, { headers: owner }), booking);
  const updated = await update({ reservationTime: `${blockedDate}T09:00:00`, partySize: 3, tableSeats: 4, tableNumber: 1 });
  assert.deepEqual(updated, { ...booking, reservationTime: `${blockedDate}T09:00:00`, partySize: 3, tableSeats: 4, tableNumber: 1 });
  assert.deepEqual(await apiRequest(`/api/reservations/${second.id}`, { headers: customer }), second);
  await assert.rejects(update(), /예약 정보가 변경/);
  await apiRequest(`${path}/cancel`, { method: "PUT", headers: owner });
  await assert.rejects(options({ expectedRevision: reservationEditRevision(updated) }), /방문 예정/);
  const { apiRequest: reloaded } = await import("../src/api.js?reservation-edit-reload");
  assert.deepEqual(await reloaded(path, { headers: owner }), { ...updated, status: "CANCELED", refund: { rate: 100, amount: 20000 } });

  await apiRequest(`${storePath}/profile`, { method: "PUT", headers: owner, body: JSON.stringify({ ...profile, autoAssignSeats: false }) });
  const waiting = await book("11:00", 2, "2099-04-10");
  assert.equal(waiting.tableSeats, undefined);
  const waitingChanges = { expectedRevision: reservationEditRevision(waiting), reservationTime: "2099-04-11T11:00:00", partySize: 3 };
  const waitingOptions = await apiRequest(`/api/reservations/${waiting.id}/edit-options?${new URLSearchParams(waitingChanges)}`, { headers: owner });
  assert.ok(waitingOptions.tables.length > 0);
  assert.equal(waitingOptions.canKeepUnassigned, true);
  const waitingUpdated = await apiRequest(`/api/reservations/${waiting.id}/edit`, { method: "PUT", headers: owner, body: JSON.stringify({ ...waitingChanges, tableSeats: null, tableNumber: null }) });
  assert.equal(waitingUpdated.tableSeats, undefined);
  assert.equal(waitingUpdated.partySize, 3);
  assert.equal(waitingUpdated.reservationTime, waitingChanges.reservationTime);
});
