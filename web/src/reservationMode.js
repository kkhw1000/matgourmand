export const reservationModes = [
  { value: "SEAT_ONLY", label: "좌석만 예약", description: "좌석을 예약하고 방문 후 주문합니다." },
  { value: "MENU_OPTIONAL", label: "메뉴 선택 가능", description: "좌석만 예약하거나 메뉴를 미리 선택합니다." },
  { value: "MENU_REQUIRED", label: "메뉴 선택 필수", description: "예약 한 건당 메뉴를 1개 이상 선택해야 합니다." }
];

export function reservationMode(store) {
  return reservationModes.find(mode => mode.value === store.reservationMode) ?? reservationModes[0];
}

export function snapshotMenu(store, items = [], expectedMode) {
  const mode = reservationMode(store).value;
  if (expectedMode && expectedMode !== mode) throw new Error("예약 방식이 변경되었습니다. 예약 내용을 다시 확인해 주세요.");
  if (!Array.isArray(items)) throw new Error("메뉴 선택을 확인해 주세요.");
  if (mode === "SEAT_ONLY" && items.length) throw new Error("좌석만 예약할 수 있는 매장입니다.");
  if (mode === "MENU_REQUIRED" && !items.length) throw new Error("메뉴를 1개 이상 선택해 주세요.");
  const seen = new Set();
  let total = 0;
  return items.map(selection => {
    const item = store.menu?.find(entry => entry.id === selection?.id);
    if (!item || item.visible === false || item.soldOut) throw new Error("선택한 메뉴는 지금 주문할 수 없습니다. 메뉴를 다시 선택해 주세요.");
    if (item.name !== selection.name || item.price !== selection.price) {
      throw new Error("메뉴명 또는 가격이 변경되었습니다. 메뉴를 다시 확인해 주세요.");
    }
    const { quantity } = selection;
    total += item.price * quantity;
    if (seen.has(item.id) || !Number.isSafeInteger(quantity) || quantity < 1 || !Number.isSafeInteger(total)) {
      throw new Error("메뉴 수량을 확인해 주세요.");
    }
    seen.add(item.id);
    return { id: item.id, name: item.name, price: item.price, quantity };
  });
}
