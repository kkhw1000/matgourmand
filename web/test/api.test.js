import assert from "node:assert/strict";
import test from "node:test";
import { apiRequest, authHeaders } from "../src/api.js";
import { mapStore } from "../src/storeData.js";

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
test("데모 예약 신청, 좌석 차감, 점주 확정과 고객 취소", async () => {
  const signIn = (email) => apiRequest("/api/auth/login", { method: "POST", body: JSON.stringify({ email }) });
  const customer = authHeaders(await signIn("customer@example.com"));
  const owner = authHeaders(await signIn("owner@example.com"));
  const [store] = await apiRequest("/api/stores");
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const date = tomorrow.toLocaleDateString("sv-SE");
  const timePath = `/api/stores/${store.id}/available-times?date=${date}&partySize=6`;
  const [time] = await apiRequest(timePath);
  assert.ok(time);
  const request = {
    method: "POST",
    headers: customer,
    body: JSON.stringify({ storeId: store.id, reservationTime: `${date}T${time}:00`, partySize: 6, requestNote: "" })
  };
  const reservation = await apiRequest("/api/reservations", request);
  assert.equal(reservation.status, "PENDING");
  assert.ok(!(await apiRequest(timePath)).includes(time));
  await assert.rejects(apiRequest("/api/reservations", request), /잔여석이 부족합니다/);
  const ownerReservations = await apiRequest(`/api/stores/${store.id}/reservations`, { headers: owner });
  assert.deepEqual(ownerReservations.filter((item) => !item.ownerExample), [reservation]);

  const detailPath = `/api/reservations/${reservation.id}`;
  await apiRequest(`${detailPath}/confirm`, { method: "PUT", headers: owner });
  assert.equal((await apiRequest("/api/reservations/me", { headers: customer }))[0].status, "CONFIRMED");
  await apiRequest(`${detailPath}/cancel`, { method: "PUT", headers: customer });
  assert.equal((await apiRequest(detailPath, { headers: customer })).status, "CANCELED");
  assert.ok((await apiRequest(timePath)).includes(time));
});
