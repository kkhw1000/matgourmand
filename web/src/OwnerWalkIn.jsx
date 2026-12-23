import { useEffect, useRef, useState } from "react";
import { apiRequest, authHeaders } from "./api";
import { availableTables, defaultDuration } from "./ownerBookingRules.js";
import { formatReservationVisit, tableLabel } from "./OwnerReservationDetails";

const field = "mt-2 block min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3 font-semibold focus:outline-[#a94444]";

export default function OwnerWalkIn({ stores, reservations, session, now, onClose, onCreated }) {
  const modal = useRef(null);
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [storeId, setStoreId] = useState(stores[0].id);
  const [party, setParty] = useState("2");
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const store = stores.find(row => String(row.id) === String(storeId));
  const durationMinutes = store.durationMinutes ?? defaultDuration;
  const partySize = Number(party);
  const valid = Number.isSafeInteger(partySize) && partySize > 0;
  const item = { storeId: store.id, partySize, durationMinutes, reservationTime: new Date(now).toISOString(), status: "SEATED", walkIn: true };
  const options = valid ? availableTables(store, reservations, item) : [];
  const table = options.find(row => tableLabel(row) === selected);

  useEffect(() => { modal.current.showModal(); }, []);

  async function create(event) {
    event.preventDefault();
    if (sending.current || !table) return;
    sending.current = true;
    setBusy(true);
    try {
      const created = await apiRequest("/api/stores/" + store.id + "/walk-ins", {
        method: "POST", headers: authHeaders(session),
        body: JSON.stringify({ partySize, durationMinutes, ...table })
      });
      onCreated(created);
    } catch (err) {
      setError(err.message);
      setBusy(false);
      sending.current = false;
    }
  }

  return (
    <dialog ref={modal} aria-labelledby="walk-in-title" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
      className="m-auto max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-3xl bg-white p-6 text-stone-900 shadow-xl backdrop:bg-stone-950/60">
      <h2 id="walk-in-title" className="text-xl font-bold">현장 손님 등록</h2>
      <form onSubmit={create} onChange={() => setError("")}>
        <fieldset disabled={busy} className="mt-4 grid min-w-0 gap-4 text-sm">
          {stores.length > 1 && <label>매장
            <select className={field} value={storeId} onChange={e => { setStoreId(e.target.value); setSelected(""); }}>
              {stores.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
            </select>
          </label>}
          <div className="rounded-2xl bg-[#fff5ec] p-4">
            <p>{store.name} · 지금부터 {durationMinutes}분 이용 예정</p>
            <p className="mt-1 font-semibold">{formatReservationVisit(item)}</p>
          </div>
          <label>방문 인원 (명)
            <input autoFocus required type="number" inputMode="numeric" min="1" className={field} value={party}
              onChange={e => { setParty(e.target.value); setSelected(""); }}/>
          </label>
          {!valid ? <p role="alert">방문 인원을 1명 이상의 정수로 입력해 주세요.</p> :
            options.length ? <label>배정 테이블
              <select required className={field} value={table ? tableLabel(table) : ""} onChange={e => setSelected(e.target.value)}>
                {!table && <option value="">테이블을 선택해 주세요.</option>}
                {options.map(row => <option key={tableLabel(row)} value={tableLabel(row)}>{tableLabel(row)}</option>)}
              </select>
            </label> : <p role="status" className="text-amber-900">현재 {partySize}명이 이용할 수 있는 테이블이 없습니다. 테이블 인원 조건과 사용 중인 좌석, 다음 예약을 확인해 주세요.</p>}
          {error && <p role="alert" className="text-red-800">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="min-h-11 rounded-full border border-stone-300 px-5 font-semibold">취소</button>
            <button disabled={!table || busy} className="min-h-11 rounded-full bg-[#a94444] px-5 font-semibold text-white disabled:opacity-50">{busy ? "등록 중…" : "입장 등록"}</button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}
