import test from "node:test";
import assert from "node:assert/strict";
import { apiRequest, authHeaders } from "../src/api.js";
import { mapStore } from "../src/storeData.js";

test("탭별 저장은 다른 탭의 입력을 검증하거나 덮어쓰지 않는다", async () => {
  const session = await apiRequest("/api/auth/login", { method: "POST", body: JSON.stringify({email:"owner@example.com"}) });
  const [original] = await apiRequest("/api/stores");
  const path = "/api/stores/" + original.id;
  const save = (section, data) => apiRequest(path + "/" + section, {
    method: "PUT", headers: authHeaders(session), body: JSON.stringify(data)
  });
  const menu = [{id:"tea", name:"차", price:3500}];
  const first = await save("menu", {menu, address:""});
  assert.equal(first.address, original.address);
  assert.equal(first.menu[0].name, "차");
  const profile = {address:"서울 성동구", description:"새 소개", hours:Array(7).fill({closed:true})};
  await save("profile", {...profile, menu:[{price:1}]});
  const result = await apiRequest(path);
  assert.equal(result.description, "새 소개");
  assert.deepEqual(result.menu, first.menu);
  await assert.rejects(save("menu", {menu:[{price:1}]}), /100원/);
  assert.deepEqual((await apiRequest(path)).menu, first.menu);
  assert.equal((await save("menu", {menu:[]})).description, "새 소개");
});

test("메뉴의 노출 순서와 품절 상태를 보존하고 판매 중지 메뉴는 고객 화면에서 숨긴다", async () => {
  const session = await apiRequest("/api/auth/login", { method: "POST", body: JSON.stringify({email:"owner@example.com"}) });
  const [store] = await apiRequest("/api/stores");
  const path = "/api/stores/" + store.id;
  const save = menu => apiRequest(path, {
    method: "PUT", headers: authHeaders(session),
    body: JSON.stringify({ ...store, hours: Array(7).fill({ closed: true }), menu })
  });
  const main = { id: "a", name: "솥밥", price: 12000, category: "메인" };
  const drink = { id: "b", name: "유자차", price: 4000, category: "음료", soldOut: true };
  const hidden = { id: "c", name: "빙수", price: 8000, visible: false };
  await save([main, hidden, drink]);
  await save([drink, hidden, main]);
  const reloaded = await apiRequest(path);
  assert.deepEqual(reloaded.menu.map(item => item.id), ["b", "c", "a"]);
  assert.equal(reloaded.menu[1].visible, false);
  const customer = mapStore(reloaded);
  assert.deepEqual(customer.menu.map(item => [item.category, item.soldOut]), [["음료", true], ["메인", false]]);
  const restored = await save([{...hidden, visible:true}, {...drink, soldOut:false}]);
  assert.deepEqual(mapStore(restored).menu.map(item => item.category), ["기타", "음료"]);
  assert.equal(restored.menu[1].soldOut, false);
});

test("점주는 자기 매장의 소개와 메뉴를 저장할 수 있지만 매장명은 변경할 수 없다", async () => {
  const session = await apiRequest("/api/auth/login", { method: "POST", body: JSON.stringify({email:"owner@example.com"}) });
  const [store, other] = await apiRequest("/api/stores");
  const update = (id, fields) => apiRequest("/api/stores/" + id, {
    method: "PUT", headers: authHeaders(session), body: JSON.stringify(fields)
  });
  await assert.rejects(update(other.id, {}), /본인 매장/);
  await assert.rejects(update(store.id, {name: "다른 이름"}), /1:1 문의/);
  const hours = Array.from({length:7}, (_, i) => ({
    closed: i === 0, open:"11:00", close:"13:00", breakStart:"11:30", breakEnd:"12:30"
  }));
  const fields = {
    description:"계절 한식", address:"서울 성동구", addressDetail:"2층", hours,
    menu:[{id:"a", name:"솥밥", price:12000, description:"제철 나물과\n표고를 올린 솥밥"}]
  };
  const withPrice = price => ({ ...fields, menu: [{ ...fields.menu[0], price }] });
  for (const price of [0, 90, 99, 101, 105, 110.5]) {
    await assert.rejects(update(store.id, withPrice(price)), /100원 이상, 10원 단위/);
  }
  for (const price of [100, 110, 12990]) {
    const updated = await update(store.id, withPrice(price));
    assert.equal(updated.menu[0].price, price);
  }
  await update(store.id, fields);
  const saved = mapStore(await apiRequest("/api/stores/" + store.id));
  assert.equal(saved.name, store.name);
  assert.equal(saved.address, "서울 성동구 2층");
  assert.equal(saved.menu[0].description, "제철 나물과 표고를 올린 솥밥");
  const slots = date => apiRequest(`/api/stores/${store.id}/available-times?date=${date}&partySize=2`);
  assert.deepEqual(await slots("2099-01-05"), []);
  assert.deepEqual(await slots("2099-01-06"), ["11:00","12:30"]);
  await update(store.id, {...fields, menu:[]});
  assert.deepEqual((await apiRequest("/api/stores"))[0].menu, []);
});
