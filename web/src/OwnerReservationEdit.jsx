import { useEffect, useState } from "react";
import { apiRequest, authHeaders } from "./api";
import OwnerCalendar from "./OwnerCalendar";
import OwnerTimePicker from "./OwnerTimePicker";
import { defaultDuration, formatSeoulDate } from "./ownerBookingRules.js";
import { canEditReservation, reservationEditParts, reservationEditRevision, reservationEditTime } from "./reservationEdit.js";
import { tableKey, tableOptionLabel } from "./tableNames.js";
import { CustomerNoticeForm } from "./CustomerNoticeContent";
import { bookingNoticeDetails, noticeDetailsChanged, noticeHasAccount, noticeReason } from "./customerNotice.js";

const unassigned = "unassigned";
const secondaryButton = "rounded-full border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] disabled:opacity-60";
const primaryButton = "rounded-full bg-[#a94444] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#903939] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] disabled:opacity-60";

export default function OwnerReservationEdit({ reservation, store, session, now, dialogRef, busy, error, onSave, onCancel }) {
  const [expectedRevision] = useState(() => reservationEditRevision(reservation));
  const [parts, setParts] = useState(() => reservationEditParts(reservation.reservationTime));
  const [partySize, setPartySize] = useState(reservation.partySize);
  const [selection, setSelection] = useState(tableKey(reservation) || unassigned);
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const [notice, setNotice] = useState({ reason: "", detail: "" });
  const reservationTime = `${parts.date}T${parts.time}:00`;
  const changedExternally = reservationEditRevision(reservation) !== expectedRevision || !canEditReservation(reservation, now);
  const query = new URLSearchParams({ reservationTime, partySize: String(partySize), expectedRevision }).toString();
  const path = `/api/reservations/${encodeURIComponent(reservation.id)}/edit-options?${query}`;
  const lookup = !changedExternally && result?.path === path ? result : null;
  const tables = lookup?.tables ?? [];
  const target = tables.find(table => tableKey(table) === selection);
  const keepUnassigned = lookup?.canKeepUnassigned && selection === unassigned;
  const maximum = store?.capacityPerSlot ?? reservation.partySize;
  const duration = reservation.durationMinutes ?? store?.durationMinutes ?? defaultDuration;
  const finish = reservationEditParts(new Date(reservationEditTime(reservationTime) + duration * 60000).toISOString());
  const before = bookingNoticeDetails(reservation, store);
  const after = bookingNoticeDetails({ ...reservation, reservationTime, partySize, tableSeats: target?.tableSeats ?? null, tableNumber: target?.tableNumber ?? null }, store);
  const changed = noticeDetailsChanged(before, after);

  useEffect(() => {
    if (changedExternally) return;
    const controller = new AbortController();
    apiRequest(path, { headers: authHeaders(session), signal: controller.signal }).then(data => {
      if (controller.signal.aborted) return;
      setResult({ path, ...data });
      setSelection(current => data.tables.some(table => tableKey(table) === current) || (current === unassigned && data.canKeepUnassigned) ? current : data.canKeepUnassigned ? unassigned : tableKey(data.tables[0]));
    }).catch(err => {
      if (!controller.signal.aborted) setResult({ path, error: err.message });
    });
    return () => controller.abort();
  }, [path, session, changedExternally, retry]);

  useEffect(() => {
    function refresh(event) {
      if (event.key === "matgourmand-demo-v1") { setResult(null); setRetry(value => value + 1); }
    }
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);

  async function save(event) {
    event.preventDefault();
    if (busy || changedExternally || (!target && !keepUnassigned) || !changed || !noticeReason(notice)) return;
    const ok = await onSave({ reservationTime, partySize, expectedRevision, tableSeats: target?.tableSeats ?? null, tableNumber: target?.tableNumber ?? null, notice });
    if (!ok) { setResult(null); setRetry(value => value + 1); }
  }

  return <form onSubmit={save} className="owner-reservation-edit mt-5 border-t border-stone-100 pt-5">
    <fieldset disabled={busy} className="grid min-w-0 gap-4">
      <div>
        <label htmlFor="owner-edit-date" className="mb-2 block text-sm font-semibold">방문 날짜</label>
        <OwnerCalendar id="owner-edit-date" mode="single" label="방문 날짜" minDate={formatSeoulDate(now)} now={now} value={parts.date} portalContainer={dialogRef} onChange={date => { if (date !== parts.date) { setResult(null); setParts(current => ({ ...current, date })); } }}/>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><p className="mb-2 text-sm font-semibold">방문 시간</p><OwnerTimePicker label="방문 시간" value={parts.time} onChange={time => { if (time !== parts.time) { setResult(null); setParts(current => ({ ...current, time })); } }}/></div>
        <div><p id="owner-edit-party" className="mb-2 text-sm font-semibold">방문 인원</p><div role="group" aria-labelledby="owner-edit-party" className="flex min-h-11 min-w-0 items-center justify-between gap-1 rounded-xl border border-stone-300 bg-white p-1">
          <button type="button" aria-label="인원 감소" disabled={partySize <= 1} onClick={() => { setResult(null); setPartySize(value => value - 1); }} className="size-9 shrink-0 rounded-lg bg-[#f7f3ef] text-lg font-semibold disabled:opacity-40">−</button>
          <output className="text-sm font-semibold tabular-nums">{partySize}명</output>
          <button type="button" aria-label="인원 증가" disabled={partySize >= maximum} onClick={() => { setResult(null); setPartySize(value => value + 1); }} className="size-9 shrink-0 rounded-lg bg-[#f7f3ef] text-lg font-semibold disabled:opacity-40">＋</button>
        </div></div>
      </div>
      <p className="text-xs text-stone-600">이용 예정 시간 <strong>{parts.time}–{finish.date !== parts.date ? "다음 날 " : ""}{finish.time}</strong> · 기존 이용 시간 {duration}분</p>
      <div>
        <div className="mb-2 flex items-center justify-between gap-2"><label htmlFor="owner-edit-table" className="text-sm font-semibold">배정 테이블</label>{lookup && !lookup.error && <span className="text-xs font-semibold text-emerald-800">{tables.length}개 가능</span>}</div>
        <select id="owner-edit-table" value={selection} disabled={!lookup || !tables.length} onChange={event => setSelection(event.target.value)} className="w-full rounded-xl border border-stone-300 bg-white px-3 py-3 text-sm disabled:bg-stone-50 disabled:text-stone-500">
          {!lookup || !tables.length ? <option value={selection}>{lookup ? "배정 가능한 테이블 없음" : "배정 가능한 테이블 확인 중…"}</option> : <>
            {lookup.canKeepUnassigned && <option value={unassigned}>미배정 유지</option>}
            {tables.map(table => <option value={tableKey(table)} key={tableKey(table)}>{tableOptionLabel(table, store)}</option>)}
          </>}
        </select>
        {target && <p className="mt-2 text-xs text-stone-600">{tableKey(target) === tableKey(reservation) ? "기존 테이블을 그대로 사용할 수 있습니다." : "변경한 조건에 맞는 테이블을 배정합니다."}</p>}
      </div>
      {changedExternally ? <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">예약 정보가 변경되었거나 방문 시간이 지났습니다. 상세 화면에서 다시 확인해 주세요.</p> : lookup?.error || (lookup && !tables.length) ? <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">{lookup.error || "선택한 시간과 인원으로 배정 가능한 테이블이 없습니다. 다른 시간이나 인원을 선택해 주세요."}</p> : null}
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      {(target || keepUnassigned) && <CustomerNoticeForm reservation={reservation} type="CHANGED" before={before} after={after} value={notice} onChange={setNotice}/>}
      <div className="border-t border-stone-100 pt-4">
        <p className="text-xs text-stone-600">변경 후에도 예약번호, 요청 사항, 고객 정보는 유지됩니다.</p>
        <div className="mt-4 flex flex-wrap justify-end gap-2"><button type="submit" className={primaryButton} disabled={changedExternally || (!target && !keepUnassigned) || !changed || !noticeReason(notice)}>{busy ? "저장 중…" : noticeHasAccount(reservation) ? "변경 확정 및 안내" : "변경 확정 및 사유 기록"}</button><button type="button" className={secondaryButton} onClick={onCancel}>취소</button></div>
      </div>
    </fieldset>
  </form>;
}
