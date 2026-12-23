import test from "node:test";
import assert from "node:assert/strict";
import { apiRequest, authHeaders } from "../src/api.js";
import { mapStore } from "../src/storeData.js";

test("매장 정원은 예약 시작 시각별로 적용되고 예약된 테이블을 없앨 수 없다", async () => {
  const login = async email => authHeaders(await apiRequest("/api/auth/login", {method:"POST", body:JSON.stringify({email})}));
  const owner = await login("owner@example.com");
  const customer = await login("customer@example.com");
  const path = "/api/stores/1";
  const store = await apiRequest(path);
  const hours = Array(7).fill({closed:false, open:"11:00", close:"13:00"});
  const save = capacityPerSlot => apiRequest(path + "/profile", {
    method:"PUT", headers:owner, body:JSON.stringify({...store, hours, capacityPerSlot})
  });
  const available = size => apiRequest(path + "/available-times?date=2099-01-06&partySize=" + size);
  for (const invalid of [0, -1, 1.5, null]) await assert.rejects(save(invalid), /최대 수용 인원/);
  await save(store.capacityPerSlot);
  const setTables = tableTypes => apiRequest(path + "/tables", {
    method:"PUT", headers:owner, body:JSON.stringify({tableTypes})
  });
  await setTables([{seats:8, quantity:1}, {seats:2, quantity:1}]);
  assert.equal(mapStore(await apiRequest(path)).capacityPerSlot, 10);
  assert.deepEqual(await available(11), []);
  const booking = await apiRequest("/api/reservations", {
    method:"POST", headers:customer, body:JSON.stringify({storeId:1,reservationTime:"2099-01-06T11:00:00",partySize:8})
  });
  assert.ok((await available(2)).includes("11:00"));
  assert.ok(!(await available(3)).includes("11:00"));
  await assert.rejects(setTables([{seats:1, quantity:1}]), /배정된 예약/);
  assert.deepEqual(await available(8), []);
  assert.equal((await apiRequest("/api/reservations/" + booking.id,{headers:customer})).partySize,8);
});
