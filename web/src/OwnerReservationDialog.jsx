import { PaymentSummary } from "./RefundPolicy.jsx";
import { useEffect, useRef, useState } from "react";
import OwnerReservationDetails from "./OwnerReservationDetails";
import { tableKey, tableOptionLabel } from "./tableNames.js";
import OwnerReservationEdit from "./OwnerReservationEdit";
import { canEditReservation, reservationEditRevision } from "./reservationEdit.js";
import { CustomerNoticeForm } from "./CustomerNoticeContent";
import { bookingNoticeDetails, noticeHasAccount, noticeReason } from "./customerNotice.js";

const secondaryButton = "rounded-full border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] disabled:opacity-60";
const primaryButton = "rounded-full bg-[#a94444] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#903939] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] disabled:opacity-60";
const field = "mt-2 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444]";
const labels = { cancel: "예약 취소", "no-show": "노쇼 처리", complete: "이용 완료" };

export default function OwnerReservationDialog({ reservation, store, warning, status, tables, now, session, busy, error, message, onClearFeedback, onClose, onUpdate }) {
  const dialogRef = useRef(null);
  const [confirm, setConfirm] = useState("");
  const [selection, setSelection] = useState("");
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState({ reason: "", detail: "" });
  const [cancelRevision, setCancelRevision] = useState("");
  const editable = canEditReservation(reservation, now);
  const booked = reservation.status === "CONFIRMED";
  const unassigned = booked && !reservation.tableSeats;
  const seated = reservation.status === "SEATED";
  const visit = new Date(reservation.reservationTime);
  const today = visit.toDateString() === new Date(now).toDateString();
  const current = tables.some(t => tableKey(t) === tableKey(reservation));
  const alternatives = tables.filter(t => tableKey(t) !== tableKey(reservation));
  const target = alternatives.find(t => tableKey(t) === selection);
  useEffect(() => { dialogRef.current.showModal(); }, []);
  function cancelEdit() { setEditing(false); onClearFeedback(); }
  return (
    <dialog ref={dialogRef} aria-labelledby="owner-action-dialog-title" aria-describedby="owner-action-dialog-description" onCancel={(event) => { event.preventDefault(); if (!busy) editing ? cancelEdit() : onClose(); }} className="m-auto max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-[2rem] bg-white p-6 text-stone-900 shadow-xl backdrop:bg-stone-950/60">
      <h2 id="owner-action-dialog-title" className="text-xl font-semibold">{editing ? "예약 정보 변경" : `${reservation.walkIn ? "현장 손님" : reservation.customerName + "님"} · ${status.label}`}</h2>
      <p id="owner-action-dialog-description" className="mt-1 text-sm text-stone-600">{editing ? reservation.customerName + "님" : reservation.storeName} · {reservation.walkIn ? "현장" : "예약"} #{reservation.id}</p>
      {editing ? <OwnerReservationEdit reservation={reservation} store={store} session={session} now={now} dialogRef={dialogRef} busy={busy} error={error} onCancel={cancelEdit}
        onSave={async changes => { const ok = await onUpdate("edit", changes); if (ok) setEditing(false); return ok; }}/> : <>
      {message && <p role="status" className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">{message}</p>}
      {warning && <p role="status" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">{warning}{seated && " · 퇴점 여부를 확인해 주세요."}</p>}
      <OwnerReservationDetails reservation={reservation} store={store} />
      <PaymentSummary reservation={reservation} owner action={confirm === "complete" ? null : confirm}/>
      <fieldset disabled={busy} className="mt-4 min-w-0">
        {(booked || seated) && !confirm && <>
          {booked && !current && <p className="mb-2 text-sm text-red-800">입장 전에 사용 가능한 테이블을 배정해 주세요.</p>}
          {alternatives.length ? <div className="flex items-end gap-2">
            <label className="min-w-0 flex-1 text-sm font-semibold">{unassigned ? "테이블 배정" : "테이블 변경"}
              <select className={field} value={selection} onChange={e => setSelection(e.target.value)}>
                <option value="">{unassigned ? "테이블 선택" : "다른 테이블 선택"}</option>
                {alternatives.map(t => <option key={tableKey(t)} value={tableKey(t)}>{tableOptionLabel(t, store)}</option>)}
              </select>
            </label>
            <button className={secondaryButton} disabled={!target} onClick={() => onUpdate("reassign", target)}>{unassigned ? "배정하기" : "배정 변경"}</button>
          </div> : <p className="text-sm text-stone-600">{unassigned ? "배정 가능한 테이블이 없습니다." : "변경 가능한 다른 테이블이 없습니다."}</p>}
        </>}
        {confirm && <p role="alert" className="text-sm font-semibold">{labels[confirm]} 처리할까요? 배정된 테이블이 반환됩니다.</p>}
        {confirm === "cancel" && <CustomerNoticeForm reservation={reservation} type="CANCELED" before={bookingNoticeDetails(reservation, store)} value={notice} onChange={setNotice}/>}
        {confirm === "cancel" && cancelRevision !== reservationEditRevision(reservation) && <p role="alert" className="mt-3 text-sm text-amber-950">예약 정보가 변경되었습니다. 돌아가서 취소 내용을 다시 확인해 주세요.</p>}
        {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {confirm ? <>
            <button className={primaryButton} disabled={confirm === "cancel" && (!noticeReason(notice) || cancelRevision !== reservationEditRevision(reservation))} onClick={async () => { const ok = await onUpdate(confirm, confirm === "cancel" ? { notice, expectedRevision: cancelRevision } : undefined); if (ok) setConfirm(""); }}>{confirm === "cancel" ? noticeHasAccount(reservation) ? "예약 취소 및 안내" : "예약 취소 및 사유 기록" : `${labels[confirm]} 확인`}</button>
            <button className={secondaryButton} onClick={() => setConfirm("")}>돌아가기</button>
          </> : <>
            {editable && <button className={primaryButton} onClick={() => { onClearFeedback(); setEditing(true); }}>예약 정보 변경</button>}
            <button className={secondaryButton} onClick={onClose}>닫기</button>
            {booked && <button className={secondaryButton} onClick={() => { setNotice({ reason: "", detail: "" }); setCancelRevision(reservationEditRevision(reservation)); setConfirm("cancel"); }}>예약 취소</button>}
            {booked && visit <= now && <button className={secondaryButton} onClick={() => setConfirm("no-show")}>노쇼 처리</button>}
            {booked && today && <button className={primaryButton} disabled={!current} onClick={() => onUpdate("seat")}>입장 처리</button>}
            {seated && <button className={primaryButton} onClick={() => setConfirm("complete")}>퇴점 · 이용 완료</button>}
          </>}
        </div>
      </fieldset>
      </>}
    </dialog>
  );
}
