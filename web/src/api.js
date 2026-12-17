import { isValidMenuPrice } from "./menuPrice.js";
import { menuStatus } from "./menuData.js";
import { reservationMode, reservationModes, snapshotMenu } from "./reservationMode.js";

const storageKey = "matgourmand-demo-v1";

const stores = [
  { id: 1, ownerId: 2, name: "성수 온도", region: "성수", address: "서울 성동구 성수동", theme: "한식", averagePrice: 32000, status: "OPEN", description: "제철 재료를 담은 한식 다이닝" },
  { id: 2, ownerId: -2, name: "연남 파스타룸", region: "연남", address: "서울 마포구 연남동", theme: "이탈리안", averagePrice: 26000, status: "OPEN", description: "생면 파스타와 와인을 즐기는 작은 공간" },
  { id: 3, ownerId: -3, name: "한남 스시하루", region: "한남", address: "서울 용산구 한남동", theme: "일식", averagePrice: 75000, status: "OPEN", description: "셰프가 준비하는 계절 스시 코스" },
  { id: 4, ownerId: -4, name: "을지로 불꽃집", region: "을지로", address: "서울 중구 을지로", theme: "한식", averagePrice: 18000, status: "OPEN", description: "숯불구이와 따뜻한 제철 반찬" },
  { id: 5, ownerId: -5, name: "성수 라페트", region: "성수", address: "서울 성동구 성수동", theme: "프렌치", averagePrice: 49000, status: "CLOSED", description: "계절별로 메뉴가 바뀌는 프렌치 비스트로" },
  { id: 6, ownerId: -6, name: "성수 여울소반", region: "성수", address: "서울 성동구 성수동", theme: "한식", averagePrice: 28000, status: "OPEN", description: "나물과 솥밥을 곁들인 계절 한상" },
  { id: 7, ownerId: -7, name: "연남 반달화덕", region: "연남", address: "서울 마포구 연남동", theme: "이탈리안", averagePrice: 31000, status: "OPEN", description: "화덕 피자와 오븐에 구운 채소를 내는 동네 식당" },
  { id: 8, ownerId: -8, name: "한남 저녁결", region: "한남", address: "서울 용산구 한남동", theme: "일식", averagePrice: 54000, status: "OPEN", description: "제철 생선구이와 다시마 육수를 곁들인 저녁 정식" },
  { id: 9, ownerId: -9, name: "을지로 모락찬방", region: "을지로", address: "서울 중구 을지로", theme: "한식", averagePrice: 22000, status: "OPEN", description: "직접 담근 장으로 끓이는 찌개와 매일 바뀌는 반찬" },
  { id: 10, ownerId: -10, name: "연남 노을비스트로", region: "연남", address: "서울 마포구 연남동", theme: "프렌치", averagePrice: 46000, status: "OPEN", description: "제철 재료로 만든 프렌치 소접시를 나누는 식당" }
].map((store) => ({ capacityPerSlot: 6, ...store }));

const demoUsers = [
  { id: 1, email: "customer@example.com", name: "체험 고객", role: "CUSTOMER", phone: "010-0000-0000" },
  { id: 2, email: "owner@example.com", name: "체험 점주", role: "OWNER" }
];
const times = ["11:30", "12:00", "12:30", "17:30", "18:00", "18:30", "19:00", "19:30"];
const weekdays = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];

function storeTimes(store, date) {
  if (!store.hours) return times;
  const hours = store.hours[(new Date(date).getUTCDay() + 6) % 7];
  if (!hours || hours.closed) return [];
  const slots = [];
  const [hour, minute] = hours.open.split(":").map(Number);
  for (let start = hour * 60 + minute; start < 1440; start += 30) {
    const time = String(Math.floor(start / 60)).padStart(2, "0") + ":" + String(start % 60).padStart(2, "0");
    if (time >= hours.close) break;
    if (!hours.breakStart || time < hours.breakStart || time >= hours.breakEnd) slots.push(time);
  }
  return slots;
}
const exampleStore = stores[0];
const exampleMenu = [
  { id: "demo-beef", category: "메인", name: "한우 솥밥", price: 28000, description: "숯불에 구운 한우와 쪽파를 올린 솥밥" },
  { id: "demo-fish", category: "메인", name: "옥돔구이", price: 32000, description: "제주 옥돔을 바삭하게 구워 제철 나물과 내는 한 상" },
  { id: "demo-abalone", category: "메인", name: "전복 솥밥", price: 26000, description: "전복 내장으로 지은 밥에 버터구이 전복을 얹은 솥밥", soldOut: true },
  { id: "demo-pancake", category: "사이드", name: "해물파전", price: 18000, description: "새우와 오징어를 듬뿍 올린 쪽파전" },
  { id: "demo-tofu", category: "사이드", name: "들기름 두부구이", price: 12000, description: "들기름에 구운 두부와 달래 간장" },
  { id: "demo-plum", category: "음료", name: "매실 에이드", price: 6500, description: "직접 담근 매실청에 탄산수를 더한 음료" },
  { id: "demo-tea", category: "음료", name: "오미자차", price: 5500, description: "찬물에 천천히 우려낸 새콤한 오미자차", visible: false },
  { id: "demo-dessert", category: "기타", name: "약과 아이스크림", price: 7500, description: "우유 아이스크림에 수제 약과와 조청을 곁들인 디저트" }
].map(item => ({ image: "", ...item, ...menuStatus(item) }));
export const maxRejectionMessages = 5;
const defaultRejectionMessages = [
  "죄송합니다. 해당 시간대에 빈 좌석이 없어 예약을 받기 어렵습니다.",
  "매장 운영 일정이 변경되어 예약을 받기 어렵습니다. 양해 부탁드립니다.",
  "요청하신 인원을 수용하기 어려워 예약을 받기 어렵습니다.",
  "해당 시간에 단체 대관이 예정되어 있어 예약을 받기 어렵습니다.",
  "주요 메뉴의 재료가 소진되어 예약을 받기 어렵습니다. 양해 부탁드립니다."
];
const ownerExamples = [
  { id: -1, days: 1, time: "12:00", partySize: 2, status: "PENDING", requestNote: "가능하면 창가 자리 부탁드려요." },
  { id: -2, days: 2, time: "19:00", partySize: 4, status: "PENDING", requestNote: "" },
  { id: -3, days: 3, time: "18:30", partySize: 2, status: "CONFIRMED", requestNote: "" },
  { id: -4, days: 4, time: "12:30", partySize: 3, status: "CONFIRMED", requestNote: "유아 의자가 있으면 부탁드려요." },
  { id: -5, days: 5, time: "17:30", partySize: 5, status: "REJECTED", requestNote: "" },
  { id: -6, days: 2, time: "18:00", partySize: 3, status: "PENDING", requestNote: "" },
  { id: -7, days: 3, time: "12:30", partySize: 2, status: "PENDING", requestNote: "조용한 자리가 있으면 부탁드려요." },
  { id: -8, days: 4, time: "19:00", partySize: 2, status: "CONFIRMED", requestNote: "" },
  { id: -9, days: 5, time: "18:30", partySize: 4, status: "REJECTED", requestNote: "" },
  { id: -10, days: 6, time: "11:30", partySize: 2, status: "REJECTED", requestNote: "" },
  { id: -11, days: 7, time: "12:00", partySize: 2, status: "PENDING", requestNote: "" },
  { id: -12, days: 8, time: "18:30", partySize: 4, status: "PENDING", requestNote: "조용한 자리가 있으면 부탁드려요." },
  { id: -13, days: 9, time: "17:30", partySize: 3, status: "PENDING", requestNote: "" },
  { id: -14, days: 10, time: "12:30", partySize: 2, status: "PENDING", requestNote: "" },
  { id: -15, days: 11, time: "19:00", partySize: 5, status: "PENDING", requestNote: "" }
];
let memoryState;

function loadState() {
  const saved = globalThis.localStorage?.getItem(storageKey);
  const state = saved ? JSON.parse(saved) : memoryState ?? { users: demoUsers.slice(), reservations: [] };
  let migrated = false;
  if (!state.exampleMenuSeeded) {
    const settings = state.storeSettings?.[exampleStore.id] ?? {};
    const menu = settings.menu ?? [];
    const additions = exampleMenu.filter(example => !menu.some(item =>
      item.id === example.id || item.name.trim() === example.name
    ));
    state.storeSettings = {
      ...state.storeSettings,
      [exampleStore.id]: { ...settings, menu: [...menu, ...additions] }
    };
    state.exampleMenuSeeded = true;
    migrated = true;
  }
  state.reservations = state.reservations.map((item) => {
    if (!item.ownerExample || (item.storeId === exampleStore.id && item.customerPhone)) return item;
    migrated = true;
    return { ...item, storeId: exampleStore.id, storeName: exampleStore.name, customerPhone: exampleCustomerPhone(item.id) };
  });
  const existingIds = new Set(state.reservations.map((item) => item.id));
  const missingExamples = ownerExamples.filter((example) => !existingIds.has(example.id));
  if (missingExamples.length === 0 && !migrated) return state;

  const createdAt = new Date();
  for (const { days, time, ...example } of missingExamples) {
    const visitDate = new Date(createdAt);
    visitDate.setDate(visitDate.getDate() + days);
    state.reservations.push({
      ...example,
      ownerExample: true,
      storeId: exampleStore.id,
      storeName: exampleStore.name,
      customerId: example.id,
      customerName: `체험 손님 ${Math.abs(example.id)}`,
      customerPhone: exampleCustomerPhone(example.id),
      reservationTime: `${visitDate.toLocaleDateString("sv-SE")}T${time}:00`,
      createdAt: createdAt.toISOString()
    });
  }
  saveState(state);
  return state;
}

function exampleCustomerPhone(exampleId) {
  return `010-0000-${String(Math.abs(exampleId)).padStart(4, "0")}`;
}

function saveState(state) {
  if (globalThis.localStorage) globalThis.localStorage.setItem(storageKey, JSON.stringify(state));
  else memoryState = state;
}

function sessionFor(user) {
  return { accessToken: `demo-user-${user.id}`, user };
}

function availableTimes(store, date, partySize, reservations) {
  if (store.status !== "OPEN" || !Number.isInteger(partySize) || partySize < 1 || partySize > store.capacityPerSlot) return [];
  return storeTimes(store, date).filter((time) => {
    const slot = `${date}T${time}:00`;
    if (!(new Date(slot) > new Date())) return false;
    const seats = reservations.filter((item) => !item.ownerExample && item.storeId === store.id && item.reservationTime === slot &&
      ["PENDING", "CONFIRMED"].includes(item.status)).reduce((total, item) => total + item.partySize, 0);
    return seats + partySize <= store.capacityPerSlot;
  });
}

export async function apiRequest(path, { method = "GET", headers, body, signal } = {}) {
  signal?.throwIfAborted();
  const url = new URL(path, "https://demo.invalid");
  const [, prefix, resource, id, action, extra] = url.pathname.split("/");
  if (prefix !== "api" || extra !== undefined) throw new Error("데모에서 지원하지 않는 요청입니다.");

  const state = loadState();
  const { users, reservations } = state;
  if (resource === "auth" && method === "POST") {
    const { email, name, role, phone } = JSON.parse(body);
    const address = email.toLowerCase();
    const existing = users.find((user) => user.email === address);
    if (id === "login") {
      if (!existing) throw new Error("등록된 데모 계정이 없습니다.");
      return sessionFor(existing);
    }
    if (id === "signup") {
      if (existing) throw new Error("이미 등록된 이메일입니다.");
      const user = { id: users.at(-1).id + 1, email: address, name, role, phone: phone?.trim() || "" };
      users.push(user);
      saveState(state);
      return sessionFor(user);
    }
  }

  const user = users.find((entry) => headers?.Authorization === `Bearer demo-user-${entry.id}`);
  const requireUser = (role) => {
    if (!user) throw new Error("데모 계정으로 로그인해 주세요.");
    if (role && user.role !== role) throw new Error("이 기능을 사용할 수 없는 계정입니다.");
  };
  const withSettings = store => ({ ...store, ...state.storeSettings?.[store.id] });
  const findStore = (storeId) => {
    const store = stores.find((entry) => String(entry.id) === String(storeId));
    if (!store) throw new Error("식당을 찾을 수 없습니다.");
    return withSettings(store);
  };
  const customerPhone = (customerId) => users.find((item) => item.id === customerId)?.phone || demoUsers.find((item) => item.id === customerId)?.phone || "";

  if (resource === "owner" && id === "rejection-messages" && !action) {
    requireUser("OWNER");
    if (method === "GET") return state.rejectionMessages?.[user.id] ?? defaultRejectionMessages.slice();
    if (method === "PUT") {
      const messages = JSON.parse(body);
      if (!Array.isArray(messages) || messages.some((message) => typeof message !== "string" || !message.trim())) {
        throw new Error("빈 안내 문구를 지우거나 작성해 주세요.");
      }
      if (messages.length > maxRejectionMessages) {
        throw new Error(`거절 안내 문구는 최대 ${maxRejectionMessages}개까지 저장할 수 있어요.`);
      }
      const cleanedMessages = messages.map((message) => message.trim());
      state.rejectionMessages = { ...state.rejectionMessages, [user.id]: cleanedMessages };
      saveState(state);
      return cleanedMessages;
    }
  }

  if (resource === "stores" && id && (!action || action === "profile" || action === "menu") && method === "PUT") {
    requireUser("OWNER");
    const store = findStore(id);
    if (store.ownerId !== user.id) throw new Error("본인 매장만 수정할 수 있습니다.");
    const { name, thumbnail, description, address, addressDetail, hours, menu, reservationMode: mode, capacityPerSlot } = JSON.parse(body);
    if (name !== undefined && name !== store.name) throw new Error("매장명은 1:1 문의로만 변경할 수 있습니다.");
    const settings = { ...state.storeSettings?.[id] };
    if (action !== "menu") {
      if (capacityPerSlot !== undefined) {
        if (!Number.isSafeInteger(capacityPerSlot) || capacityPerSlot < 1) {
          throw new Error("최대 수용 인원은 1명 이상의 정수로 입력해 주세요.");
        }
        settings.capacityPerSlot = capacityPerSlot;
      }
      if (mode !== undefined && !reservationModes.some(option => option.value === mode)) {
        throw new Error("예약 방식을 확인해 주세요.");
      }
      settings.reservationMode = mode ?? reservationMode(store).value;
      if (!address?.trim() || !Array.isArray(hours) || hours.length !== 7) {
        throw new Error("주소 및 영업시간을 확인해 주세요.");
      }
      Object.assign(settings, {
        thumbnail, description: description.trim(), address: address.trim(), addressDetail: addressDetail?.trim(), hours
      });
    }
    if (action !== "profile") {
      if (!Array.isArray(menu) || menu.some(item => !isValidMenuPrice(item.price))) {
        throw new Error("메뉴 가격은 100원 이상, 10원 단위로 입력해 주세요.");
      }
      settings.menu = menu.map(item => ({
        ...menuStatus(item),
        id: item.id, name: item.name.trim(), price: Number(item.price), image: item.image,
        description: (item.description ?? "").replace(/[\r\n]+/g, " ").trim()
      }));
    }
    state.storeSettings = { ...state.storeSettings, [id]: settings };
    try {
      saveState(state);
    } catch (error) {
      if (error.name === "QuotaExceededError") throw new Error("저장 공간이 부족합니다. 사진 크기를 줄여 다시 시도해 주세요.");
      throw error;
    }
    return withSettings(store);
  }

  if (resource === "stores" && method === "GET") {
    if (!id) return stores.map(withSettings);
    const store = findStore(id);
    if (!action) return store;
    if (action === "business-hours") return (store.hours ?? []).map((day, index) => ({
      ...day, dayOfWeek: weekdays[index], openTime: day.open, closeTime: day.close
    }));
    if (action === "available-times") {
      return availableTimes(store, url.searchParams.get("date"), Number(url.searchParams.get("partySize")), reservations);
    }
    if (action === "reservations") {
      requireUser("OWNER");
      if (store.ownerId !== user.id) throw new Error("매장의 예약을 볼 수 없습니다.");
      return reservations.filter((item) => item.storeId === store.id).map((item) => {
        const registeredPhone = customerPhone(item.customerId);
        return !item.customerPhone && registeredPhone ? { ...item, customerPhone: registeredPhone } : item;
      });
    }
  }

  if (resource === "reservations") {
    if (method === "POST" && !id) {
      requireUser("CUSTOMER");
      const { storeId, reservationTime, partySize, requestNote, menuItems, reservationMode: mode } = JSON.parse(body);
      const store = findStore(storeId);
      const selectedMenu = snapshotMenu(store, menuItems, mode);
      const [date, time] = reservationTime.split("T");
      if (!availableTimes(store, date, partySize, reservations).includes(time?.slice(0, 5))) {
        throw new Error("선택한 시간대의 잔여석이 부족합니다.");
      }
      const reservation = {
        id: reservations.reduce((maxId, item) => Math.max(maxId, item.id), 0) + 1, storeId: store.id, storeName: store.name,
        customerId: user.id, customerName: user.name, customerPhone: customerPhone(user.id), reservationTime, partySize, requestNote,
        reservationMode: reservationMode(store).value, menuItems: selectedMenu,
        createdAt: new Date().toISOString(), status: "PENDING"
      };
      reservations.push(reservation);
      saveState(state);
      return reservation;
    }
    if (method === "GET" && id === "me") {
      requireUser("CUSTOMER");
      return reservations.filter((item) => item.customerId === user.id);
    }
    const reservation = reservations.find((item) => String(item.id) === id);
    const isCustomer = reservation && user?.id === reservation.customerId;
    const isOwner = reservation && user?.id === findStore(reservation.storeId).ownerId;
    if (!isCustomer && !isOwner) throw new Error("예약을 찾을 수 없습니다.");
    if (method === "GET" && !action) return reservation;
    if (method === "PUT") {
      let status;
      if (action === "cancel" && isCustomer && ["PENDING", "CONFIRMED"].includes(reservation.status) &&
        new Date(reservation.reservationTime) > new Date()) status = "CANCELED";
      if (isOwner && reservation.status === "PENDING") {
        if (action === "confirm") status = "CONFIRMED";
        if (action === "reject") status = "REJECTED";
      }
      if (!status) throw new Error("현재 상태에서는 예약을 변경할 수 없습니다.");
      const updated = { ...reservation, status };
      if (status === "REJECTED" && body) {
        const { message } = JSON.parse(body);
        if (typeof message !== "string" || !message.trim()) throw new Error("거절 안내 문구를 작성해 주세요.");
        updated.rejectionMessage = message.trim();
      }
      state.reservations = reservations.map((item) => item.id === reservation.id ? updated : item);
      saveState(state);
      return updated;
    }
  }
  throw new Error("데모에서 지원하지 않는 요청입니다.");
}

export function authHeaders(session) {
  return { Authorization: `Bearer ${session.accessToken}` };
}
