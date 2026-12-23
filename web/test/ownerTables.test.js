import { fixedTables } from "../src/tableCapacity.js";
import test from "node:test";
import assert from "node:assert/strict";
import { apiRequest } from "../src/api.js";

test("테이블 수량에서 수용 인원을 계산하고 매장 정보를 유지한다", async () => {
  const before = await apiRequest("/api/stores/1");
  const save = (capacityPerSlot, tableTypes, id = 1) => apiRequest("/api/stores/" + id + "/tables", {
    method: "PUT", headers: { Authorization: "Bearer demo-user-2" },
    body: JSON.stringify({ capacityPerSlot, tableTypes })
  });
  const rows = [{ seats: 4, quantity: 3, minGuests: 2 }, { seats: 2, quantity: 1, minGuests: 1 }];
  await save(10, rows);
  await assert.rejects(save(0, [{ seats: 2, quantity: 0 }]), /수용 인원/);
  await assert.rejects(save(1, [{ seats: 1, quantity: -1 }]), /수량/);
  await assert.rejects(save(2, rows, 2), /본인 매장/);
  assert.deepEqual(await apiRequest("/api/stores/1"), { ...before, capacityPerSlot: 14, tableTypes: rows });
  await assert.rejects(save(10, []), /수용 인원/);
  for (const seats of [0, -1, 1.5]) {
    await assert.rejects(save(10, [{ seats, quantity: 1 }]), /종류/);
  }
  await assert.rejects(save(10, [...rows, rows[0]]), /같은 종류/);
  const custom = [...rows, { seats: 8, quantity: 2, minGuests: 5 }];
  await save(10, custom);
  const restored = await apiRequest("/api/stores/1");
  assert.deepEqual(restored.tableTypes, custom);
  assert.equal(restored.capacityPerSlot, 30);
  for (const minGuests of [0, 2.5, 9]) {
    await assert.rejects(save(1, [{ seats: 8, quantity: 1, minGuests }]), /최소 이용 인원/);
  }
  const changed = await save(1, [...rows, { seats: 8, quantity: 2, minGuests: 8 }]);
  assert.equal(changed.capacityPerSlot, 30);
  assert.equal(fixedTables((await apiRequest("/api/stores/1")).tableTypes).at(-1).minGuests, 8);
  assert.equal(fixedTables([{ seats: 7, quantity: 2 }]).at(-1).minGuests, 4);
  const next = await save(1, [{ seats: 2, quantity: 0 }, { seats: 6, quantity: 3 }]);
  assert.equal(next.capacityPerSlot, 18);
});
