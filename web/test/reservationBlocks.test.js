import test from "node:test";
import assert from "node:assert/strict";
import { apiRequest } from "../src/api.js";
import { validateReservationBlock, blockOverlapsReservation, blocksOverlap, overlappingReservations } from "../src/reservationBlocks.js";

const now = Date.parse("2098-01-01T12:00:00+09:00");
const date = "2099-04-08";
const block = { date, mode: "time", start: "18:00", end: "21:00", reason: "대관" };

test("차단 시간과 이용 구간은 서울 기준으로 겹치며 맞닿은 시간은 허용한다", () => {
  const row = (reservationTime, durationMinutes = 120) => ({ reservationTime, durationMinutes, status: "CONFIRMED" });
  assert.equal(blockOverlapsReservation(block, row(`${date}T16:00:00`)), false);
  assert.equal(blockOverlapsReservation(block, row(`${date}T16:01:00`)), true);
  assert.equal(blockOverlapsReservation(block, row(`${date}T21:00:00`)), false);
  const full = validateReservationBlock({ date, mode: "all" }, now);
  assert.equal(blockOverlapsReservation(full, row("2099-04-07T23:30:00")), true);
  assert.equal(blockOverlapsReservation(full, row("2099-04-08T15:00:00Z")), false);
  assert.equal(blocksOverlap(block, { ...block, start: "21:00", end: "22:00" }), false);
  assert.equal(overlappingReservations(block, [row(`${date}T18:00:00`), { ...row(`${date}T18:30:00`), status: "CANCELED" }]).length, 1);
  assert.throws(() => validateReservationBlock({ ...block, date: "2099-02-30" }, now), /날짜/);
  assert.throws(() => validateReservationBlock({ ...block, end: block.start }, now), /종료/);
});

test("점주의 차단 등록과 해제는 신규 예약에만 적용되며 저장된 예약은 유지한다", async () => {
  const owner = { Authorization: "Bearer demo-user-2" };
  const customer = { Authorization: "Bearer demo-user-1" };
  const path = "/api/stores/1/reservation-blocks";
  const create = (input, headers = owner, url = path) => apiRequest(url, { method: "POST", headers, body: JSON.stringify(input) });
  const book = time => apiRequest("/api/reservations", { method: "POST", headers: customer, body: JSON.stringify({ storeId: 1, reservationTime: `${date}T${time}:00`, partySize: 2, requestNote: "" }) });
  const times = () => apiRequest(`/api/stores/1/available-times?date=${date}&partySize=2`);
  const original = await times();
  assert.ok(original.includes("17:30"));
  const existing = await book("17:30");
  await assert.rejects(create(block, customer), /계정/);
  await assert.rejects(create(block, owner, "/api/stores/2/reservation-blocks"), /본인 매장/);
  const saved = await create(block);
  assert.equal(saved.blocks.length, 1);
  assert.equal(saved.reservations.find(row => row.id === existing.id).status, "CONFIRMED");
  await assert.rejects(create(block), /겹칩니다/);
  assert.ok(!(await times()).includes("18:00"));
  await assert.rejects(book("18:00"), /신규 예약/);
  assert.equal((await apiRequest(path, { headers: owner })).blocks[0].id, saved.blocks[0].id);
  const all = await create({ date: "2099-04-09", mode: "all" });
  assert.deepEqual(await apiRequest("/api/stores/1/available-times?date=2099-04-09&partySize=2"), []);
  await assert.rejects(apiRequest(`${path}?blockId=${saved.blocks[0].id}`, { method: "DELETE", headers: customer }), /계정/);
  await apiRequest(`${path}?blockId=${saved.blocks[0].id}`, { method: "DELETE", headers: owner });
  assert.equal((await apiRequest(path, { headers: owner })).blocks.length, 1);
  assert.equal((await apiRequest(`/api/reservations/${existing.id}`, { headers: customer })).status, "CONFIRMED");
  await apiRequest(`${path}?blockId=${all.blocks[1].id}`, { method: "DELETE", headers: owner });
  assert.ok((await apiRequest("/api/stores/1/available-times?date=2099-04-09&partySize=2")).length > 0);
});

test("브라우저 저장소에서 재접속해도 예약 차단을 유지하고 공개 매장 정보에는 사유를 제공하지 않는다", async t => {
  let saved = null;
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => saved, setItem: (_, value) => { saved = value; } } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  const headers = { Authorization: "Bearer demo-user-2" };
  const path = "/api/stores/1/reservation-blocks";
  const result = await apiRequest(path, { method: "POST", headers, body: JSON.stringify({ date, mode: "all", reason: "내부 운영 사정" }) });
  assert.equal(JSON.parse(saved).storeSettings[1].reservationBlocks[0].reason, "내부 운영 사정");
  const { apiRequest: reloaded } = await import("../src/api.js?reservation-block-reload");
  assert.deepEqual((await reloaded(path, { headers })).blocks, result.blocks);
  assert.deepEqual(await reloaded(`/api/stores/1/available-times?date=${date}&partySize=2`), []);
  assert.equal((await reloaded("/api/stores/1")).reservationBlocks, undefined);
  await reloaded(`${path}?blockId=${result.blocks[0].id}`, { method: "DELETE", headers });
  assert.ok((await reloaded(`/api/stores/1/available-times?date=${date}&partySize=2`)).length > 0);
});
