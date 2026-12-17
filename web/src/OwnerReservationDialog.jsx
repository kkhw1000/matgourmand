import { useEffect, useRef, useState } from "react";
import { maxRejectionMessages } from "./api";
import OwnerReservationDetails, { formatReservationVisit } from "./OwnerReservationDetails";

const secondaryButton = "rounded-full border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] disabled:opacity-60";
const primaryButton = "rounded-full bg-[#a94444] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#903939] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] disabled:opacity-60";
const field = "mt-2 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444]";

export default function OwnerReservationDialog({ dialog, messages, busy, error, onClose, onSave, onReject, onConfirm, onSelectRejection }) {
  const dialogRef = useRef(null);
  const nextDraftId = useRef(messages.length);
  const [drafts, setDrafts] = useState(() => messages.map((text, id) => ({ id, text })));
  const [selection, setSelection] = useState(messages.length ? "0" : "custom");
  const [customMessage, setCustomMessage] = useState("");

  useEffect(() => {
    const element = dialogRef.current;
    if (element && !element.open) element.showModal();
  }, []);

  const selectedMessage = selection === "custom" ? customMessage.trim() : messages[Number(selection)] ?? "";
  const reservation = dialog.reservation;
  const isEditor = dialog.kind === "templates";
  const isDetails = dialog.kind === "details";
  const isRejection = dialog.kind === "reject";
  const isRejectionComplete = dialog.kind === "rejected";
  const isConfirmationComplete = dialog.kind === "confirmed";
  const atMessageLimit = drafts.length >= maxRejectionMessages;
  const aboveMessageLimit = drafts.length > maxRejectionMessages;

  return (
    <dialog ref={dialogRef} aria-labelledby="owner-action-dialog-title" aria-describedby="owner-action-dialog-description" onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }} className="m-auto max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-[2rem] bg-white p-6 text-stone-900 shadow-xl backdrop:bg-stone-950/60">
      <h2 id="owner-action-dialog-title" className="text-xl font-semibold">
        {isDetails ? "예약 상세" : isEditor ? "거절 안내 문구 관리" : isRejection ? "예약 거절 안내" : isRejectionComplete ? "거절 안내 발송 완료 (데모)" : "예약을 확정했어요"}
      </h2>
      <p id="owner-action-dialog-description" className="mt-2 text-sm leading-6 text-stone-600">
        {isDetails ? `${reservation.customerName}님 · ${reservation.storeName} · 예약 #${reservation.id}` : isEditor ? "자주 쓰는 안내 문구를 추가하거나 수정해 저장하세요."
          : isRejection ? `${reservation.customerName}님에게 안내할 문구를 선택하거나 직접 작성하세요.`
          : isRejectionComplete ? `${reservation.customerName}님에게 예약 거절 메시지를 보냈어요.`
          : `${reservation.customerName}님의 예약을 확정했어요.`}
      </p>
      {isDetails && (
        <>
          <p className={`mt-3 inline-flex rounded-full px-3 py-1 text-sm font-semibold ${dialog.reservationStatus?.tint ?? "bg-stone-100 text-stone-800"}`}>상태 · {dialog.reservationStatus?.label ?? reservation.status}</p>
          <OwnerReservationDetails reservation={reservation} />
        </>
      )}
      {isRejection && (
        <div className="mt-4 rounded-xl bg-[#fbf6f0] p-3 text-sm leading-6 text-stone-700">
          <p>고객 전화번호 <strong>{reservation.customerPhone || "등록된 번호 없음"}</strong></p>
          <p>데모 환경에서는 실제 문자를 발송하지 않아요.</p>
        </div>
      )}
      {isConfirmationComplete && (
        <dl className="mt-4 grid gap-3 rounded-xl bg-[#fbf6f0] p-4 text-sm sm:grid-cols-2">
          <div><dt className="text-stone-600">방문 일시</dt><dd className="mt-1 font-semibold">{formatReservationVisit(reservation.reservationTime)}</dd></div>
          <div><dt className="text-stone-600">방문 인원</dt><dd className="mt-1 font-semibold">{reservation.partySize}명</dd></div>
        </dl>
      )}
      {isRejectionComplete && (
        <div className="mt-4">
          <p className="whitespace-pre-wrap break-words rounded-xl bg-[#fbf6f0] p-4 text-sm leading-6 text-stone-800">{reservation.rejectionMessage}</p>
          <p className="mt-3 text-sm leading-6 text-stone-600">데모 결과예요. 실제 문자는 발송하지 않았어요.</p>
        </div>
      )}
      {isEditor && (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-stone-600">문구 {drafts.length}개</p>
          {aboveMessageLimit && <p className="text-sm text-[#a94444]">저장하려면 기존 문구 중 일부를 직접 삭제해 주세요.</p>}
          {drafts.map((draft, index) => (
            <div key={draft.id} className="rounded-xl border border-stone-200 p-3">
              <label className="block text-sm font-semibold">문구 {index + 1}
                <textarea className="owner-textarea mt-2 text-sm" rows={2} value={draft.text} disabled={busy} onChange={(event) => setDrafts((items) => items.map((item) => item.id === draft.id ? { ...item, text: event.target.value } : item))} />
              </label>
              <button type="button" aria-label={`문구 ${index + 1} 삭제`} disabled={busy} onClick={() => setDrafts((items) => items.filter((item) => item.id !== draft.id))} className="mt-1 px-2 py-1 text-sm text-[#a94444] focus-visible:outline-2 focus-visible:outline-[#a94444]">삭제</button>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <button type="button" disabled={busy || atMessageLimit} onClick={() => { const id = nextDraftId.current++; setDrafts((items) => items.length < maxRejectionMessages ? [...items, { id, text: "" }] : items); }} className={secondaryButton}>문구 추가</button>
            {atMessageLimit && <p className="text-sm text-stone-600">최대 {maxRejectionMessages}개까지 등록할 수 있어요.</p>}
          </div>
        </div>
      )}
      {isRejection && (
        <div className="mt-4">
          <label className="block text-sm font-semibold">안내 문구
            <select className={field} value={selection} disabled={busy} onChange={(event) => setSelection(event.target.value)}>
              {messages.map((message, index) => <option key={index} value={String(index)}>{message}</option>)}
              <option value="custom">직접 작성</option>
            </select>
          </label>
          {selection === "custom" ? (
            <label className="mt-3 block text-sm font-semibold">직접 작성할 문구
              <textarea className="owner-textarea mt-2 text-sm" rows={3} value={customMessage} disabled={busy} onChange={(event) => setCustomMessage(event.target.value)} />
            </label>
          ) : <p className="mt-3 whitespace-pre-wrap break-words rounded-xl bg-stone-50 p-3 text-sm leading-6 text-stone-700">{selectedMessage}</p>}
        </div>
      )}
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className={`mt-6 flex justify-end gap-2 ${isDetails ? "flex-col sm:flex-row" : "flex-wrap"}`}>
        {isDetails ? (
          <>
            {reservation.status === "PENDING" && (
              <>
                <button type="button" onClick={onConfirm} disabled={busy} className={primaryButton}>{busy ? "처리 중…" : "예약 확정"}</button>
                <button type="button" onClick={onSelectRejection} disabled={busy} className={secondaryButton}>예약 거절</button>
              </>
            )}
            <button type="button" onClick={onClose} disabled={busy} className={secondaryButton}>닫기</button>
          </>
        ) : isEditor || isRejection ? (
          <>
            <button type="button" onClick={onClose} disabled={busy} className={secondaryButton}>돌아가기</button>
            {isEditor
              ? <button type="button" disabled={busy || aboveMessageLimit || drafts.some((draft) => !draft.text.trim())} onClick={() => onSave(drafts.map((draft) => draft.text.trim()))} className={primaryButton}>{busy ? "저장 중…" : "문구 저장"}</button>
              : <button type="button" disabled={busy || !selectedMessage} onClick={() => onReject(selectedMessage)} className={primaryButton}>{busy ? "처리 중…" : "거절하기"}</button>}
          </>
        ) : <button type="button" onClick={onClose} className={primaryButton}>확인</button>}
      </div>
    </dialog>
  );
}
