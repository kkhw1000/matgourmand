import { useEffect, useRef, useState } from "react";
import { apiRequest, authHeaders } from "./api";
import { availableTables, defaultDuration, formatSeoulDate } from "./ownerBookingRules.js";
import { formatReservationVisit } from "./OwnerReservationDetails";
import { tableKey, tableOptionLabel } from "./tableNames.js";
import { reservationMode } from "./reservationMode.js";

const field = "mt-2 block min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3 font-semibold focus:outline-[#a94444]";

export default function OwnerWalkIn({ stores, reservations, session, now, onClose, onCreated, beginMutation }) {
  const modal = useRef(null);
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [storeId, setStoreId] = useState(stores[0].id);
  const [party, setParty] = useState("2");
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const [kind, setKind] = useState("walk-in");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [source, setSource] = useState("PHONE");
  const [date, setDate] = useState(() => formatSeoulDate(now));
  const [time, setTime] = useState("");
  const [slots, setSlots] = useState(null);
  const [assignment, setAssignment] = useState(null);
  const [quantities, setQuantities] = useState({});
  const future = kind === "reservation";
  const store = stores.find(row => String(row.id) === String(storeId));
  const durationMinutes = store.durationMinutes ?? defaultDuration;
  const partySize = Number(party);
  const valid = Number.isSafeInteger(partySize) && partySize > 0;
  const item = { storeId: store.id, partySize, durationMinutes, reservationTime: future && time ? `${date}T${time}:00` : new Date(now).toISOString(), status: future ? "CONFIRMED" : "SEATED", walkIn: !future };
  const options = future ? slots?.find(slot => slot.time === time)?.tables ?? [] : valid ? availableTables(store, reservations, item) : [];
  const table = options.find(row => tableKey(row) === selected);
  const assignmentMode = assignment ?? (store.autoAssignSeats === false ? "MANUAL" : "AUTO");
  const automatic = future && assignmentMode === "AUTO";
  const mode = reservationMode(store).value;
  const menus = (store.menu ?? []).filter(menu => menu.visible !== false && !menu.soldOut);
  const menuItems = menus.filter(menu => Number(quantities[menu.id]) > 0).map(({ id, name, price }) => ({ id, name, price, quantity: Number(quantities[id]) }));
  const ready = valid && (automatic ? options.length > 0 : Boolean(table)) && (!future || (name.trim() && /^\d{8,15}$/.test(phone.replace(/[\s()-]/g, "")) && time && (mode !== "MENU_REQUIRED" || menuItems.length > 0)));

  useEffect(() => { modal.current.showModal(); }, []);

  useEffect(() => {
    setSlots(null);
    if (!future || !valid || !date) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ date, partySize });
    apiRequest(`/api/stores/${store.id}/manual-reservations?${query}`, { headers: authHeaders(session), signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setSlots(result); })
      .catch(err => { if (!controller.signal.aborted) { setSlots([]); setError(err.message); } });
    return () => controller.abort();
  }, [future, valid, date, partySize, store.id, reservations, session]);

  async function create(event) {
    event.preventDefault();
    if (sending.current || !ready) return;
    sending.current = true;
    setBusy(true);
    const endMutation = beginMutation();
    try {
      const created = await apiRequest(`/api/stores/${store.id}/${future ? "manual-reservations" : "walk-ins"}`, {
        method: "POST", headers: authHeaders(session),
        body: JSON.stringify({ partySize, durationMinutes, ...table, ...(future ? { customerName: name, customerPhone: phone, reservationTime: item.reservationTime, requestNote: note, source, assignment: assignmentMode, menuItems, reservationMode: mode } : {}) })
      });
      onCreated(created);
    } catch (err) {
      setError(err.message);
      setBusy(false);
      sending.current = false;
    } finally {
      endMutation();
    }
  }

  return (
    <dialog ref={modal} aria-labelledby="walk-in-title" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
      className="m-auto max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-3xl bg-white p-6 text-stone-900 shadow-xl backdrop:bg-stone-950/60">
      <h2 id="walk-in-title" className="text-xl font-bold">손님 직접 등록</h2>
      <form onSubmit={create} onChange={() => setError("")}>
        <fieldset disabled={busy} className="mt-4 grid min-w-0 gap-4 text-sm">
          <fieldset className="grid grid-cols-2 gap-2"><legend className="mb-2 font-semibold">등록 유형</legend>
            {[["walk-in", "현장 즉시 입장"], ["reservation", "전화·방문 예약"]].map(([value, label]) => <label key={value} className={`flex items-center gap-2 rounded-xl border p-3 ${kind === value ? "border-[#a94444] bg-[#fff1eb]" : "border-stone-200"}`}><input type="radio" name="kind" checked={kind === value} onChange={() => { setKind(value); setSelected(""); setTime(""); }}/>{label}</label>)}
          </fieldset>
          {stores.length > 1 && <label>매장
            <select className={field} value={storeId} onChange={e => { setStoreId(e.target.value); setSelected(""); setTime(""); setQuantities({}); setAssignment(null); }}>
              {stores.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
            </select>
          </label>}
          {!future && <div className="rounded-2xl bg-[#fff5ec] p-4">
            <p>{store.name} · 지금부터 {durationMinutes}분 이용 예정</p>
            <p className="mt-1 font-semibold">{formatReservationVisit(item)}</p>
          </div>}
          {future && <>
            <label>접수 경로<select className={field} value={source} onChange={e => setSource(e.target.value)}><option value="PHONE">전화</option><option value="VISIT">방문</option></select></label>
            <label>예약자 이름<input required className={field} maxLength={60} value={name} onChange={e => setName(e.target.value)}/></label>
            <label>연락처<input required type="tel" className={field} value={phone} onChange={e => setPhone(e.target.value)} placeholder="010-0000-0000"/></label>
            <label>방문 날짜<input required type="date" min={formatSeoulDate(now)} className={field} value={date} onChange={e => { setDate(e.target.value); setTime(""); setSelected(""); }}/></label>
          </>}
          <label>방문 인원 (명)
            <input autoFocus required type="number" inputMode="numeric" min="1" className={field} value={party}
              onChange={e => { setParty(e.target.value); setSelected(""); setTime(""); }}/>
          </label>
          {future && valid && <label>방문 시간<select required className={field} value={time} disabled={!slots?.length} onChange={e => { setTime(e.target.value); setSelected(""); }}><option value="">{!date ? "날짜를 선택해 주세요" : slots === null ? "예약 가능 시간 조회 중…" : slots.length ? "시간 선택" : "예약 가능한 시간이 없습니다"}</option>{slots?.map(slot => <option key={slot.time}>{slot.time}</option>)}</select></label>}
          {future && time && options.length > 0 && <label>테이블 배정 방식<select className={field} value={assignmentMode} onChange={e => { setAssignment(e.target.value); setSelected(""); }}><option value="AUTO">자동 배정</option><option value="MANUAL">직접 배정</option></select></label>}
          {automatic && options[0] && <p className="rounded-xl bg-[#fff5ec] p-3">자동 배정 예정 · {tableOptionLabel(options[0], store)}</p>}
          {!valid ? <p role="alert">방문 인원을 1명 이상의 정수로 입력해 주세요.</p> :
            future && (!time || automatic) ? null : options.length ? <label>배정 테이블
              <select required className={field} value={table ? tableKey(table) : ""} onChange={e => setSelected(e.target.value)}>
                {!table && <option value="">테이블을 선택해 주세요.</option>}
                {options.map(row => <option key={tableKey(row)} value={tableKey(row)}>{tableOptionLabel(row, store)}</option>)}
              </select>
            </label> : <p role="status" className="text-amber-900">현재 {partySize}명이 이용할 수 있는 테이블이 없습니다. 테이블 인원 조건과 사용 중인 좌석, 다음 예약을 확인해 주세요.</p>}
          {future && mode !== "SEAT_ONLY" && <fieldset className="rounded-xl border border-stone-200 p-3"><legend className="font-semibold">사전 주문 {mode === "MENU_REQUIRED" ? "(필수)" : "(선택)"}</legend>{menus.length ? menus.map(menu => <label key={menu.id} className="flex items-center justify-between gap-2 py-1"><span>{menu.name} · {menu.price.toLocaleString()}원</span><input aria-label={`${menu.name} 수량`} type="number" min="0" step="1" className="w-20 rounded-lg border border-stone-300 p-2" value={quantities[menu.id] ?? "0"} onChange={e => setQuantities(current => ({ ...current, [menu.id]: e.target.value }))}/></label>) : <p>현재 주문 가능한 메뉴가 없습니다.</p>}</fieldset>}
          {future && <label>요청사항 (선택)<textarea rows={3} maxLength={1000} className={`${field} p-3`} value={note} onChange={e => setNote(e.target.value)}/></label>}
          {error && <p role="alert" className="text-red-800">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="min-h-11 rounded-full border border-stone-300 px-5 font-semibold">취소</button>
            <button disabled={!ready || busy} className="min-h-11 rounded-full bg-[#a94444] px-5 font-semibold text-white disabled:opacity-50">{busy ? "등록 중…" : future ? "예약 등록" : "입장 등록"}</button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}
