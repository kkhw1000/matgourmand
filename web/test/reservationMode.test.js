import test from "node:test";
import assert from "node:assert/strict";
import { apiRequest, authHeaders } from "../src/api.js";
import { mapStore } from "../src/storeData.js";

test("예약 방식과 판매 상태를 확인하고 예약 당시의 메뉴명, 단가, 수량을 보존한다", async () => {
  const login = async email => authHeaders(await apiRequest("/api/auth/login", {method:"POST", body:JSON.stringify({email})}));
  const owner = await login("owner@example.com");
  const customer = await login("customer@example.com");
  const store = await apiRequest("/api/stores/1");
  assert.equal(mapStore(store).reservationMode, "SEAT_ONLY");
  const put = (section, data) => apiRequest("/api/stores/1/" + section, {
    method:"PUT", headers:owner, body:JSON.stringify(data)
  });
  const hours = Array(7).fill({closed:false, open:"11:00", close:"20:00"});
  const mode = reservationMode => put("profile", {...store, hours, reservationMode});
  const item = {id:"rice", name:"솥밥", price:18000};
  const selected = {...item, quantity:2};
  const reserve = (menuItems, reservationMode) => apiRequest("/api/reservations", {
    method:"POST", headers:customer, body:JSON.stringify({
      storeId:1, reservationTime:"2099-01-06T12:00:00", partySize:1, menuItems, reservationMode
    })
  });
  await put("tables", {tableTypes:[{seats:2, quantity:3, minGuests:1}]});
  await put("menu", {menu:[item]});
  await assert.rejects(reserve([selected]), /좌석만/);
  await assert.rejects(mode("invalid"), /예약 방식/);
  await mode("MENU_OPTIONAL");
  assert.deepEqual((await reserve([])).menuItems, []);
  assert.deepEqual((await reserve([selected])).menuItems, [selected]);
  await mode("MENU_REQUIRED");
  await assert.rejects(reserve([]), /1개 이상/);
  await assert.rejects(reserve([selected],"MENU_OPTIONAL"), /예약 방식/);
  await assert.rejects(reserve([selected,selected]), /수량/);
  await assert.rejects(reserve([{...selected,quantity:0}]), /수량/);
  await assert.rejects(reserve([{...selected,price:100}]), /가격/);
  const booking = await reserve([selected]);
  for (const changes of [{soldOut:true}, {visible:false}]) {
    await put("menu", {menu:[{...item,...changes}]});
    await assert.rejects(reserve([selected]), /주문할 수 없/);
  }
  await put("menu", {menu:[{...item,name:"특선 솥밥",price:23000}]});
  await assert.rejects(reserve([selected]), /가격/);
  await put("menu", {menu:[]});
  await assert.rejects(reserve([selected]), /주문할 수 없/);
  const detail = await apiRequest("/api/reservations/" + booking.id, {headers:customer});
  assert.deepEqual(detail.menuItems, [selected]);
  const list = await apiRequest("/api/stores/1/reservations", {headers:owner});
  assert.deepEqual(list.find(row => row.id === booking.id).menuItems, [selected]);
});
