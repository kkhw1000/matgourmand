import ReservationMenuSummary from "./ReservationMenuSummary";
import { CustomerNoticeHistory } from "./CustomerNoticeContent";

import { bookingEnd } from "./ownerBookingRules.js";
import { tableName } from "./tableNames.js";

const formatter = new Intl.DateTimeFormat("ko-KR", { dateStyle: "long" });
const clock = new Intl.DateTimeFormat("ko-KR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export function reservationVisitParts(row) {
  const start = new Date(row.reservationTime);
  const end = new Date(bookingEnd(row));
  return {
    date: formatter.format(start),
    startTime: clock.format(start),
    endTime: (start.toDateString() === end.toDateString() ? "" : "다음 날 ") + clock.format(end)
  };
}

export function formatReservationVisit(row) {
  const { date, startTime, endTime } = reservationVisitParts(row);
  return date + " " + startTime + "–" + endTime;
}

export function tableWarning(row, rows, now) {
  if (row.status === "CONFIRMED") {
    if (row.tableSeats && rows.some(other => other.id !== row.id && other.storeId === row.storeId &&
      ["SEATED", "CONFIRMED"].includes(other.status) && other.tableSeats === row.tableSeats &&
      other.tableNumber === row.tableNumber && Date.parse(row.reservationTime) < bookingEnd(other) &&
      Date.parse(other.reservationTime) < bookingEnd(row))) return "예약 시간 중복 · 테이블 변경 필요";
    return "";
  }
  const next = rows.find(item => item.status === "CONFIRMED" && item.storeId === row.storeId &&
    item.tableSeats === row.tableSeats && item.tableNumber === row.tableNumber &&
    Date.parse(item.reservationTime) > Date.parse(row.reservationTime) && bookingEnd(item) > now);
  const warnings = [];
  if (bookingEnd(row) <= now) warnings.push("이용 시간 초과");
  if (next && Date.parse(next.reservationTime) <= now + 15 * 60000) {
    warnings.push("다음 예약 " + clock.format(new Date(next.reservationTime)));
  }
  return warnings.join(" · ");
}

export const tableLabel = tableName;
export function reservationSourceLabel(reservation) {
  if (reservation.walkIn) return "현장 입장";
  return { PHONE: "전화", VISIT: "방문", ONLINE: "온라인" }[reservation.source] ?? "온라인";
}

export default function OwnerReservationDetails({ reservation, store }) {
  return (
    <>
      <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-stone-100 pt-5 text-sm">
        <div><dt className="text-stone-500">{reservation.walkIn ? "이용 예정 시간" : "예약 시간"}</dt><dd className="mt-1 font-semibold">{formatReservationVisit(reservation)}</dd></div>
        <div><dt className="text-stone-500">인원</dt><dd className="mt-1 font-semibold">{reservation.partySize}명</dd></div>
        <div><dt className="text-stone-500">접수 경로</dt><dd className="mt-1 font-semibold">{reservationSourceLabel(reservation)}</dd></div>
        {!reservation.walkIn && <div><dt className="text-stone-500">고객 전화번호</dt><dd className="mt-1 break-words font-semibold">{reservation.customerPhone || "미등록"}</dd></div>}
        {reservation.completedAt && <div><dt className="text-stone-500">실제 퇴점</dt><dd className="mt-1 font-semibold">{clock.format(new Date(reservation.completedAt))}</dd></div>}
      <div><dt className="text-stone-500">배정 테이블</dt><dd className="mt-1 break-words font-semibold">{tableLabel(reservation, store)}</dd></div>
      </dl>
      <ReservationMenuSummary menuItems={reservation.menuItems} />
      {!reservation.walkIn && <div className="mt-4 rounded-2xl bg-[#fbf6f0] p-4 text-sm">
        <p className="font-semibold text-stone-600">요청 사항</p>
        <p className="mt-1 whitespace-pre-wrap break-words text-stone-700">{reservation.requestNote || "요청 사항이 없습니다."}</p>
      </div>}
      <CustomerNoticeHistory notices={reservation.customerNotices} owner/>
    </>
  );
}
