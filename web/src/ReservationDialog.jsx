import useReservationRefresh from "./useReservationRefresh";
import { useEffect, useRef, useState } from "react";
import { apiRequest } from "./api";
import JellyRadio from "./JellyRadio";
import GlideSelect from "./GlideSelect";
import FadeContent from "./FadeContent";
import { getReservationDraft } from "./reservationDraft";
import MenuThumbnail from "./MenuThumbnail";

const partySizes = [1, 2, 3, 4, 5, 6].map((size) => ({ value: size, label: `${size}명` }));

function tomorrowDate() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export default function ReservationDialog({ selectedStore, page = false, open = page, setOpen, triggerRef, navigate, returnTo }) {
  const selectedStoreId = selectedStore.id;
  const draft = getReservationDraft();
  const matchingDraft = String(draft?.storeId) === String(selectedStoreId) ? draft : null;
  const reservationMode = selectedStore.reservationMode ?? "SEAT_ONLY";
  const menuRequired = reservationMode === "MENU_REQUIRED";
  const showMenu = menuRequired || reservationMode === "MENU_OPTIONAL";
  const menu = showMenu ? (selectedStore.menu ?? []).filter(item => !item.soldOut && item.visible !== false) : [];
  const [selection,setSelection] = useState(() => Array.isArray(matchingDraft?.menuItems) ? matchingDraft.menuItems : []);
  const menuItems = [];
  let menuTotal = 0;
  for (const {id,name,price} of menu) {
    const saved = selection.find(item => item && String(item.id) === String(id));
    if (saved && saved.name === name && saved.price === price && Number.isSafeInteger(saved.quantity) &&
        saved.quantity > 0 && Number.isSafeInteger(menuTotal + price * saved.quantity)) {
      menuItems.push({id,name,price,quantity:saved.quantity});
      menuTotal += price * saved.quantity;
    }
  }
  const staleMenu = menuItems.length !== selection.length;
  const menuMissing = menuRequired && !menuItems.length;
  function changeQuantity({id,name,price},quantity) {
    const next = menuItems.filter(item => item.id !== id);
    if (quantity > 0) next.push({id,name,price,quantity});
    setSelection(next);
  }
  const [latestStore, setLatestStore] = useState(null);
  const settings = String(latestStore?.id) === String(selectedStoreId) ? latestStore : selectedStore;
  const durationMinutes = settings.durationMinutes ?? 120;
  const tables = settings.tableTypes?.filter(row => row.quantity > 0);
  const capacity = tables?.length ? Math.max(...tables.map(row => row.seats)) : settings.capacityPerSlot ?? partySizes.length;
  const initialPartySize = matchingDraft?.partySize <= capacity ? matchingDraft.partySize : null;
  const [selectedTime, setSelectedTime] = useState(initialPartySize ? matchingDraft.time || "" : "");
  const [partyInput, setPartyInput] = useState(initialPartySize ?? "");
  const selectedPartySize = Number.isSafeInteger(Number(partyInput)) && Number(partyInput) >= 1 && Number(partyInput) <= capacity
    ? Number(partyInput) : null;
  const [selectedDate, setSelectedDate] = useState(matchingDraft?.date >= tomorrowDate() ? matchingDraft.date : tomorrowDate);
  const [requestNote, setRequestNote] = useState(matchingDraft?.requestNote || "");
  const [availableTimes, setAvailableTimes] = useState([]);
  const [timesLoading, setTimesLoading] = useState(false);
  const [timesError, setTimesError] = useState("");
  const [timesReloadKey, setTimesReloadKey] = useReservationRefresh();
  const dialogRef = useRef(null);
  useEffect(() => {
    if (!open || !selectedStoreId) return;
    const controller = new AbortController();
    apiRequest(`/api/stores/${encodeURIComponent(selectedStoreId)}`, { signal: controller.signal })
      .then(store => { if (!controller.signal.aborted) setLatestStore(store); })
      .catch(() => { if (!controller.signal.aborted) setLatestStore(null); });
    return () => controller.abort();
  }, [open, selectedStoreId, timesReloadKey]);

  useEffect(() => {
    if (!open || !selectedStoreId || !selectedDate || !selectedPartySize) {
      setAvailableTimes([]);
      setTimesLoading(false);
      setTimesError("");
      return;
    }
    const controller = new AbortController();
    setTimesLoading(true);
    setTimesError("");
    apiRequest(`/api/stores/${encodeURIComponent(selectedStoreId)}/available-times?date=${encodeURIComponent(selectedDate)}&partySize=${selectedPartySize}`, { signal: controller.signal })
      .then((times) => {
        if (controller.signal.aborted) return;
        setAvailableTimes(times);
        setSelectedTime((current) => times.includes(current) ? current : "");
      })
      .catch((requestError) => {
        if (requestError.name !== "AbortError") {
          setAvailableTimes([]);
          setSelectedTime("");
          setTimesError(requestError instanceof TypeError ? "서버에 연결할 수 없습니다." : requestError.message);
        }
      })
      .finally(() => { if (!controller.signal.aborted) setTimesLoading(false); });
    return () => controller.abort();
  }, [open, selectedStoreId, selectedDate, selectedPartySize, timesReloadKey]);

  useEffect(() => {
    if (!open || page) return;
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        setOpen(false);
      }
      if (event.key === "Tab") {
        const focusable = dialogRef.current?.querySelectorAll(
          'button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), textarea:not([disabled]), select:not([disabled])'
        );
        if (!focusable?.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (document.activeElement === dialogRef.current) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      (triggerRef.current || previousFocus)?.focus?.();
    };
  }, [open, page, setOpen, triggerRef]);

  const handleSelectPartySize = (size) => {
    if (size !== selectedPartySize) setSelectedTime("");
    setPartyInput(size);
  };

  const handleReservationPreview = () => {
    if (menuMissing) return;
    if (!selectedStore || !selectedPartySize || !selectedDate || timesLoading || timesError || !availableTimes.includes(selectedTime)) return;
    window.sessionStorage.setItem(
      "matgourmand-reservation-draft",
      JSON.stringify({
        storeId: selectedStore.id,
        returnTo,
        storeName: selectedStore.name,
        region: selectedStore.region,
        theme: selectedStore.theme,
        date: selectedDate,
        time: selectedTime,
        partySize: selectedPartySize,
        durationMinutes,
        autoAssignSeats: settings.autoAssignSeats !== false,
        reservationMode,
        menuItems,
        requestNote: requestNote.trim()
      })
    );
    navigate("/reservations/preview");
  };

  if (!open) return null;

  const fields = (
    <div className="grid gap-5 lg:grid-cols-[0.85fr_1.15fr]">
        <section className="order-2 rounded-[2rem] border border-stone-100 bg-white p-5 shadow-[0_14px_40px_rgba(15,23,42,0.05)] lg:order-1">
          <p className="text-sm font-semibold text-stone-900">선택한 가게</p>
          <div className={`mt-4 h-44 overflow-hidden rounded-[1.4rem] ${selectedStore.thumbnail}`}>{selectedStore.cover && <img className="size-full object-cover" src={selectedStore.cover} alt="" />}</div>
          <h2 className="mt-4 text-2xl font-semibold text-stone-900">
            {selectedStore.name}
          </h2>
          <p className="mt-2 text-sm leading-6 text-stone-600">
            {selectedStore.summary}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {selectedStore.region && <span className="rounded-full bg-[#fbf6f0] px-3 py-1 text-xs font-medium text-stone-600">{selectedStore.region}</span>}
            {selectedStore.theme && <span className="rounded-full bg-[#fbf6f0] px-3 py-1 text-xs font-medium text-stone-600">{selectedStore.theme}</span>}
            <span className="rounded-full bg-[#fbf6f0] px-3 py-1 text-xs font-medium text-stone-600">{selectedStore.address}</span>
          </div>
        </section>

        <section className="order-1 rounded-[2rem] border border-stone-100 bg-white p-5 shadow-[0_14px_40px_rgba(15,23,42,0.05)] lg:order-2">
          <p className="text-lg font-semibold text-stone-900">예약 내용 선택</p>
          <p className="mt-1 text-sm text-stone-500">
            날짜와 인원수를 고른 뒤 시간대를 선택해 보세요.
          </p>

          <div className="mt-5">
            <label htmlFor="reservation-date" className="text-sm font-medium text-stone-700">예약 날짜</label>
            <input id="reservation-date" type="date" min={tomorrowDate()} value={selectedDate} onChange={(event) => { setSelectedDate(event.target.value); setSelectedTime(""); }} className="mt-3 block w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf4f4f]" />
          </div>

          <div className="mt-5">
            <p className="text-sm font-medium text-stone-700">인원수 <span className="font-normal text-stone-500">· 최대 {capacity}명</span></p>
            <JellyRadio
              items={partySizes.slice(0, capacity)}
              value={selectedPartySize}
              onChange={handleSelectPartySize}
              ariaLabel="인원수"
              size="lg"
              gap={12}
              swell={0.1}
              barge={3}
              radius={16}
              chipColor="#fbf0e6"
              activeColor="#a94444"
              textColor="#57534e"
              activeTextColor="#fff"
              className="reservation-party-picker mt-2"
            />
            {capacity > partySizes.length && <>
              <label className="mt-3 flex items-center gap-2 text-sm text-stone-700">
                인원 직접 입력
                <input type="number" inputMode="numeric" min={1} max={capacity} step={1}
                  className="w-28 rounded-xl border border-stone-300 bg-white px-3 py-2 focus:border-[#a94444]"
                  value={partyInput} onChange={event => handleSelectPartySize(event.target.value)} />
                명
              </label>
              {partyInput !== "" && !selectedPartySize && <p role="alert" className="mt-1 text-sm text-red-700">1명부터 {capacity}명까지 정수로 입력해 주세요.</p>}
            </>}
          </div>

          <div className="mt-5">
            <p className="text-sm font-medium text-stone-700">예약 시간대 <span className="font-normal text-stone-500">· 테이블 이용 시간 {durationMinutes}분</span></p>
            <GlideSelect
              options={availableTimes}
              value={selectedTime}
              onChange={setSelectedTime}
              ariaLabel="예약 시간대"
              placeholder={!selectedPartySize ? "먼저 인원수를 선택하세요" : timesLoading ? "시간대를 확인하는 중입니다" : timesError ? "시간대를 불러오지 못했어요" : availableTimes.length ? "시간대를 선택하세요" : "선택 가능한 시간대가 없습니다"}
              disabled={!selectedPartySize || timesLoading || Boolean(timesError) || availableTimes.length === 0}
              size="lg"
              radius={16}
              accentColor="#a94444"
              surfaceColor="#fff"
              highlightColor="#f4e5d5"
              textColor="#292524"
              className="reservation-time-picker mt-3"
            />
            {timesError && <div role="alert" className="mt-2 flex items-center gap-3 text-xs text-[#a94444]"><span>{timesError}</span><button type="button" onClick={() => setTimesReloadKey((key) => key + 1)} className="font-semibold underline">다시 시도</button></div>}
            {selectedPartySize && !timesLoading && !timesError && <p className="mt-2 text-xs text-stone-500">{availableTimes.length ? "이용 시간 동안 비어 있는 테이블이 있는 시간대만 표시합니다." : "해당 날짜에 이 인원으로 예약할 수 있는 테이블이 없습니다. 다른 날짜나 인원을 선택해 주세요."}</p>}
          </div>

          {staleMenu && <p role="alert" className="mt-5 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            {showMenu ? "판매 상태, 이름 또는 가격이 바뀐 메뉴를 제외했어요. 원하시는 메뉴를 다시 선택해 주세요." : "좌석만 예약하는 매장으로 변경되어 이전에 선택한 메뉴를 제외했어요."}
          </p>}
          {showMenu && <fieldset className="mt-6 min-w-0">
            <legend className="text-base font-semibold text-stone-900">메뉴 선택 <span className="text-sm text-[#a94444]">{menuRequired ? "(필수)" : "(선택)"}</span></legend>
            <p className="mt-1 text-sm text-stone-600">
              {!menu.length ? (menuRequired ? "현재 선택할 수 있는 메뉴가 없어 예약할 수 없습니다." : "현재 선택할 수 있는 메뉴가 없습니다. 좌석만 예약할 수 있어요.")
                : menuRequired ? "예약하려면 메뉴를 1개 이상 선택해 주세요." : "메뉴를 선택하지 않아도 예약할 수 있어요."}
            </p>
            <div className="mt-3 divide-y divide-stone-100">
              {menu.map(item => {
                const quantity = menuItems.find(entry => entry.id === item.id)?.quantity ?? 0;
                const control = "size-10 rounded-full border border-stone-200 bg-white text-xl text-stone-800 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-[#a94444] disabled:opacity-35";
                return <div key={item.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="flex min-w-0 flex-[1_1_13rem] items-center gap-3 [&_.menu-thumbnail]:size-16">
                    <MenuThumbnail item={item}/>
                    <div className="min-w-0 text-sm [overflow-wrap:anywhere]">
                      <strong>{item.name}</strong>
                      {item.description && <p className="mt-0.5 text-xs leading-5 text-stone-600">{item.description}</p>}
                      <p className="mt-1 font-medium">{item.price.toLocaleString("ko-KR")}원</p>
                    </div>
                  </div>
                  <div role="group" aria-label={item.name+" 수량"} className="ml-auto flex items-center gap-2">
                    <button type="button" className={control} aria-label={item.name+" 수량 줄이기"} disabled={!quantity} onClick={() => changeQuantity(item,quantity-1)}>−</button>
                    <output aria-label={item.name+" 선택 수량"} className="min-w-6 text-center font-semibold tabular-nums">{quantity}</output>
                    <button type="button" className={control} aria-label={item.name+" 수량 늘리기"} disabled={!Number.isSafeInteger(menuTotal+item.price)} onClick={() => changeQuantity(item,quantity+1)}>+</button>
                  </div>
                </div>;
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#fbf6f0] p-3 text-sm">
              <span>메뉴 합계 <span className="text-stone-600">(예약금 별도)</span></span>
              <strong aria-live="polite" aria-atomic="true">{menuTotal.toLocaleString("ko-KR")}원</strong>
            </div>
          </fieldset>}
          <div className="mt-5">
            <label htmlFor="reservation-note" className="text-sm font-medium text-stone-700">요청 사항 <span className="font-normal text-stone-400">(선택)</span></label>
            <textarea id="reservation-note" maxLength={500} rows={3} value={requestNote} onChange={(event) => setRequestNote(event.target.value)} placeholder="예: 조용한 자리 부탁드립니다" className="mt-3 block w-full resize-none rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm text-stone-900 placeholder:text-stone-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf4f4f]" />
          </div>

          <FadeContent trigger={page ? "scroll" : "mount"} duration={0.35} once className="mt-6 rounded-[1.4rem] bg-[#fbf6f0] p-4">
            <p className="text-sm text-stone-500">예약 요약</p>
            <p className="mt-2 font-semibold text-stone-900">{selectedStore.name}</p>
            <p className="mt-1 text-sm text-stone-600">
              {selectedStore.region} · {selectedDate || "날짜 미선택"} · {selectedPartySize ? `${selectedPartySize}명` : "인원 미선택"} · {selectedTime || "시간 미선택"}
            </p>
          </FadeContent>

          <button type="button" onClick={handleReservationPreview} disabled={menuMissing || !selectedDate || !selectedPartySize || timesLoading || Boolean(timesError) || !availableTimes.includes(selectedTime)} className="mt-5 w-full rounded-full bg-[#dd6b6b] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#d15c5c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf4f4f] disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600">
            예약 내용 확인
          </button>
          <p className="mt-3 text-center text-xs leading-5 text-stone-500">{settings.autoAssignSeats !== false ? "예약 확정 시 인원에 맞는 테이블을 자동으로 배정합니다." : "예약 확정 후 매장에서 테이블을 직접 배정합니다."}</p>
        </section>
    </div>
  );

  if (page) {
    return (
      <>
        <h1 className="mb-5 mt-6 text-2xl font-semibold tracking-tight sm:text-4xl">{selectedStore.name} 예약하기</h1>
        {fields}
      </>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <button type="button" aria-label="예약 창 닫기" onClick={() => setOpen(false)} className="absolute inset-0 bg-stone-950/60" />
      <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="reservation-dialog-title" tabIndex={-1} className="relative max-h-[calc(100dvh-1.5rem)] w-full max-w-5xl overflow-y-auto rounded-[2rem] bg-[#f7f1e8] p-4 shadow-[0_30px_100px_rgba(28,20,16,0.35)] outline-none sm:max-h-[calc(100dvh-3rem)] sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-4 px-1">
          <div>
            <p className="text-xs font-semibold tracking-[0.14em] text-[#a94444]">RESERVATION</p>
            <h2 id="reservation-dialog-title" className="mt-1 text-2xl font-semibold text-stone-900">{selectedStore.name} 예약하기</h2>
            <p className="mt-1 text-sm text-stone-600">날짜와 인원수를 고른 뒤 시간대를 선택해 보세요.</p>
          </div>
          <button type="button" onClick={() => setOpen(false)} aria-label="예약 창 닫기" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-xl text-stone-700 hover:bg-[#fff1ef] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf4f4f]">×</button>
        </div>
        {fields}
      </section>
    </div>

  );
}
