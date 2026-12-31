import { validatePolicy, paymentFor, checkPayment, refundFor } from "./refundPolicy.js";
import { defaultMinimum, tableCapacity, validMinimum } from "./tableCapacity.js";
import { customTableNames } from "./tableNames.js";
import { availableTables, canFitWaiting, changeBooking, defaultDuration, formatSeoulDate } from "./ownerBookingRules.js";
import { isValidMenuPrice } from "./menuPrice.js";
import { menuStatus } from "./menuData.js";
import { reservationMode, reservationModes, snapshotMenu } from "./reservationMode.js";
import { blockOverlapsReservation, blocksOverlap, validateReservationBlock } from "./reservationBlocks.js";
import { canEditReservation, reservationEditRevision, reservationEditTime } from "./reservationEdit.js";
import { createApprovedStore, publicationRequirements, reviewApplication, submitApplication, submitDocuments } from "./storeOnboarding.js";
import { bookingNotification } from "./ownerNotifications.js";
import { createCustomerNotice } from "./customerNotice.js";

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
].map((store) => ({ capacityPerSlot: 6, durationMinutes: defaultDuration, ...store }));

const demoUsers = [
  { id: 1, email: "customer@example.com", name: "체험 고객", role: "CUSTOMER", phone: "010-0000-0000" },
  { id: 2, email: "owner@example.com", name: "체험 점주", role: "OWNER" }
];
const demoAdmin = { id: -100000, email: "admin@example.com", name: "체험 관리자", role: "ADMIN" };
const times = ["11:30", "12:00", "12:30", "17:30", "18:00", "18:30", "19:00", "19:30"];
const weekdays = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
const seoulClock = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

const exampleRequestNotes = new Map([
  ["김지우", { previous: "가능하면 창가 자리 부탁드려요.", current: "두 명이 오랜만에 만나는 날이라 가능하면 창가 쪽 자리로 부탁드려요." }],
  ["박서준", { previous: "", current: "어머니 생신이라 가족들과 함께 방문합니다. 작은 케이크를 가져가려고 하는데 식사 후에 잠깐 촛불을 켤 수 있을까요? 가능하시다면 식사가 거의 끝났을 때 말씀 없이 케이크를 가져다주시면 정말 감사하겠습니다." }],
  ["윤서아(테스트)", { previous: "기념일 방문입니다.", current: "결혼기념일이라 남편, 아이와 함께 방문합니다. 작은 케이크를 가져갈 예정인데 식사하는 동안 냉장 보관이 가능할까요? 식사가 끝날 때쯤 제가 직원분께 따로 말씀드리면 케이크를 가져다주시면 감사하겠습니다. 남편에게는 미리 이야기하지 말아 주세요." }],
  ["정현우(테스트)", { previous: "", current: "일행 한 명이 새우 알레르기가 있습니다. 주문할 때 새우가 들어간 메뉴인지 확인 부탁드립니다." }],
  ["오유나(테스트)", { previous: "가능하면 창가 자리를 부탁드립니다.", current: "가능하면 창가 쪽 자리 부탁드려요. 자리 여유가 없으면 다른 자리도 괜찮습니다." }],
  ["강서준(테스트)", { previous: "유아 동반 예정입니다.", current: "아이가 아직 어려서 유아 의자 한 개와 앞접시, 포크를 미리 준비해 주실 수 있을까요? 접이식 유모차도 가져갈 예정이라 통로를 막지 않는 자리가 있으면 좋겠습니다. 아이가 매운 음식을 못 먹어서 양념이나 소스는 가능하면 따로 제공 부탁드리고, 저희끼리 따뜻한 물을 조금 받을 수 있으면 감사하겠습니다. 식당 사정에 따라 어려운 부분은 미리 알려주셔도 괜찮습니다. 잘 부탁드립니다!" }],
  ["임지아(테스트)", { previous: "조용한 자리를 부탁드립니다.", current: "부모님과 함께 식사할 예정인데 대화하기 편한 조용한 자리가 있으면 부탁드립니다." }],
  ["송하준(테스트)", { previous: "", current: "일행 두 명이 먼저 도착할 예정입니다. 예약자 이름 말씀드리면 먼저 착석할 수 있을까요?" }],
  ["배지훈(상태 예시)", { previous: "", current: "처음 방문하는 곳이라 주차 가능한 곳이 있는지도 안내해 주시면 감사하겠습니다." }],
  ["최윤서(상태 예시)", { previous: "", current: "한 명이 채식 위주로 먹습니다. 육수가 들어가지 않는 메뉴가 있으면 추천 부탁드려요." }],
  ["방문 임박 추가 예시(테스트)", { previous: "", current: "예약 시간보다 조금 일찍 도착할 것 같아요. 먼저 도착하면 매장 앞에서 기다리겠습니다." }]
]);

function exampleRequestNote(customerName) {
  return exampleRequestNotes.get(customerName)?.current ?? "";
}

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
function configuredStore(state, base) {
  const store = { autoAssignSeats: true, ...base, ...state.storeSettings?.[base.id] };
  if (!store.tableTypes?.length) {
    const capacity = store.capacityPerSlot;
    store.tableTypes = capacity === 6
      ? [{ seats: 2, quantity: 1, minGuests: 1 }, { seats: 4, quantity: 1, minGuests: 2 }]
      : [{ seats: capacity, quantity: 1, minGuests: 1 }];
  }
  return store;
}

function migrateBookings(state) {
  state.reservations = state.reservations.filter(row => !row.ownerExample);
  const active = [];
  for (const row of state.reservations) {
    if (row.status === "REJECTED" || (row.status === "PENDING" && Date.parse(row.reservationTime) <= Date.now())) row.status = "CANCELED";
    if (row.status === "SEATED" || (row.status === "CONFIRMED" && row.tableSeats)) active.push(row);
  }
  // Prioritize previously confirmed visits over pending requests.
  for (const status of ["CONFIRMED", "PENDING"]) {
    for (const row of state.reservations) {
      if (row.status !== status || row.tableSeats) continue;
      const base = [...stores, ...(state.approvedStores ?? [])].find(store => String(store.id) === String(row.storeId));
      const store = base && configuredStore(state, base);
      const canBook = status === "CONFIRMED" || (store && availableTimes(store, row.reservationTime.slice(0, 10), row.partySize, active).includes(row.reservationTime.slice(11, 16)));
      const table = store && canBook && availableTables(store, active, row)[0];
      if (table) Object.assign(row, table, { status: "CONFIRMED" });
      else if (status === "PENDING") row.status = "CANCELED";
      if (row.status === "CONFIRMED") active.push(row);
    }
  }
  state.autoBookingSeeded = true;
}

function seedVisits(state) {
  const store = configuredStore(state, exampleStore);
  const first = store.tableTypes.find(row => row.quantity > 0);
  const now = new Date();
  const guests = Math.max(first.minGuests ?? defaultMinimum(first.seats), Math.min(first.seats, 2));
  const recent = new Date(now);
  recent.setTime(Math.max(new Date(now).setHours(0, 0, 0, 0), now.getTime() - 15 * 60000));
  const examples = [
    [0, recent.toTimeString().slice(0, 5), "CONFIRMED", "김지우"],
    [0, now.getHours() < 18 ? "18:30" : "23:59", "CONFIRMED", "박서준"],
    [1, "12:30", "CONFIRMED", "최유진"],
    [-1, "12:00", "COMPLETED", "한지민"],
    [-1, "18:00", "NO_SHOW", "이민수"],
    [-1, "19:00", "CANCELED", "정하늘"]
  ];
  examples.forEach(([days, time, status, customerName], index) => {
    const visit = new Date(now);
    visit.setDate(visit.getDate() + days);
    const id = -(index + 1);
    const item = {
      id, durationMinutes: store.durationMinutes, ownerExample: true, storeId: store.id, storeName: store.name, customerId: id,
      customerName, customerPhone: exampleCustomerPhone(id), partySize: guests, status,
      reservationTime: visit.toLocaleDateString("sv-SE") + "T" + time + ":00",
      requestNote: exampleRequestNote(customerName), createdAt: now.toISOString()
    };
    const table = availableTables(store, state.reservations, item)[0];
    if (table) state.reservations.push({ ...item, ...table });
  });
}

function replaceReservationExamples(state) {
  const store = configuredStore(state, exampleStore);
  const examples = [
    { customerName: "한도윤", partySize: 2, status: "SEATED", days: 0, time: "12:00" },
    { customerName: "윤서아", partySize: 3, status: "CONFIRMED", days: 0, time: "18:00" },
    { customerName: "정현우", partySize: 2, status: "CONFIRMED", days: 1, time: "12:00" },
    { customerName: "오유나", partySize: 2, status: "CONFIRMED", waiting: true, days: 1, time: "17:30" },
    { customerName: "강서준", partySize: 4, status: "CONFIRMED", waiting: true, days: 2, time: "18:30" },
    { customerName: "임지아", partySize: 3, status: "CONFIRMED", waiting: true, days: 2, time: "12:30" },
    { customerName: "송하준", partySize: 4, status: "COMPLETED", days: -1, time: "12:30" },
    { customerName: "문채원", partySize: 2, status: "COMPLETED", days: -1, time: "18:00" },
    { customerName: "이라온", partySize: 2, status: "NO_SHOW", days: -2, time: "18:30" },
    { customerName: "신민재", partySize: 4, status: "CANCELED", days: -2, time: "11:30" }
  ];
  const now = new Date();
  const reservations = state.reservations.filter(row => row.ownerExample !== true);
  let nextId = Math.min(0, ...reservations.map(row => row.id)) - 1;
  const atDate = days => {
    const visit = new Date(now);
    visit.setDate(visit.getDate() + days);
    return visit.toLocaleDateString("sv-SE");
  };
  const minimums = store.tableTypes.filter(row => row.quantity > 0).map(row => row.minGuests ?? defaultMinimum(row.seats));

  for (const { customerName, partySize: preferredSize, status, waiting, days, time } of examples) {
    const partySizes = [...new Set([preferredSize, ...minimums])];
    const base = { id: nextId, ownerExample: true, storeId: store.id, storeName: store.name, customerId: nextId,
      customerName: `${customerName}(테스트)`, customerPhone: exampleCustomerPhone(nextId), durationMinutes: store.durationMinutes,
      requestNote: exampleRequestNote(`${customerName}(테스트)`), createdAt: now.toISOString(), menuItems: [] };
    nextId--;

    let entry;
    function fit(reservationTime, bookingStatus, partySize, against = reservations) {
      const item = { ...base, reservationTime, status: bookingStatus, partySize };
      const table = availableTables(store, against, item)[0];
      if (table) entry = waiting && bookingStatus === "CONFIRMED" ? item : { ...item, ...table };
    }

    if (status === "SEATED") {
      const start = new Date(Math.max(new Date(now).setHours(0, 0, 0, 0), now.getTime() - Math.min(20, store.durationMinutes - 1) * 60000));
      const reservationTime = `${start.toLocaleDateString("sv-SE")}T${start.toTimeString().slice(0, 8)}`;
      for (const partySize of partySizes) {
        fit(reservationTime, status, partySize);
        if (entry) break;
      }
    }
    if (!entry && (status === "CONFIRMED" || status === "SEATED")) {
      // Respect the configured opening hours and existing reservations for future example visits.
      for (let offset = days; !entry && offset <= 30; offset++) {
        const date = atDate(offset);
        for (const partySize of partySizes) {
          const choices = availableTimes(store, date, partySize, reservations);
          if (!choices.length) continue;
          fit(`${date}T${choices.includes(time) ? time : choices[0]}:00`, "CONFIRMED", partySize);
          if (entry) break;
        }
      }
      // A fully closed or booked store still can have an unresolved past example reservation.
      for (let offset = -3; !entry && offset >= -30; offset--) {
        for (const partySize of partySizes) {
          fit(`${atDate(offset)}T${time}:00`, "CONFIRMED", partySize);
          if (entry) break;
        }
      }
    }
    if (!entry) {
      const reservationTime = `${atDate(Math.min(days, -1))}T${time}:00`;
      const historicalStatus = ["SEATED", "CONFIRMED"].includes(status) ? "CANCELED" : status;
      for (const partySize of partySizes) {
        fit(reservationTime, historicalStatus, partySize, []);
        if (entry) break;
      }
      entry ??= { ...base, reservationTime, status: historicalStatus, partySize: minimums[0] ?? preferredSize };
      if (historicalStatus === "COMPLETED") {
        entry.completedAt = new Date(Date.parse(reservationTime) + entry.durationMinutes * 60000).toISOString();
      }
    }
    reservations.push(entry);
  }
  state.reservations = reservations;
  state.reservationExamplesV2Seeded = true;
}

function seedReservationStatusExamples(state) {
  const examples = [
    { status: "SEATED", customerName: "배지훈", partySize: 3, minutesAgo: 10 },
    { status: "COMPLETED", customerName: "최윤서", partySize: 2, minutesAgo: 180 },
    { status: "CANCELED", customerName: "유하린", partySize: 2, minutesAgo: 30 },
    { status: "NO_SHOW", customerName: "조민준", partySize: 4, minutesAgo: 60 }
  ];
  const seeded = new Set(state.reservationStatusExamplesSeeded ?? []);
  if (examples.every(example => seeded.has(example.status))) return false;
  const store = configuredStore(state, exampleStore);
  const now = new Date();
  const today = formatSeoulDate(now);
  const minimums = store.tableTypes.filter(row => row.quantity > 0).map(row => row.minGuests ?? defaultMinimum(row.seats));
  let nextId = Math.min(0, ...state.reservations.map(row => row.id)) - 1;
  let changed = false;
  for (const { status, customerName, partySize: preferredSize, minutesAgo } of examples) {
    if (seeded.has(status)) continue;
    const seated = status === "SEATED";
    const start = new Date(now.getTime() - (seated ? Math.min(minutesAgo, store.durationMinutes - 1) : minutesAgo) * 60000);
    const time = formatSeoulDate(start) === today ? seoulClock.format(start) : "00:00:00";
    const item = { id: nextId, ownerExample: true, storeId: store.id, storeName: store.name, customerId: nextId,
      customerName: `${customerName}(상태 예시)`, customerPhone: exampleCustomerPhone(nextId), status,
      reservationTime: `${today}T${time}`, durationMinutes: store.durationMinutes,
      partySize: preferredSize, requestNote: exampleRequestNote(`${customerName}(상태 예시)`), createdAt: now.toISOString(), menuItems: [] };
    let entry;
    for (const partySize of new Set([preferredSize, ...minimums])) {
      const candidate = { ...item, partySize };
      const table = availableTables(store, seated ? state.reservations : [], candidate)[0];
      if (table) {
        entry = { ...candidate, ...table };
        break;
      }
    }
    // If every physical table is occupied, leave the seating example unseeded until one is available.
    if (seated && !entry) continue;
    entry ??= item;
    if (status === "COMPLETED") entry.completedAt = now.toISOString();
    state.reservations.push(entry);
    seeded.add(status);
    nextId--;
    changed = true;
  }
  if (changed) state.reservationStatusExamplesSeeded = [...seeded];
  return changed;
}

function seedImminentReservationExample(state, seedFlag, customerName) {
  if (state[seedFlag]) return false;
  const store = configuredStore(state, exampleStore);
  const now = Date.now();
  const today = formatSeoulDate(now);
  const latest = Math.min(now + 29 * 60000, Date.parse(`${today}T23:59:59+09:00`));
  const preferredSlots = storeTimes(store, today).map(time => Date.parse(`${today}T${time}:00+09:00`))
    .filter(time => time <= latest && time >= now + 25 * 60000).reverse();
  // Test-only times keep the countdown visible even if no regular time slot falls in the next 29 minutes.
  const sampleSlots = Array.from({ length: 29 }, (_, index) => latest - index * 60000).filter(time => time > now);
  const minimums = store.tableTypes.filter(row => row.quantity > 0).map(row => row.minGuests ?? defaultMinimum(row.seats));
  const id = Math.min(0, ...state.reservations.map(row => row.id)) - 1;
  for (const slot of new Set([...preferredSlots, ...sampleSlots])) {
    const reservationTime = `${today}T${seoulClock.format(slot)}+09:00`;
    if (Date.parse(reservationTime) <= now) continue;
    for (const partySize of new Set([2, ...minimums])) {
      const item = { id, ownerExample: true, storeId: store.id, storeName: store.name, customerId: id,
        customerName, customerPhone: exampleCustomerPhone(id), status: "CONFIRMED", partySize,
        reservationTime, durationMinutes: store.durationMinutes, requestNote: exampleRequestNote(customerName), createdAt: new Date(now).toISOString(), menuItems: [] };
      const table = availableTables(store, state.reservations, item)[0];
      if (!table) continue;
      state.reservations.push(store.autoAssignSeats ? { ...item, ...table } : item);
      state[seedFlag] = true;
      return true;
    }
  }
  return false;
}

function seedNewReservationExample(state) {
  if (state.newReservationExampleSeeded) return false;
  const store = configuredStore(state, exampleStore);
  const now = Date.now();
  const minimums = store.tableTypes.filter(row => row.quantity > 0).map(row => row.minGuests ?? defaultMinimum(row.seats));
  const partySizes = new Set([2, ...minimums]);
  const id = Math.min(0, ...state.reservations.map(row => row.id)) - 1;
  for (let days = 0; days <= 30; days++) {
    const date = formatSeoulDate(now + days * 86400000);
    for (const partySize of partySizes) {
      const [time] = availableTimes(store, date, partySize, state.reservations);
      if (!time) continue;
      const item = { id, ownerExample: true, newReservationExample: true, storeId: store.id, storeName: store.name, customerId: id,
        customerName: "신규 접수 예시(테스트)", customerPhone: exampleCustomerPhone(id), status: "CONFIRMED", partySize,
        reservationTime: `${date}T${time}:00`, durationMinutes: store.durationMinutes, requestNote: "가능하면 조용한 자리를 부탁드려요.",
        createdAt: new Date(now).toISOString(), menuItems: [] };
      const table = availableTables(store, state.reservations, item)[0];
      if (!table) continue;
      state.reservations.push(store.autoAssignSeats ? { ...item, ...table } : item);
      state.newReservationExampleSeeded = true;
      return true;
    }
  }
  return false;
}

let memoryState;

function migrateExampleRequestNotes(state) {
  for (const row of state.reservations) {
    if (row.ownerExample !== true || row.id >= 0 || row.customerId !== row.id || row.storeId !== exampleStore.id) continue;
    const note = exampleRequestNotes.get(row.customerName);
    if (note && row.requestNote === note.previous) row.requestNote = note.current;
  }
  state.reservationRequestNotesSeeded = true;
}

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
  for (const item of state.reservations) {
    if (item.durationMinutes == null) {
      item.durationMinutes = state.storeSettings?.[item.storeId]?.durationMinutes ?? defaultDuration;
      migrated = true;
    }
  }
  if (!state.autoBookingSeeded) {
    migrateBookings(state);
    if (!globalThis.localStorage) seedVisits(state);
    migrated = true;
  }
  if (globalThis.localStorage && !state.reservationExamplesV2Seeded) {
    replaceReservationExamples(state);
    migrated = true;
  }
  if (globalThis.localStorage && seedReservationStatusExamples(state)) migrated = true;
  if (globalThis.localStorage) {
    if (seedImminentReservationExample(state, "imminentReservationExampleSeeded", "방문 임박 예시(테스트)")) migrated = true;
    if (seedImminentReservationExample(state, "additionalImminentReservationExampleSeeded", "방문 임박 추가 예시(테스트)")) migrated = true;
    if (seedNewReservationExample(state)) migrated = true;
    if (!state.reservationRequestNotesSeeded) {
      migrateExampleRequestNotes(state);
      migrated = true;
    }
  }
  if (migrated) saveState(state);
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
    if ((store.reservationBlocks ?? []).some(block => blockOverlapsReservation(block, { reservationTime: slot }, store.durationMinutes))) return false;
    return availableTables(store, reservations, { reservationTime: slot, partySize }).length > 0;
  });
}

function reservationEditOptions(store, reservations, reservation, requested) {
  if (!canEditReservation(reservation)) throw new Error("방문 예정인 예약만 변경할 수 있습니다.");
  if (requested?.expectedRevision !== reservationEditRevision(reservation)) throw new Error("예약 정보가 변경되었습니다. 상세 화면을 다시 열어 주세요.");
  const { reservationTime, partySize } = requested;
  if (typeof reservationTime !== "string" || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:00$/.test(reservationTime)) throw new Error("방문 날짜와 시간을 확인해 주세요.");
  const date = reservationTime.slice(0, 10);
  if (!Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date || !(reservationEditTime(reservationTime) > Date.now())) throw new Error("현재 이후의 방문 날짜와 시간을 선택해 주세요.");
  if (!Number.isSafeInteger(partySize) || partySize < 1 || partySize > store.capacityPerSlot) throw new Error("방문 인원을 확인해 주세요.");
  if (store.status !== "OPEN" || !storeTimes(store, date).includes(reservationTime.slice(11, 16))) throw new Error("영업시간 내 예약 가능한 시간대를 선택해 주세요.");
  const candidate = { ...reservation, reservationTime, partySize };
  if ((store.reservationBlocks ?? []).some(block => blockOverlapsReservation(block, candidate, store.durationMinutes))) throw new Error("예약 접수가 차단된 시간대입니다. 다른 시간을 선택해 주세요.");
  const tables = availableTables(store, reservations, candidate);
  return { candidate, tables, canKeepUnassigned: !reservation.tableSeats && !store.autoAssignSeats && tables.length > 0 };
}

export async function apiRequest(path, { method = "GET", headers, body, signal } = {}) {
  signal?.throwIfAborted();
  const url = new URL(path, "https://demo.invalid");
  const [, prefix, resource, id, action, extra] = url.pathname.split("/");
  if (prefix !== "api" || extra !== undefined) throw new Error("데모에서 지원하지 않는 요청입니다.");

  const state = loadState();
  const { users, reservations } = state;
  const allStores = [...stores, ...(state.approvedStores ?? [])];
  if (resource === "auth" && method === "POST") {
    const { email, name, role, phone } = JSON.parse(body);
    const address = email.toLowerCase();
    const existing = address === demoAdmin.email ? demoAdmin : users.find((user) => user.email === address);
    if (id === "login") {
      if (!existing) throw new Error("등록된 데모 계정이 없습니다.");
      return sessionFor(existing);
    }
    if (id === "signup") {
      if (existing) throw new Error("이미 등록된 이메일입니다.");
      if (!["CUSTOMER", "OWNER"].includes(role)) throw new Error("가입 유형을 확인해 주세요.");
      const user = { id: Math.max(0, ...users.map(user => user.id)) + 1, email: address, name, role, phone: phone?.trim() || "" };
      users.push(user);
      saveState(state);
      return sessionFor(user);
    }
  }

  const user = [...users, demoAdmin].find((entry) => headers?.Authorization === `Bearer demo-user-${entry.id}`);
  const requireUser = (role) => {
    if (!user) throw new Error("데모 계정으로 로그인해 주세요.");
    if (role && user.role !== role) throw new Error("이 기능을 사용할 수 없는 계정입니다.");
  };
  const withSettings = store => configuredStore(state, store);
  const publicStore = store => {
    const { reservationBlocks, ...publicInfo } = store;
    return publicInfo;
  };
  const findStore = (storeId) => {
    const store = allStores.find((entry) => String(entry.id) === String(storeId));
    if (!store) throw new Error("식당을 찾을 수 없습니다.");
    return withSettings(store);
  };
  const customerPhone = (customerId) => users.find((item) => item.id === customerId)?.phone || demoUsers.find((item) => item.id === customerId)?.phone || "";
  const reservationNotices = reservationId => (state.customerNotices ?? []).filter(item => item.reservationId === reservationId);

  if (resource === "customer-notifications") {
    requireUser("CUSTOMER");
    const notices = state.customerNotices ?? [];
    const own = item => item.customerId === user.id && item.delivery === "DELIVERED";
    if (method === "GET" && !id) return notices.filter(own).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    if (method === "PUT" && (id === "read-all" || action === "read")) {
      if (id !== "read-all" && !notices.some(item => own(item) && item.id === id)) throw new Error("안내를 찾을 수 없습니다.");
      state.customerNotices = notices.map(item => own(item) && (id === "read-all" || item.id === id) ? { ...item, read: true } : item);
      saveState(state);
      return state.customerNotices.filter(own).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    }
  }

  if (resource === "store-applications") {
    const applications = state.storeApplications ?? [];
    const saveApplication = (application) => {
      state.storeApplications = [...applications.filter(row => row.id !== application.id), application];
      saveState(state);
      return application;
    };
    if (id === "me") {
      requireUser("OWNER");
      const application = applications.find(row => row.ownerId === user.id);
      if (method === "GET" && !action) return application ?? null;
      if (method === "POST" && !action) {
        if (allStores.some(store => store.ownerId === user.id)) throw new Error("이미 등록된 매장이 있습니다.");
        return saveApplication(submitApplication(user, application, JSON.parse(body)));
      }
      if (method === "PUT" && action === "documents" && application) return saveApplication(submitDocuments(application, JSON.parse(body)));
      throw new Error("신청서를 찾을 수 없습니다.");
    }
    requireUser("ADMIN");
    if (!id && method === "GET") return applications;
    const application = applications.find(row => row.id === id);
    if (!application) throw new Error("신청서를 찾을 수 없습니다.");
    if (!action && method === "GET") return application;
    if (action && method === "PUT") {
      const updated = reviewApplication(application, action, body ? JSON.parse(body) : {});
      if (updated.status === "APPROVED") {
        if (allStores.some(store => store.ownerId === application.ownerId)) throw new Error("이미 등록된 매장이 있습니다.");
        const store = createApprovedStore(updated, allStores);
        state.approvedStores = [...(state.approvedStores ?? []), store];
        updated.storeId = store.id;
      }
      return saveApplication(updated);
    }
  }

  if (resource === "stores" && id && ["status", "publish"].includes(action) && method === "PUT") {
    const store = findStore(id);
    const settings = { ...state.storeSettings?.[id] };
    if (action === "status") {
      requireUser("ADMIN");
      const { status } = JSON.parse(body);
      if (!["OPEN", "CLOSED", "HIDDEN"].includes(status)) throw new Error("매장 상태를 확인해 주세요.");
      Object.assign(settings, { status, publicationPending: false });
    } else {
      requireUser("OWNER");
      if (store.ownerId !== user.id || !store.publicationPending || store.status !== "HIDDEN") throw new Error("공개할 수 없는 매장입니다.");
      if (publicationRequirements(store).some(requirement => !requirement.ready)) throw new Error("매장 소개, 운영시간, 테이블과 예약 방식에 맞는 메뉴를 확인해 주세요.");
      Object.assign(settings, { status: "OPEN", publicationPending: false });
    }
    state.storeSettings = { ...state.storeSettings, [id]: settings };
    saveState(state);
    return publicStore(findStore(id));
  }

  if (resource === "stores" && action === "reservation-blocks") {
    requireUser("OWNER");
    const store = findStore(id);
    if (store.ownerId !== user.id) throw new Error("본인 매장만 수정할 수 있습니다.");
    const blocks = store.reservationBlocks ?? [];
    if (method === "GET") return { blocks, reservations: reservations.filter(item => item.storeId === store.id) };
    let updated;
    if (method === "POST") {
      const block = validateReservationBlock(JSON.parse(body));
      if (blocks.some(item => blocksOverlap(item, block))) throw new Error("이미 차단된 시간과 겹칩니다.");
      updated = [...blocks, { ...block, id: globalThis.crypto.randomUUID() }];
    } else if (method === "DELETE") {
      const blockId = url.searchParams.get("blockId");
      if (!blocks.some(item => item.id === blockId)) throw new Error("예약 차단 정보를 찾을 수 없습니다.");
      updated = blocks.filter(item => item.id !== blockId);
    } else throw new Error("지원하지 않는 요청입니다.");
    state.storeSettings = { ...state.storeSettings, [id]: { ...state.storeSettings?.[id], reservationBlocks: updated } };
    saveState(state);
    return { blocks: updated, reservations: reservations.filter(item => item.storeId === store.id) };
  }

  if (resource === "stores" && id && (!action || action === "tables" || action === "profile" || action === "menu") && method === "PUT") {
    requireUser("OWNER");
    const store = findStore(id);
    if (store.ownerId !== user.id) throw new Error("본인 매장만 수정할 수 있습니다.");
    const { name, thumbnail, description, address, addressDetail, hours, menu, refundPolicy, reservationMode: mode, capacityPerSlot, tableTypes, tableNames, durationMinutes, autoAssignSeats } = JSON.parse(body);
    if (name !== undefined && name !== store.name) throw new Error("매장명은 1:1 문의로만 변경할 수 있습니다.");
    const settings = { ...state.storeSettings?.[id] };
    if (action !== "tables" && action !== "menu" && capacityPerSlot !== undefined && !settings.tableTypes?.length) {
      if (!Number.isSafeInteger(capacityPerSlot) || capacityPerSlot < 1) {
        throw new Error("최대 수용 인원은 1명 이상의 정수로 입력해 주세요.");
      }
      settings.capacityPerSlot = capacityPerSlot;
    }
    if (action === "tables" && durationMinutes !== undefined) {
      if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 1440) {
        throw new Error("예약 이용 시간은 1분부터 1440분까지 정수로 입력해 주세요.");
      }
      settings.durationMinutes = durationMinutes;
    }
    if (action === "tables" && (tableTypes !== undefined || (durationMinutes === undefined && tableNames === undefined))) {
      if (!Array.isArray(tableTypes) || tableTypes.some(row =>
        !Number.isSafeInteger(row?.seats) || row.seats < 1 || !Number.isSafeInteger(row.quantity) || row.quantity < 0 || row.quantity > 10000
      )) throw new Error("테이블 종류와 수량을 확인해 주세요.");
      if (new Set(tableTypes.map(row => row.seats)).size !== tableTypes.length) {
        throw new Error("같은 종류의 테이블은 한 번만 추가해 주세요.");
      }
      const total = tableCapacity(tableTypes);
      if (!Number.isSafeInteger(total) || total < 1) throw new Error("최대 수용 인원은 1명 이상이어야 합니다.");
      settings.capacityPerSlot = total;
      settings.tableTypes = tableTypes.map(({ seats, quantity, minGuests = defaultMinimum(seats) }) => ({ seats, quantity, minGuests }));
      if (!settings.tableTypes.every(validMinimum)) {
        throw new Error("최소 이용 인원은 1명부터 테이블 좌석 수까지 정수로 입력해 주세요.");
      }
    } else if (action !== "menu" && action !== "tables") {
      if (mode !== undefined && !reservationModes.some(option => option.value === mode)) {
        throw new Error("예약 방식을 확인해 주세요.");
      }
      if (refundPolicy !== undefined) {
        validatePolicy(refundPolicy);
        settings.refundPolicy = refundPolicy;
      }
      settings.reservationMode = mode ?? reservationMode(store).value;
      if (autoAssignSeats !== undefined) {
        if (typeof autoAssignSeats !== "boolean") throw new Error("좌석 자동배정 설정을 확인해 주세요.");
        settings.autoAssignSeats = autoAssignSeats;
      }
      if (!address?.trim() || !Array.isArray(hours) || hours.length !== 7) {
        throw new Error("주소 및 영업시간을 확인해 주세요.");
      }
      Object.assign(settings, {
        thumbnail, description: description.trim(), address: address.trim(), addressDetail: addressDetail?.trim(), hours
      });
    }
    if (action === "tables" && (tableNames !== undefined || (tableTypes !== undefined && settings.tableNames))) {
      if (tableNames !== undefined && (!tableNames || typeof tableNames !== "object" || Array.isArray(tableNames) ||
        Object.values(tableNames).some(name => typeof name !== "string"))) {
        throw new Error("테이블 이름을 확인해 주세요.");
      }
      settings.tableNames = customTableNames(tableNames ?? settings.tableNames, settings.tableTypes ?? store.tableTypes);
    }
    if (!action || action === "menu") {
      if (!Array.isArray(menu) || menu.some(item => !isValidMenuPrice(item.price))) {
        throw new Error("메뉴 가격은 100원 이상, 10원 단위로 입력해 주세요.");
      }
      settings.menu = menu.map(item => ({
        ...menuStatus(item),
        id: item.id, name: item.name.trim(), price: Number(item.price), image: item.image,
        description: (item.description ?? "").replace(/[\r\n]+/g, " ").trim()
      }));
    }
    if ((action === "tables" && tableTypes !== undefined) || settings.capacityPerSlot !== state.storeSettings?.[id]?.capacityPerSlot) {
      const updatedStore = configuredStore({ storeSettings: { [id]: settings } }, allStores.find(base => base.id === store.id));
      const types = updatedStore.tableTypes;
      const conflicts = reservations.filter(row => {
        if (row.storeId !== store.id || !row.tableSeats) return false;
        if (row.status !== "SEATED" && !(row.status === "CONFIRMED" && Date.parse(row.reservationTime) >= new Date().setHours(0,0,0,0))) return false;
        return !types.some(type => type.seats === row.tableSeats && type.quantity >= row.tableNumber && type.minGuests <= row.partySize);
      });
      if (conflicts.some(row => !row.ownerExample || row.status === "SEATED")) {
        throw new Error("배정된 예약이 있는 테이블입니다. 테이블 배정을 먼저 변경해 주세요.");
      }
      const remaining = reservations.filter(row => !conflicts.includes(row));
      if (!canFitWaiting(updatedStore, remaining)) throw new Error("미배정 예약을 모두 수용할 수 있도록 테이블 구성을 유지해 주세요.");
      state.reservations = remaining;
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

  if (resource === "stores" && action === "walk-ins" && method === "POST") {
    requireUser("OWNER");
    const store = findStore(id);
    if (store.ownerId !== user.id) throw new Error("본인 매장에만 현장 손님을 등록할 수 있습니다.");
    const { partySize, tableSeats, tableNumber, durationMinutes } = JSON.parse(body);
    if (!Number.isSafeInteger(partySize) || partySize < 1) throw new Error("방문 인원을 확인해 주세요.");
    if (durationMinutes !== store.durationMinutes) throw new Error("이용 시간이 변경되었습니다. 다시 확인해 주세요.");

    const now = new Date();
    const visit = {
      walkIn: true, status: "SEATED", storeId: store.id, storeName: store.name,
      customerId: null, customerName: "현장 손님", customerPhone: "", partySize, durationMinutes,
      reservationTime: now.toLocaleDateString("sv-SE") + "T" + now.toTimeString().slice(0, 8),
      createdAt: now.toISOString(), requestNote: "", menuItems: []
    };
    const table = availableTables(store, reservations, visit).find(option =>
      option.tableSeats === tableSeats && option.tableNumber === tableNumber);
    if (!table) throw new Error("해당 테이블은 이용 중이거나 예약 시간 또는 인원 조건에 맞지 않습니다.");
    const entry = { ...visit, ...table, id: reservations.reduce((max, item) => Math.max(max, item.id), 0) + 1 };
    reservations.push(entry);
    saveState(state);
    return entry;
  }

  if (resource === "stores" && action === "manual-reservations") {
    requireUser("OWNER");
    const store = findStore(id);
    if (store.ownerId !== user.id) throw new Error("본인 매장에만 예약을 등록할 수 있습니다.");
    const slots = (date, partySize) => {
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) return [];
      return availableTimes(store, date, partySize, reservations).map(time => ({ time, tables: availableTables(store, reservations, { reservationTime: `${date}T${time}:00`, partySize }) }));
    };
    if (method === "GET") return slots(url.searchParams.get("date"), Number(url.searchParams.get("partySize")));
    if (method === "POST") {
      const { customerName, customerPhone, reservationTime, partySize, requestNote = "", source, assignment, tableSeats, tableNumber, durationMinutes, menuItems, reservationMode: mode } = JSON.parse(body);
      if (typeof customerName !== "string" || !customerName.trim() || customerName.length > 60 || typeof customerPhone !== "string" || !/^\d{8,15}$/.test(customerPhone.replace(/[\s()-]/g, ""))) throw new Error("예약자 이름과 연락처를 확인해 주세요.");
      if (typeof requestNote !== "string" || requestNote.length > 1000 || !["PHONE", "VISIT"].includes(source)) throw new Error("접수 경로와 요청사항을 확인해 주세요.");
      if (durationMinutes !== store.durationMinutes) throw new Error("이용 시간이 변경되었습니다. 다시 확인해 주세요.");
      if (typeof reservationTime !== "string" || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:00$/.test(reservationTime) || !(reservationEditTime(reservationTime) > Date.now())) throw new Error("현재 이후의 방문 날짜와 시간을 선택해 주세요.");
      const slot = slots(reservationTime.slice(0, 10), partySize).find(row => row.time === reservationTime.slice(11, 16));
      if (!slot) throw new Error("영업시간, 예약 차단 시간 또는 배정 가능한 테이블을 확인해 주세요.");
      const table = assignment === "AUTO" ? slot.tables[0] : assignment === "MANUAL" ? slot.tables.find(option => option.tableSeats === tableSeats && option.tableNumber === tableNumber) : null;
      if (!table) throw new Error("배정 가능한 테이블을 선택해 주세요.");
      const selectedMenu = snapshotMenu(store, menuItems, mode);
      const entry = { id: reservations.reduce((max, item) => Math.max(max, item.id), 0) + 1, storeId: store.id, storeName: store.name,
        customerId: null, customerName: customerName.trim(), customerPhone: customerPhone.trim(), reservationTime, partySize, requestNote: requestNote.trim(),
        source, durationMinutes, reservationMode: reservationMode(store).value, menuItems: selectedMenu, createdAt: new Date().toISOString(), status: "CONFIRMED", ...table };
      reservations.push(entry);
      saveState(state);
      return entry;
    }
  }

  if (resource === "stores" && method === "GET") {
    const maySeeHidden = store => user?.role === "ADMIN" || (user?.role === "OWNER" && store.ownerId === user.id);
    if (!id) return allStores.map(withSettings).filter(store => store.status !== "HIDDEN" || maySeeHidden(store)).map(publicStore);
    const store = findStore(id);
    if (action !== "reservations" && store.status === "HIDDEN" && !maySeeHidden(store)) throw new Error("식당을 찾을 수 없습니다.");
    if (!action) return publicStore(store);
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
        const record = !item.customerPhone && registeredPhone ? { ...item, customerPhone: registeredPhone } : item;
        return url.searchParams.get("includeNotificationRevision") === "1" ? { ...record, ownerChangedAt: state.ownerNotificationRevisions?.[item.id] ?? null, notificationEvents: [...(record.notificationEvents ?? []), ...(state.ownerNotificationEvents?.[item.id] ?? [])], customerNotices: reservationNotices(item.id) } : record;
      });
    }
  }

  if (resource === "reservations") {
    if (method === "POST" && !id) {
      requireUser("CUSTOMER");
      const { storeId, reservationTime, partySize, requestNote, menuItems, reservationMode: mode, durationMinutes, expectedPayment } = JSON.parse(body);
      const store = findStore(storeId);
      if (durationMinutes !== undefined && durationMinutes !== store.durationMinutes) {
        throw new Error("예약 이용 시간이 변경되었습니다. 새로고침 후 시간을 다시 선택해 주세요.");
      }
      const selectedMenu = snapshotMenu(store, menuItems, mode);
      const [date, time] = reservationTime.split("T");
      if ((store.reservationBlocks ?? []).some(block => blockOverlapsReservation(block, { reservationTime }, store.durationMinutes))) throw new Error("해당 시간에는 신규 예약을 받지 않습니다. 다른 시간을 선택해 주세요.");
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:00)?$/.test(reservationTime) ||
          !availableTimes(store, date, partySize, reservations).includes(time.slice(0, 5))) {
        throw new Error("선택한 시간에 인원 조건을 충족하는 빈 테이블이 없습니다.");
      }
      const reservation = {
        id: reservations.reduce((maxId, item) => Math.max(maxId, item.id), 0) + 1, storeId: store.id, storeName: store.name,
        customerId: user.id, customerName: user.name, customerPhone: customerPhone(user.id), reservationTime, partySize, requestNote, source: "ONLINE",
        payment: paymentFor({ ...store, partySize, menuItems: selectedMenu }),
        reservationMode: reservationMode(store).value, menuItems: selectedMenu, durationMinutes: store.durationMinutes,
        createdAt: new Date().toISOString(), status: "CONFIRMED",
        ...(store.autoAssignSeats ? availableTables(store, reservations, { reservationTime, partySize })[0] : {})
      };
      checkPayment(expectedPayment, reservation.payment);
      reservation.notificationEvents = [bookingNotification(reservation, "NEW", reservation.createdAt, "new")];
      reservations.push(reservation);
      saveState(state);
      return reservation;
    }
    if (method === "GET" && id === "me") {
      requireUser("CUSTOMER");
      return reservations.filter((item) => item.customerId === user.id);
    }
    const reservation = reservations.find((item) => String(item.id) === id);
    const isCustomer = reservation && user?.role === "CUSTOMER" && user.id === reservation.customerId;
    const isOwner = reservation && user?.role === "OWNER" && user.id === findStore(reservation.storeId).ownerId;
    if (!isCustomer && !isOwner) throw new Error("예약을 찾을 수 없습니다.");
    if (method === "GET" && !action) return url.searchParams.get("includeCustomerNotices") === "1" ? { ...reservation, customerNotices: reservationNotices(reservation.id).filter(item => isOwner || item.customerId === user.id && item.delivery === "DELIVERED") } : reservation;
    if (action === "edit-options" && method === "GET") {
      if (!isOwner) throw new Error("점주만 예약 정보를 변경할 수 있습니다.");
      const { tables, canKeepUnassigned } = reservationEditOptions(findStore(reservation.storeId), reservations, reservation, {
        reservationTime: url.searchParams.get("reservationTime"), partySize: Number(url.searchParams.get("partySize")), expectedRevision: url.searchParams.get("expectedRevision")
      });
      return { tables, canKeepUnassigned };
    }
    if (action === "edit" && method === "PUT") {
      if (!isOwner) throw new Error("점주만 예약 정보를 변경할 수 있습니다.");
      const requested = JSON.parse(body);
      const { candidate, tables, canKeepUnassigned } = reservationEditOptions(findStore(reservation.storeId), reservations, reservation, requested);
      const selected = tables.find(table => table.tableSeats === requested.tableSeats && table.tableNumber === requested.tableNumber);
      if (!selected && !(canKeepUnassigned && requested.tableSeats === null && requested.tableNumber === null)) throw new Error("배정 가능한 테이블을 선택해 주세요.");
      const updated = selected ? { ...candidate, ...selected } : candidate;
      const notice = requested.notice !== undefined ? createCustomerNotice({ reservation, updated, store: findStore(reservation.storeId), notice: requested.notice, users, type: "CHANGED" }) : null;
      state.ownerNotificationRevisions = { ...state.ownerNotificationRevisions, [reservation.id]: globalThis.crypto.randomUUID() };
      if (updated.reservationTime !== reservation.reservationTime || updated.partySize !== reservation.partySize) {
        const event = { ...bookingNotification(updated, "CHANGED", new Date().toISOString(), state.ownerNotificationRevisions[reservation.id]), read: true };
        state.ownerNotificationEvents = { ...state.ownerNotificationEvents, [reservation.id]: [...(state.ownerNotificationEvents?.[reservation.id] ?? []), event] };
      }
      state.reservations = reservations.map(item => item.id === reservation.id ? updated : item);
      if (notice) state.customerNotices = [...(state.customerNotices ?? []), notice];
      saveState(state);
      return notice ? { ...updated, customerNotices: reservationNotices(updated.id) } : updated;
    }
    if (method === "PUT") {
      const requested = body ? JSON.parse(body) : null;
      if (isOwner && action === "cancel" && requested?.notice !== undefined && requested.expectedRevision !== reservationEditRevision(reservation)) throw new Error("예약 정보가 변경되었습니다. 상세 화면에서 다시 확인해 주세요.");
      const updated = changeBooking(reservation, action, isOwner, findStore(reservation.storeId), reservations, requested);
      if (reservation.payment?.total && (action === "cancel" || action === "no-show")) {
        updated.refund = refundFor(reservation, action, isOwner);
      }
      const notice = isOwner && action === "cancel" && requested?.notice !== undefined ? createCustomerNotice({ reservation, updated, store: findStore(reservation.storeId), notice: requested.notice, users, type: "CANCELED" }) : null;
      if (isOwner) state.ownerNotificationRevisions = { ...state.ownerNotificationRevisions, [reservation.id]: globalThis.crypto.randomUUID() };
      else if (action === "cancel") updated.notificationEvents = [...(reservation.notificationEvents ?? []), bookingNotification(updated, "CANCELED", new Date().toISOString(), "canceled")];
      state.reservations = reservations.map((item) => item.id === reservation.id ? updated : item);
      if (notice) state.customerNotices = [...(state.customerNotices ?? []), notice];
      saveState(state);
      return notice ? { ...updated, customerNotices: reservationNotices(updated.id) } : updated;
    }
  }
  throw new Error("데모에서 지원하지 않는 요청입니다.");
}

export function authHeaders(session) {
  return { Authorization: `Bearer ${session.accessToken}` };
}
