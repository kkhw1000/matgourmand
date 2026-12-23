import assert from "node:assert/strict";
import test from "node:test";
import { apiRequest, authHeaders } from "../src/api.js";
import { mapStore } from "../src/storeData.js";
import { arrivalInfo, availableTables, formatSeoulDate, needsTable, newReservationInfo } from "../src/ownerBookingRules.js";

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
  let saved = JSON.stringify({ autoBookingSeeded: true, exampleMenuSeeded: true, manualAssignmentExamplesSeeded: true, imminentReservationExampleSeeded: true, additionalImminentReservationExampleSeeded: true, newReservationExampleSeeded: true, reservationStatusExamplesSeeded: ["SEATED", "COMPLETED", "CANCELED", "NO_SHOW"], users, reservations: [existing, ...oldExamples], storeSettings: { 1: settings } });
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

test("저장된 데모 요청사항만 한 번 교체하고 예약 정보와 직접 작성한 요청은 유지한다", async t => {
  const base = { storeId: 1, status: "CONFIRMED", reservationTime: "2099-04-08T18:00:00", durationMinutes: 120, partySize: 3 };
  const rows = [
    { ...base, id: -1, customerId: -1, ownerExample: true, customerName: "윤서아(테스트)", requestNote: "기념일 방문입니다." },
    { ...base, id: -2, customerId: -2, ownerExample: true, customerName: "강서준(테스트)", requestNote: "유아 동반 예정입니다." },
    { ...base, id: -3, customerId: -3, ownerExample: true, customerName: "한도윤(테스트)", requestNote: "" },
    { ...base, id: -4, customerId: -4, ownerExample: true, customerName: "오유나(테스트)", requestNote: "직접 수정한 예시 요청" },
    { ...base, id: 10, customerId: 1, customerName: "윤서아(테스트)", requestNote: "기념일 방문입니다." }
  ];
  const settings = { autoAssignSeats: false, description: "기존 설정" };
  const users = [{ id: 2, role: "OWNER" }];
  let saved = JSON.stringify({ autoBookingSeeded: true, exampleMenuSeeded: true, reservationExamplesV2Seeded: true, imminentReservationExampleSeeded: true,
    additionalImminentReservationExampleSeeded: true, newReservationExampleSeeded: true, reservationStatusExamplesSeeded: ["SEATED", "COMPLETED", "CANCELED", "NO_SHOW"],
    users, reservations: rows, storeSettings: { 1: settings } });
  let writes = 0;
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => saved, setItem: (_, value) => { saved = value; writes++; } } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  const list = () => apiRequest("/api/stores/1/reservations", { headers: { Authorization: "Bearer demo-user-2" } });
  await list();
  const state = JSON.parse(saved);
  assert.match(state.reservations[0].requestNote, /케이크/);
  assert.ok(state.reservations[1].requestNote.length > 150);
  assert.deepEqual(state.reservations.map((row, index) => ({ ...row, requestNote: rows[index].requestNote })), rows);
  assert.deepEqual(state.reservations.slice(2), rows.slice(2));
  assert.deepEqual(state.storeSettings[1], settings);
  assert.deepEqual(state.users, users);
  assert.equal(writes, 1);
  await list();
  assert.equal(writes, 1);
  assert.deepEqual(JSON.parse(saved), state);
});

test("기존 예시를 유지하면서 오늘의 상태 예시 네 건을 한 번만 추가하고 테이블 충돌을 피한다", async t => {
  const today = formatSeoulDate(Date.now());
  const existing = { id: 10, storeId: 1, customerId: 1, customerName: "기존 고객", status: "SEATED", reservationTime: `${today}T00:00:00`, durationMinutes: 120, tableSeats: 2, tableNumber: 1, partySize: 2 };
  const oldExample = { ...existing, id: -1, ownerExample: true, status: "CANCELED", customerName: "기존 예시" };
  const settings = { autoAssignSeats: false, tableTypes: [{ seats: 2, quantity: 1 }, { seats: 4, quantity: 1 }] };
  let saved = JSON.stringify({ autoBookingSeeded: true, exampleMenuSeeded: true, reservationExamplesV2Seeded: true, imminentReservationExampleSeeded: true, additionalImminentReservationExampleSeeded: true, newReservationExampleSeeded: true, users: [{ id: 2, role: "OWNER" }], reservations: [existing, oldExample], storeSettings: { 1: settings } });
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
  let saved = JSON.stringify({ autoBookingSeeded: true, exampleMenuSeeded: true, reservationExamplesV2Seeded: true, imminentReservationExampleSeeded: true, additionalImminentReservationExampleSeeded: true, newReservationExampleSeeded: true, users: [{ id: 2, role: "OWNER" }], reservations: [existing], storeSettings: { 1: { capacityPerSlot: 2, tableTypes: [{ seats: 2, quantity: 1 }] } } });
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
    saved = JSON.stringify({ autoBookingSeeded: true, exampleMenuSeeded: true, reservationExamplesV2Seeded: true, additionalImminentReservationExampleSeeded: true, newReservationExampleSeeded: true,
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

test("기존 방문 임박 예시를 보존하고 추가 예시 한 건을 다른 테이블에 한 번만 배정한다", async t => {
  const now = Date.parse("2026-12-23T10:00:00+09:00");
  t.mock.timers.enable({ apis: ["Date"], now });
  const prior = { id: -1, ownerExample: true, storeId: 1, customerId: -1, customerName: "방문 임박 예시(테스트)", status: "CONFIRMED", reservationTime: "2026-12-23T10:20:00+09:00", durationMinutes: 120, tableSeats: 2, tableNumber: 1, partySize: 2 };
  const settings = { autoAssignSeats: true, tableTypes: [{ seats: 2, quantity: 2 }], hours: Array(7).fill({ closed: true }) };
  let saved = JSON.stringify({ autoBookingSeeded: true, exampleMenuSeeded: true, reservationExamplesV2Seeded: true, imminentReservationExampleSeeded: true, newReservationExampleSeeded: true,
    reservationStatusExamplesSeeded: ["SEATED", "COMPLETED", "CANCELED", "NO_SHOW"], users: [{ id: 2, role: "OWNER" }], reservations: [prior], storeSettings: { 1: settings } });
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => saved, setItem: (_, value) => { saved = value; } } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  const headers = { Authorization: "Bearer demo-user-2" };
  const list = () => apiRequest("/api/stores/1/reservations", { headers });
  const rows = await list();
  const example = rows.find(row => row.customerName === "방문 임박 추가 예시(테스트)");
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], prior);
  assert.equal(example.status, "CONFIRMED");
  assert.equal(example.tableNumber, 2);
  assert.equal(arrivalInfo(example, now).minutes, 29);
  assert.equal(arrivalInfo(example, now).group, "soon");
  assert.deepEqual(JSON.parse(saved).storeSettings[1], settings);
  await apiRequest(`/api/reservations/${example.id}/cancel`, { method: "PUT", headers });
  assert.equal((await list()).find(row => row.id === example.id).status, "CANCELED");
  assert.equal((await list()).length, 2);
});

test("새 브라우저 저장소에도 기존 예시와 방문 임박 예시 두 건, 신규 접수 예시를 한 번만 생성한다", async t => {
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
  assert.equal(rows.length, 17);
  assert.equal(rows.filter(row => row.customerName === "방문 임박 예시(테스트)").length, 1);
  assert.equal(rows.filter(row => row.customerName === "방문 임박 추가 예시(테스트)").length, 1);
  assert.ok(rows.find(row => row.customerName === "강서준(테스트)").requestNote.length > 150);
  assert.ok(rows.some(row => row.ownerExample && row.requestNote === ""));
  assert.equal(rows.filter(row => newReservationInfo(row)).length, 1);
  assert.equal(rows.filter(row => row.newReservationExample).length, 1);
  assert.equal((await list()).length, 17);
});

test("기존 브라우저에 신규 접수 예시를 한 번만 배정하고 새로고침해도 접수 시간을 유지한다", async t => {
  const now = Date.parse("2026-12-23T10:00:00+09:00");
  t.mock.timers.enable({ apis: ["Date"], now });
  const existing = { id: 10, storeId: 1, customerId: 1, customerName: "기존 고객", status: "CONFIRMED", reservationTime: "2026-12-23T11:30:00", durationMinutes: 120, tableSeats: 2, tableNumber: 1, partySize: 2 };
  const settings = { autoAssignSeats: true, capacityPerSlot: 2, tableTypes: [{ seats: 2, quantity: 1 }] };
  let saved = JSON.stringify({ autoBookingSeeded: true, exampleMenuSeeded: true, reservationExamplesV2Seeded: true, imminentReservationExampleSeeded: true,
    additionalImminentReservationExampleSeeded: true, reservationRequestNotesSeeded: true, reservationStatusExamplesSeeded: ["SEATED", "COMPLETED", "CANCELED", "NO_SHOW"],
    users: [{ id: 2, role: "OWNER" }], reservations: [existing], storeSettings: { 1: settings } });
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => saved, setItem: (_, value) => { saved = value; } } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  const list = () => apiRequest("/api/stores/1/reservations", { headers: { Authorization: "Bearer demo-user-2" } });
  const rows = await list();
  const example = rows.find(row => row.newReservationExample);
  assert.equal(rows.length, 2);
  assert.equal(example.createdAt, new Date(now).toISOString());
  assert.equal(example.customerName, "신규 접수 예시(테스트)");
  assert.equal(newReservationInfo(example, now).minutes, 0);
  assert.ok(availableTables(await apiRequest("/api/stores/1"), [existing], example).some(table => table.tableNumber === example.tableNumber));
  assert.deepEqual(JSON.parse(saved).reservations[0], existing);
  assert.deepEqual(JSON.parse(saved).storeSettings[1], settings);
  t.mock.timers.setTime(now + 600000);
  assert.deepEqual(await list(), rows);
  assert.equal(newReservationInfo(example), null);
});
