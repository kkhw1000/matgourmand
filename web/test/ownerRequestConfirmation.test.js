import assert from "node:assert/strict";
import test from "node:test";
import { requestConfirmationKey, requestConfirmationStored, storeRequestConfirmation } from "../src/ownerRequestConfirmation.js";

test("요청사항 확인은 점주·매장·예약·접수 시각별로 저장하고 잘못된 값을 확인 처리하지 않는다", t => {
  const entries = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: key => entries.get(key), setItem: (key, value) => entries.set(key, value) } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  const row = { id: 1, storeId: 2, createdAt: "2026-12-23T10:00:00+09:00" };
  const key = requestConfirmationKey(3, row);
  assert.equal(requestConfirmationStored(key), false);
  entries.set(key, "invalid");
  assert.equal(requestConfirmationStored(key), false);
  storeRequestConfirmation(key);
  assert.equal(requestConfirmationStored(requestConfirmationKey(3, row)), true);
  assert.equal(requestConfirmationStored(requestConfirmationKey(4, row)), false);
  assert.equal(requestConfirmationStored(requestConfirmationKey(3, { ...row, storeId: 3 })), false);
  assert.equal(requestConfirmationStored(requestConfirmationKey(3, { ...row, id: 2 })), false);
  assert.equal(requestConfirmationStored(requestConfirmationKey(3, { ...row, createdAt: "2026-12-23T10:01:00+09:00" })), false);
  assert.equal(requestConfirmationKey(3, { ...row, createdAt: "invalid" }), null);
  assert.equal(requestConfirmationKey(null, row), null);
});
