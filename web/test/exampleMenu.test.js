import test from "node:test";
import assert from "node:assert/strict";
import { apiRequest } from "../src/api.js";
import { menuCategories, publicMenu } from "../src/menuData.js";

test("성수 온도에만 네 분류의 예시 메뉴 8개를 제공한다", async () => {
  const [store,...others] = await apiRequest("/api/stores");
  assert.equal(store.menu.length,8);
  assert.ok(others.every(item => !item.menu?.length));
  assert.deepEqual(new Set(store.menu.map(item => item.category)),new Set(menuCategories));
  assert.ok(store.menu.every(item => item.description && item.price >= 100 && item.price % 10 === 0));
  assert.ok(publicMenu(store.menu).some(item => item.soldOut));
  assert.equal(publicMenu(store.menu).length,7);
});

test("기존 설정과 같은 ID 또는 이름은 유지하고 저장 후 삭제한 메뉴는 복원하지 않는다", async t => {
  const existing = [
    {id:"demo-beef",name:"직접 수정한 메뉴",price:2000},
    {id:"personal",name:"옥돔구이",price:3000}
  ];
  let saved = JSON.stringify({
    users:[{id:2,role:"OWNER"}],reservations:[],
    storeSettings:{1:{description:"기존 소개",menu:existing}}
  });
  const original = Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
    getItem:() => saved, setItem:(_,value) => {saved = value;}
  }});
  t.after(() => {
    if (original) Object.defineProperty(globalThis,"localStorage",original);
    else delete globalThis.localStorage;
  });
  const path = "/api/stores/1";
  const store = await apiRequest(path);
  assert.equal(store.description,"기존 소개");
  assert.equal(store.menu.length,8);
  assert.deepEqual(store.menu.slice(0,2),existing);
  await apiRequest(path,{method:"PUT",headers:{Authorization:"Bearer demo-user-2"},
    body:JSON.stringify({...store,hours:Array(7).fill({closed:true}),menu:[]})});
  assert.deepEqual((await apiRequest(path)).menu,[]);
});
