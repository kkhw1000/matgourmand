import { useLayoutEffect, useRef } from "react";
import { reservationVisitParts } from "./OwnerReservationDetails";
import { tableKey, tableName } from "./tableNames.js";

function TableIcon({ seats }) {
  return <svg aria-hidden="true" viewBox="0 0 64 48" fill="none" className="h-11 w-14 shrink-0" stroke="currentColor" strokeWidth="1.6">
    <rect x="12" y="12" width="40" height="24" rx="6" fill="currentColor" fillOpacity=".11"/>
    {seats < 6 ? <>
      <rect x="25" y="39" width="14" height="5" rx="2" fill="currentColor" stroke="none"/>
      {seats >= 2 && <rect x="25" y="4" width="14" height="5" rx="2" fill="currentColor" stroke="none"/>}
    </> : <>
      {[16, 36].map(x => <g key={x}>
        <rect x={x} y="4" width="12" height="5" rx="2" fill="currentColor" stroke="none"/>
        <rect x={x} y="39" width="12" height="5" rx="2" fill="currentColor" stroke="none"/>
      </g>)}
    </>}
    {seats >= 3 && <rect x="4" y="17" width="5" height="14" rx="2" fill="currentColor" stroke="none"/>}
    {seats >= 4 && <rect x="55" y="17" width="5" height="14" rx="2" fill="currentColor" stroke="none"/>}
    {seats > 6 && <text x="32" y="28" textAnchor="middle" fill="currentColor" stroke="none" fontSize="13" fontWeight="600">{seats}</text>}
  </svg>;
}

function TableTile({ table, store, reservation, warning, onSelect }) {
  const label = tableName(table, store);
  const customer = reservation && (reservation.walkIn ? "현장 손님" : reservation.customerName + "님");
  const status = reservation ? "사용 중" : "비어 있음";
  const shortStatus = warning ? warning.includes("이용 시간 초과") ? "이용 시간 초과" : "다음 예약 임박" : status;
  const { startTime, endTime } = reservation ? reservationVisitParts(reservation) : {};
  const tint = reservation ? warning
    ? "border-amber-200 bg-amber-50 text-amber-900 hover:border-amber-500"
    : "border-blue-200 bg-blue-50 text-blue-900 hover:border-blue-500"
    : "border-stone-200 bg-stone-50 text-stone-600 hover:border-stone-400";
  return (
    <button type="button" data-table-key={tableKey(table)} aria-disabled={!reservation || undefined}
      aria-label={[label, customer, reservation && reservation.partySize + "명", status, warning, reservation && (startTime + " ~ " + endTime)].filter(Boolean).join(" · ")}
      aria-haspopup={reservation ? "dialog" : undefined}
      onClick={reservation ? event => onSelect(event, reservation) : undefined}
      className={`group/tile relative flex min-h-28 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] ${tint} ${reservation ? "cursor-pointer" : ""}`}>
      <TableIcon seats={table.tableSeats} />
      <span className="max-w-full text-xs font-semibold leading-tight [overflow-wrap:anywhere] sm:text-sm">{label}</span>
      <span className="text-xs font-medium">{shortStatus}</span>
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-10 hidden min-h-full w-full flex-col justify-center gap-1 rounded-xl bg-stone-900 px-2.5 py-3 text-left text-xs font-normal text-white shadow-lg [overflow-wrap:anywhere] group-hover/tile:flex group-focus-visible/tile:flex">
        <strong className="font-semibold">{label}</strong>
        {reservation && <span>{customer} · {reservation.partySize}명</span>}
        <span>{status}</span>
        {reservation && <span>{startTime} ~ {endTime}</span>}
        {warning && <span className="font-semibold text-amber-200">{warning}</span>}
      </span>
    </button>
  );
}

export default function OwnerTableStatusDialog({ store, occupied, warnings, visible, onClose, onOpenReservation }) {
  const modal = useRef(null);
  const selectedTile = useRef(null);
  const types = (store.tableTypes ?? []).filter(type => type.quantity > 0);
  const count = types.reduce((total, row) => total + row.quantity, 0);

  useLayoutEffect(() => {
    const dialog = modal.current;
    if (!visible) {
      if (dialog.open) dialog.close();
      return;
    }
    if (!dialog.open) dialog.showModal();
    if (selectedTile.current) {
      const button = dialog.querySelector(`[data-table-key="${selectedTile.current}"]`);
      button?.focus({ preventScroll: true });
    }
  }, [visible]);

  function selectTable(event, reservation) {
    selectedTile.current = event.currentTarget.dataset.tableKey;
    modal.current.close();
    onOpenReservation(reservation);
  }

  return (
    <dialog ref={modal} aria-labelledby="table-status-title"
      onCancel={event => { event.preventDefault(); onClose(); }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] max-w-4xl overflow-y-auto rounded-3xl bg-white p-4 text-stone-900 shadow-xl backdrop:bg-stone-950/60 sm:p-6">
      <header className="sticky -top-4 z-20 -mx-4 -mt-4 border-b border-stone-100 bg-white px-4 pb-4 pt-4 sm:-top-6 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#974340]">{store.name}</p>
            <h2 id="table-status-title" className="mt-1 text-xl font-bold sm:text-2xl">테이블 현황</h2>
            <p className="mt-1 text-sm text-stone-600">현재 사용 중 <strong className="text-[#974340]">{occupied.length} / {count}개</strong></p>
          </div>
          <button type="button" onClick={onClose} autoFocus className="min-h-11 shrink-0 rounded-full border border-stone-300 bg-white px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444]">닫기</button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-stone-600 sm:text-sm">
          <span className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full bg-stone-300"/>비어 있음</span>
          <span className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full bg-blue-500"/>사용 중</span>
          <span className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full bg-amber-500"/>확인 필요</span>
        </div>
        <p className="mt-2 text-xs text-stone-500">사용 중인 테이블을 선택하여 고객 정보, 배정 변경, 퇴점 처리를 확인하세요.</p>
      </header>
      <div className="mt-3 space-y-3 pb-3">
        {types.map(({ seats, quantity }) => {
          const rows = occupied.filter(row => row.tableSeats === seats);
          return <details key={seats} open className="group rounded-2xl border border-stone-200 bg-white">
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-3 marker:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] sm:px-4 [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2 font-semibold">
                <svg aria-hidden="true" className="size-4 shrink-0 text-stone-500 transition-transform group-open:rotate-90" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m7 5 5 5-5 5" strokeLinecap="round" strokeLinejoin="round"/></svg>
                {seats}인용 테이블
              </span>
              <span className="text-xs text-stone-600 sm:text-sm"><strong className="text-[#974340]">{rows.length} / {quantity}개</strong> 사용 중</span>
            </summary>
            <div className="grid grid-cols-2 gap-2 border-t border-stone-100 p-3 min-[450px]:grid-cols-3 sm:grid-cols-4 lg:grid-cols-5">
              {Array.from({ length: quantity }, (_, index) => {
                const table = { tableSeats: seats, tableNumber: index + 1 };
                const row = rows.find(item => item.tableNumber === table.tableNumber);
                return <TableTile key={tableKey(table)} table={table} store={store}
                  reservation={row} warning={warnings.get(row?.id)} onSelect={selectTable} />;
              })}
            </div>
          </details>;
        })}
      </div>
    </dialog>
  );
}
