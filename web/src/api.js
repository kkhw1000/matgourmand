const storageKey = "matgourmand-demo-v1";

const stores = [
  { id: 1, ownerId: 2, name: "성수 온도", region: "성수", address: "서울 성동구 성수동", theme: "한식", averagePrice: 32000, status: "OPEN", description: "제철 재료를 담은 한식 다이닝" },
  { id: 2, ownerId: 2, name: "연남 파스타룸", region: "연남", address: "서울 마포구 연남동", theme: "이탈리안", averagePrice: 26000, status: "OPEN", description: "생면 파스타와 와인을 즐기는 작은 공간" },
  { id: 3, ownerId: 2, name: "한남 스시하루", region: "한남", address: "서울 용산구 한남동", theme: "일식", averagePrice: 75000, status: "OPEN", description: "셰프가 준비하는 계절 스시 코스" },
  { id: 4, ownerId: 2, name: "을지로 불꽃집", region: "을지로", address: "서울 중구 을지로", theme: "한식", averagePrice: 18000, status: "OPEN", description: "숯불구이와 따뜻한 제철 반찬" },
  { id: 5, ownerId: 2, name: "성수 라페트", region: "성수", address: "서울 성동구 성수동", theme: "프렌치", averagePrice: 49000, status: "CLOSED", description: "계절별로 메뉴가 바뀌는 프렌치 비스트로" }
];

const demoUsers = [
  { id: 1, email: "customer@example.com", name: "체험 고객", role: "CUSTOMER" },
  { id: 2, email: "owner@example.com", name: "체험 점주", role: "OWNER" }
];
const times = ["11:30", "12:00", "12:30", "17:30", "18:00", "18:30", "19:00", "19:30"];
let memoryState;

function loadState() {
  const saved = globalThis.localStorage?.getItem(storageKey);
  if (saved) return JSON.parse(saved);
  if (!globalThis.localStorage && memoryState) return memoryState;
  return { users: demoUsers.slice(), reservations: [] };
}

function saveState(state) {
  if (globalThis.localStorage) globalThis.localStorage.setItem(storageKey, JSON.stringify(state));
  else memoryState = state;
}

function sessionFor(user) {
  return { accessToken: `demo-user-${user.id}`, user };
}

function availableTimes(store, date, partySize, reservations) {
  if (store.status !== "OPEN" || !Number.isInteger(partySize) || partySize < 1 || partySize > 6) return [];
  return times.filter((time) => {
    const slot = `${date}T${time}:00`;
    if (!(new Date(slot) > new Date())) return false;
    const seats = reservations.filter((item) => item.storeId === store.id && item.reservationTime === slot &&
      ["PENDING", "CONFIRMED"].includes(item.status)).reduce((total, item) => total + item.partySize, 0);
    return seats + partySize <= 6;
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
    const { email, name, role } = JSON.parse(body);
    const address = email.toLowerCase();
    const existing = users.find((user) => user.email === address);
    if (id === "login") {
      if (!existing) throw new Error("등록된 데모 계정이 없습니다.");
      return sessionFor(existing);
    }
    if (id === "signup") {
      if (existing) throw new Error("이미 등록된 이메일입니다.");
      const user = { id: users.at(-1).id + 1, email: address, name, role };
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
  const findStore = (storeId) => {
    const store = stores.find((entry) => String(entry.id) === String(storeId));
    if (!store) throw new Error("식당을 찾을 수 없습니다.");
    return store;
  };

  if (resource === "stores" && method === "GET") {
    if (!id) return stores;
    const store = findStore(id);
    if (!action) return store;
    if (action === "business-hours") return [];
    if (action === "available-times") {
      return availableTimes(store, url.searchParams.get("date"), Number(url.searchParams.get("partySize")), reservations);
    }
    if (action === "reservations") {
      requireUser("OWNER");
      if (store.ownerId !== user.id) throw new Error("매장의 예약을 볼 수 없습니다.");
      return reservations.filter((item) => item.storeId === store.id);
    }
  }

  if (resource === "reservations") {
    if (method === "POST" && !id) {
      requireUser("CUSTOMER");
      const { storeId, reservationTime, partySize, requestNote } = JSON.parse(body);
      const store = findStore(storeId);
      const [date, time] = reservationTime.split("T");
      if (!availableTimes(store, date, partySize, reservations).includes(time?.slice(0, 5))) {
        throw new Error("선택한 시간대의 잔여석이 부족합니다.");
      }
      const reservation = {
        id: (reservations.at(-1)?.id ?? 0) + 1, storeId: store.id, storeName: store.name,
        customerId: user.id, customerName: user.name, reservationTime, partySize, requestNote,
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
