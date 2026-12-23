import test from "node:test";
import assert from "node:assert/strict";
import { apiRequest } from "../src/api.js";

test("현장 손님은 점주만 등록하며 중복 착석을 막고 이동·퇴점 후 테이블을 반환한다", async () => {
  const owner = { Authorization: "Bearer demo-user-2" };
  const customer = { Authorization: "Bearer demo-user-1" };
  const walkIn = (changes = {}, headers = owner, id = 1) => apiRequest("/api/stores/" + id + "/walk-ins", {
    method: "POST", headers, body: JSON.stringify({ partySize: 3, tableSeats: 4, tableNumber: 2, durationMinutes: 120, ...changes })
  });
  const update = (id, action, body) => apiRequest("/api/reservations/" + id + "/" + action, {
    headers: owner, method: "PUT", body: JSON.stringify(body)
  });
  await apiRequest("/api/stores/1/tables", {
    method: "PUT", headers: owner,
    body: JSON.stringify({ tableTypes: [{ seats: 2, quantity: 1 }, { seats: 4, quantity: 3 }] })
  });
  await assert.rejects(walkIn({}, customer), /계정/);
  await assert.rejects(walkIn({}, owner, 2), /본인 매장/);
  await assert.rejects(walkIn({ partySize: 1 }), /인원 조건/);
  await assert.rejects(walkIn({ partySize: 2.5 }), /방문 인원/);
  await assert.rejects(walkIn({ durationMinutes: 90 }), /이용 시간/);
  await assert.rejects(walkIn({ partySize: 2, tableSeats: 2, tableNumber: 1 }), /예약 시간/);
  const visit = await walkIn();
  assert.equal(visit.walkIn, true);
  assert.equal(visit.status, "SEATED");
  assert.equal(visit.customerId, null);
  assert.equal(visit.durationMinutes, 120);
  assert.deepEqual(await apiRequest("/api/reservations/me", { headers: customer }), []);
  await assert.rejects(walkIn(), /이용 중/);
  await update(visit.id, "reassign", { tableSeats: 4, tableNumber: 3 });
  const second = await walkIn();
  assert.notEqual(second.id, visit.id);
  await assert.rejects(walkIn({ tableNumber: 3 }), /이용 중/);
  const done = await update(visit.id, "complete");
  assert.equal(done.status, "COMPLETED");
  assert.ok(Date.parse(done.completedAt) >= Date.parse(visit.createdAt));
  await assert.rejects(update(visit.id, "complete"), /현재 상태/);
  assert.equal((await walkIn({ tableNumber: 3 })).status, "SEATED");
});
