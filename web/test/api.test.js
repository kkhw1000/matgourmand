import assert from "node:assert/strict";
import test from "node:test";
import { apiRequest, authHeaders } from "../src/api.js";
import { mapStore } from "../src/storeData.js";
import { arrivalInfo, availableTables, formatSeoulDate, needsTable } from "../src/ownerBookingRules.js";

// 식당 목록에 필요한 지역·테마·가격·예약 가능 상태가 API 데이터에서 유지되는지 확인한다.
test("식당 API 응답이 목록 화면에서 사용할 정보로 변환된다", () => {
  const store = mapStore({
    id: 7,
    name: "성수 비스트로",
    address: "서울 성수동",
    description: "프렌치 다이닝",
    region: "성수",
    theme: "프렌치",
    averagePrice: 40000,
    status: "OPEN"
  });

  assert.equal(store.id, "7");
  assert.equal(store.region, "성수");
  assert.equal(store.theme, "프렌치");
  assert.equal(store.averagePrice, 40000);
  assert.equal(store.availableNow, true);
});

// 고객 예약과 점주 처리가 같은 로컬 데이터를 사용한다.
test("데모 예약 신청, 좌석 차감, 자동 확정과 고객 취소", async () => {
  const signIn = (email) => apiRequest("/api/auth/login", { method: "POST", body: JSON.stringify({ email }) });
  const customer = authHeaders(await signIn("customer@example.com"));
  const owner = authHeaders(await signIn("owner@example.com"));
  const [store] = await apiRequest("/api/stores");
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const date = tomorrow.toLocaleDateString("sv-SE");
  const timePath = `/api/stores/${store.id}/available-times?date=${date}&partySize=4`;
  const [time] = await apiRequest(timePath);
  assert.ok(time);
  const request = {
    method: "POST",
    headers: customer,
    body: JSON.stringify({ storeId: store.id, reservationTime: `${date}T${time}:00`, partySize: 4, requestNote: "" })
  };
  const reservation = await apiRequest("/api/reservations", request);
  assert.equal(reservation.status, "CONFIRMED");
  assert.ok(!(await apiRequest(timePath)).includes(time));
  await assert.rejects(apiRequest("/api/reservations", request), /빈 테이블/);
  const ownerReservations = await apiRequest(`/api/stores/${store.id}/reservations`, { headers: owner });
  assert.deepEqual(ownerReservations.filter((item) => !item.ownerExample), [reservation]);

  const detailPath = `/api/reservations/${reservation.id}`;
  assert.equal(reservation.tableSeats, 4);
  assert.equal(reservation.tableNumber, 1);
  assert.equal((await apiRequest("/api/reservations/me", { headers: customer }))[0].status, "CONFIRMED");
  await apiRequest(`${detailPath}/cancel`, { method: "PUT", headers: customer });
  assert.equal((await apiRequest(detailPath, { headers: customer })).status, "CANCELED");
  assert.ok((await apiRequest(timePath)).includes(time));
});

test("수동 배정은 예약 확정을 유지하며 대기 팀을 수용할 수 있는 배정만 허용한다", async () => {
  const signIn = (email) => apiRequest("/api/auth/login", { method: "POST", body: JSON.stringify({ email }) });
  const owner = authHeaders(await signIn("owner@example.com"));
  const customer = authHeaders(await signIn("customer@example.com"));
  const storePath = "/api/stores/1";
  const store = await apiRequest(storePath);
  assert.equal(store.autoAssignSeats, true);
  const profile = { ...store, hours: Array(7).fill({ open: "09:00", close: "22:00" }) };
  const saveMode = autoAssignSeats => apiRequest(`${storePath}/profile`, {
    method: "PUT", headers: owner, body: JSON.stringify({ ...profile, autoAssignSeats })
  });
  assert.equal((await saveMode(false)).autoAssignSeats, false);
  assert.equal(mapStore(await apiRequest(storePath)).autoAssignSeats, false);
  const date = "2099-04-08";
  const slots = partySize => apiRequest(`${storePath}/available-times?date=${date}&partySize=${partySize}`);
  const book = (partySize, time = "12:00") => apiRequest("/api/reservations", {
    method: "POST", headers: customer, body: JSON.stringify({ storeId: 1, partySize, reservationTime: `${date}T${time}:00` })
  });
  const update = (id, action, table) => apiRequest(`/api/reservations/${id}/${action}`, {
    method: "PUT", headers: owner, body: JSON.stringify(table)
  });
  const queue = async () => (await apiRequest(`${storePath}/reservations`, { headers: owner })).filter(needsTable);
  const small = await book(2);
  const large = await book(4);
  assert.equal(small.status, "CONFIRMED");
  assert.equal(large.status, "CONFIRMED");
  assert.equal(small.tableSeats, undefined);
  assert.equal(large.tableSeats, undefined);
  assert.equal((await queue()).length, 2);
  assert.ok(!(await slots(1)).includes("12:00"));
  assert.ok(!(await slots(4)).includes("13:30"));
  await assert.rejects(book(1), /빈 테이블/);
  await assert.rejects(update(small.id, "reassign", { tableSeats: 4, tableNumber: 1 }), /사용 중/);
  await assert.rejects(apiRequest(`${storePath}/tables`, { method: "PUT", headers: owner,
    body: JSON.stringify({ tableTypes: [{ seats: 4, quantity: 1, minGuests: 2 }] }) }), /미배정 예약/);
  await saveMode(true);
  assert.equal((await queue()).length, 2);
  const automatic = await book(2, "15:00");
  assert.equal(automatic.tableSeats, 2);
  const assigned = await update(small.id, "reassign", { tableSeats: 2, tableNumber: 1 });
  assert.equal(assigned.status, "CONFIRMED");
  assert.equal(assigned.tableSeats, 2);
  assert.deepEqual((await queue()).map(row => row.id), [large.id]);
  await update(large.id, "cancel");
  assert.equal((await queue()).length, 0);
  assert.ok((await slots(4)).includes("12:00"));
});

test("기존 브라우저 예시를 새 예약 10건으로 한 번만 교체하고 사용자 데이터는 유지한다", async t => {
  const existing = { id: 10, storeId: 1, customerId: 1, customerName: "기존 고객", status: "CANCELED", reservationTime: "2020-01-01T11:30:00", durationMinutes: 120 };
  const oldExamples = [
    { ...existing, id: -1, ownerExample: true, customerName: "기존 예시 A", status: "CONFIRMED", tableSeats: 2, tableNumber: 1 },
    { ...existing, id: -2, ownerExample: true, customerName: "기존 예시 B", status: "CONFIRMED" }
  ];
  const settings = { autoAssignSeats: true, description: "기존 설정", tableTypes: [{ seats: 2, quantity: 1 }, { seats: 4, quantity: 1 }] };
  const users = [{ id: 2, role: "OWNER" }, { id: 3, role: "CUSTOMER", name: "직접 만든 계정" }];
  let saved = JSON.stringify({ autoBookingSeeded: true, exampleMenuSeeded: true, manualAssignmentExamplesSeeded: true, imminentReservationExampleSeeded: true, reservationStatusExamplesSeeded: ["SEATED", "COMPLETED", "CANCELED", "NO_SHOW"], users, reservations: [existing, ...oldExamples], storeSettings: { 1: settings } });
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: () => saved, setItem: (_, value) => { saved = value; }
  } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  const headers = { Authorization: "Bearer demo-user-2" };
  const list = () => apiRequest("/api/stores/1/reservations", { headers });
  const store = await apiRequest("/api/stores/1");
  const rows = await list();
  const waiting = rows.filter(needsTable);
  assert.equal(waiting.length, 3);
  assert.equal(rows.length, 11);
  assert.equal(rows.filter(row => row.ownerExample).length, 10);
  assert.equal(new Set(rows.map(row => row.id)).size, 11);
  assert.ok(rows.every(row => !oldExamples.some(old => old.customerName === row.customerName)));
  assert.ok(new Set(waiting.map(row => row.reservationTime.slice(0, 10))).size >= 2);
  assert.deepEqual(new Set(rows.filter(row => row.ownerExample).map(row => row.status)), new Set(["SEATED", "CONFIRMED", "COMPLETED", "NO_SHOW", "CANCELED"]));
  assert.deepEqual(JSON.parse(saved).storeSettings[1], settings);
  assert.deepEqual(JSON.parse(saved).users, users);
  assert.deepEqual(JSON.parse(saved).reservations.find(row => row.id === existing.id), existing);
  assert.equal((await list()).length, 11);
  for (const row of waiting) {
    const options = availableTables(store, await list(), row);
    assert.ok(options.length > 0);
    await apiRequest(`/api/reservations/${row.id}/reassign`, { method: "PUT", headers, body: JSON.stringify(options[0]) });
  }
  assert.equal((await list()).filter(needsTable).length, 0);
  await apiRequest(`/api/reservations/${waiting[0].id}/cancel`, { method: "PUT", headers });
  assert.equal((await list()).find(row => row.id === waiting[0].id).status, "CANCELED");
  assert.equal((await list()).length, 11);
});

test("기존 예시를 유지하면서 오늘의 상태 예시 네 건을 한 번만 추가하고 테이블 충돌을 피한다", async t => {
  const today = formatSeoulDate(Date.now());
  const existing = { id: 10, storeId: 1, customerId: 1, customerName: "기존 고객", status: "SEATED", reservationTime: `${today}T00:00:00`, durationMinutes: 120, tableSeats: 2, tableNumber: 1, partySize: 2 };
  const oldExample = { ...existing, id: -1, ownerExample: true, status: "CANCELED", customerName: "기존 예시" };
  const settings = { autoAssignSeats: false, tableTypes: [{ seats: 2, quantity: 1 }, { seats: 4, quantity: 1 }] };
  let saved = JSON.stringify({ autoBookingSeeded: true, exampleMenuSeeded: true, reservationExamplesV2Seeded: true, imminentReservationExampleSeeded: true, users: [{ id: 2, role: "OWNER" }], reservations: [existing, oldExample], storeSettings: { 1: settings } });
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => saved, setItem: (_, value) => { saved = value; } } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  const headers = { Authorization: "Bearer demo-user-2" };
  const list = () => apiRequest("/api/stores/1/reservations", { headers });
  const rows = await list();
  const examples = rows.filter(row => row.customerName.includes("(상태 예시)"));
  assert.equal(rows.length, 6);
  assert.equal(examples.length, 4);
  assert.deepEqual(new Set(examples.map(row => row.status)), new Set(["SEATED", "COMPLETED", "CANCELED", "NO_SHOW"]));
  assert.ok(examples.every(row => row.reservationTime.slice(0, 10) === today));
  assert.equal(examples.find(row => row.status === "SEATED").tableSeats, 4);
  assert.deepEqual(JSON.parse(saved).storeSettings[1], settings);
  assert.deepEqual(JSON.parse(saved).reservations.slice(0, 2), [existing, oldExample]);
  const seated = examples.find(row => row.status === "SEATED");
  await apiRequest(`/api/reservations/${seated.id}/complete`, { method: "PUT", headers });
  assert.equal((await list()).find(row => row.id === seated.id).status, "COMPLETED");
  assert.equal((await list()).length, 6);
});

test("테이블이 모두 사용 중이면 이용 중 예시는 자리가 생길 때만 추가한다", async t => {
  const today = formatSeoulDate(Date.now());
  const existing = { id: 10, storeId: 1, customerId: 1, customerName: "기존 고객", status: "SEATED", reservationTime: `${today}T00:00:00`, durationMinutes: 120, tableSeats: 2, tableNumber: 1, partySize: 2 };
  let saved = JSON.stringify({ autoBookingSeeded: true, exampleMenuSeeded: true, reservationExamplesV2Seeded: true, imminentReservationExampleSeeded: true, users: [{ id: 2, role: "OWNER" }], reservations: [existing], storeSettings: { 1: { capacityPerSlot: 2, tableTypes: [{ seats: 2, quantity: 1 }] } } });
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => saved, setItem: (_, value) => { saved = value; } } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  const headers = { Authorization: "Bearer demo-user-2" };
  const list = () => apiRequest("/api/stores/1/reservations", { headers });
  assert.equal((await list()).length, 4);
  assert.equal((await list()).filter(row => row.status === "SEATED").length, 1);
  await apiRequest(`/api/reservations/${existing.id}/complete`, { method: "PUT", headers });
  const rows = await list();
  assert.equal(rows.length, 5);
  assert.equal(rows.filter(row => row.status === "SEATED").length, 1);
  assert.equal(rows.find(row => row.status === "SEATED").tableSeats, 2);
  assert.equal((await list()).length, 5);
});

test("방문 임박 예시는 충돌이 없을 때 29분 후 한 건만 생성하고 자동배정 설정을 따른다", async t => {
  const now = Date.parse("2026-12-23T10:00:00+09:00");
  t.mock.timers.enable({ apis: ["Date"], now });
  const today = formatSeoulDate(now);
  const existing = { id: 10, storeId: 1, customerId: 1, customerName: "기존 고객", status: "SEATED", reservationTime: `${today}T09:50:00+09:00`, durationMinutes: 120, tableSeats: 2, tableNumber: 1, partySize: 2 };
  const occupied = { ...existing, id: 11, tableSeats: 4, partySize: 3 };
  let saved;
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => saved, setItem: (_, value) => { saved = value; } } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  const headers = { Authorization: "Bearer demo-user-2" };
  const list = () => apiRequest("/api/stores/1/reservations", { headers });
  for (const autoAssignSeats of [true, false]) {
    const settings = { autoAssignSeats, tableTypes: [{ seats: 2, quantity: 1 }, { seats: 4, quantity: 1 }], hours: Array(7).fill({ closed: true }) };
    saved = JSON.stringify({ autoBookingSeeded: true, exampleMenuSeeded: true, reservationExamplesV2Seeded: true,
      reservationStatusExamplesSeeded: ["SEATED", "COMPLETED", "CANCELED", "NO_SHOW"], users: [{ id: 2, role: "OWNER" }],
      reservations: [existing, occupied], storeSettings: { 1: settings } });
    assert.equal((await list()).length, 2);
    await apiRequest(`/api/reservations/${occupied.id}/complete`, { method: "PUT", headers });
    const rows = await list();
    const example = rows.find(row => row.customerName === "방문 임박 예시(테스트)");
    assert.equal(rows.length, 3);
    assert.equal(example.status, "CONFIRMED");
    assert.equal(example.tableSeats, autoAssignSeats ? 4 : undefined);
    assert.equal(example.reservationTime.slice(0, 10), today);
    assert.equal(arrivalInfo(example, now).group, "soon");
    assert.equal(arrivalInfo(example, now).minutes, 29);
    assert.deepEqual(JSON.parse(saved).storeSettings[1], settings);
    assert.deepEqual(JSON.parse(saved).reservations[0], existing);
    await apiRequest(`/api/reservations/${example.id}/cancel`, { method: "PUT", headers });
    assert.equal((await list()).find(row => row.id === example.id).status, "CANCELED");
    assert.equal((await list()).length, 3);
  }
});

test("새 브라우저 저장소에도 기존 예시와 방문 임박 예시를 한 번만 생성한다", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-23T10:00:00+09:00") });
  let saved = JSON.stringify({ users: [{ id: 2, role: "OWNER" }], reservations: [], storeSettings: { 1: {
    capacityPerSlot: 8, tableTypes: [{ seats: 2, quantity: 4 }]
  } } });
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => saved, setItem: (_, value) => { saved = value; } } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  const list = () => apiRequest("/api/stores/1/reservations", { headers: { Authorization: "Bearer demo-user-2" } });
  const rows = await list();
  assert.equal(rows.length, 15);
  assert.equal(rows.filter(row => row.customerName === "방문 임박 예시(테스트)").length, 1);
  assert.equal((await list()).length, 15);
});
