import test from "node:test";
import assert from "node:assert/strict";
import { createOwnerReservationRefresh } from "../src/ownerReservationRefresh.js";

function fixture() {
  const requests = [];
  const successes = [];
  const errors = [];
  const busy = [];
  const refresh = createOwnerReservationRefresh({
    load: signal => new Promise((resolve, reject) => requests.push({ signal, resolve, reject })),
    onRefreshing: value => busy.push(value),
    onSuccess: rows => successes.push(rows),
    onError: error => errors.push(error)
  });
  return { refresh, requests, successes, errors, busy };
}

test("주기 조회와 수동 새로고침이 겹치면 하나의 요청만 실행하고 재시도한다", async () => {
  const { refresh, requests, successes, errors, busy } = fixture();
  const first = refresh.refresh();
  assert.equal(refresh.refresh(), first);
  await Promise.resolve();
  assert.equal(requests.length, 1);
  requests[0].resolve(["첫 조회"]);
  await first;
  const second = refresh.refresh();
  await Promise.resolve();
  const offline = new Error("offline");
  requests[1].reject(offline);
  await second;
  assert.deepEqual(successes, [["첫 조회"]]);
  assert.deepEqual(errors, [offline]);
  const retry = refresh.refresh();
  await Promise.resolve();
  requests[2].resolve(["다시 조회"]);
  await retry;
  assert.deepEqual(successes, [["첫 조회"], ["다시 조회"]]);
  assert.deepEqual(busy, [true, false, true, false, true, false]);
});

test("현장 등록이나 예약 상태 변경이 진행되면 이전 조회를 버리고 하나의 후속 조회만 실행한다", async () => {
  const { refresh, requests, successes } = fixture();
  const old = refresh.refresh();
  await Promise.resolve();
  const endMutation = refresh.beginMutation();
  refresh.refresh();
  refresh.invalidate();
  requests[0].resolve(["변경 전"]);
  await old;
  assert.equal(requests.length, 1);
  assert.deepEqual(successes, []);

  endMutation();
  const latest = refresh.refresh();
  await Promise.resolve();
  assert.equal(requests.length, 2);
  requests[1].resolve(["변경 후"]);
  await latest;
  assert.deepEqual(successes, [["변경 후"]]);
});

test("저장소가 변경된 시점 이전에 시작한 조회는 반영하지 않고 최신 조회를 실행한다", async () => {
  const { refresh, requests, successes, errors } = fixture();
  const old = refresh.refresh();
  await Promise.resolve();
  refresh.invalidate();
  refresh.invalidate();
  assert.equal(requests.length, 1);
  requests[0].reject(new Error("오래된 요청"));
  await old;
  const latest = refresh.refresh();
  await Promise.resolve();
  assert.equal(requests.length, 2);
  assert.deepEqual(errors, []);
  requests[1].resolve(["최신 상태"]);
  await latest;
  assert.deepEqual(successes, [["최신 상태"]]);
});

test("페이지를 벗어나면 진행 중인 요청 및 예정된 새 조회를 중단한다", async () => {
  const { refresh, requests, successes, errors } = fixture();
  const current = refresh.refresh();
  await Promise.resolve();
  refresh.invalidate();
  refresh.dispose();
  assert.equal(requests[0].signal.aborted, true);
  requests[0].resolve(["이미 종료된 페이지"]);
  await current;
  refresh.refresh();
  await Promise.resolve();
  assert.equal(requests.length, 1);
  assert.deepEqual(successes, []);
  assert.deepEqual(errors, []);
});
