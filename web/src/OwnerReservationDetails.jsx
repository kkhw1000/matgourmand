import ReservationMenuSummary from "./ReservationMenuSummary";

const formatter = new Intl.DateTimeFormat("ko-KR", { dateStyle: "long", timeStyle: "short" });
export const formatReservationVisit = (value) => formatter.format(new Date(value));

export default function OwnerReservationDetails({ reservation }) {
  return (
    <>
      <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-stone-100 pt-5 text-sm">
        <div><dt className="text-stone-500">방문 일시</dt><dd className="mt-1 font-semibold">{formatReservationVisit(reservation.reservationTime)}</dd></div>
        <div><dt className="text-stone-500">인원</dt><dd className="mt-1 font-semibold">{reservation.partySize}명</dd></div>
        <div><dt className="text-stone-500">고객 전화번호</dt><dd className="mt-1 break-words font-semibold">{reservation.customerPhone || "미등록"}</dd></div>
      </dl>
      <ReservationMenuSummary menuItems={reservation.menuItems} />
      <div className="mt-4 rounded-2xl bg-[#fbf6f0] p-4 text-sm">
        <p className="font-semibold text-stone-600">요청 사항</p>
        <p className="mt-1 whitespace-pre-wrap break-words text-stone-700">{reservation.requestNote || "요청 사항이 없습니다."}</p>
      </div>
      {reservation.rejectionMessage && (
        <div className="mt-3 rounded-2xl bg-[#fbf6f0] p-4 text-sm">
          <p className="font-semibold text-stone-600">거절 안내 문구</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-stone-700">{reservation.rejectionMessage}</p>
        </div>
      )}
    </>
  );
}
