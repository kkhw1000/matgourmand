import { useEffect, useState } from "react";
import { apiRequest, authHeaders } from "./api";
import reservationIllustration from "./assets/owner-reservation-illustration.png";

const reservationTabs = [
  { status: "ALL", label: "전체 예약상황" },
  { status: "PENDING", label: "예약대기" },
  { status: "CONFIRMED", label: "예약 승인" },
  { status: "REJECTED", label: "예약 거절" }
];
const dateTime = new Intl.DateTimeFormat("ko-KR", { dateStyle: "long", timeStyle: "short" });

export default function OwnerHomePage({ stores, session, loading, error, retry, navigate, header }) {
  const [selectedTab, setSelectedTab] = useState(0);
  const [reservations, setReservations] = useState([]);
  const [reservationsLoading, setReservationsLoading] = useState(true);
  const [reservationsError, setReservationsError] = useState("");
  const [reloadReservations, setReloadReservations] = useState(0);

  useEffect(() => {
    if (loading || error || stores.length === 0) return;
    const controller = new AbortController();
    setReservationsLoading(true);
    setReservationsError("");
    Promise.all(stores.map((store) => apiRequest(`/api/stores/${encodeURIComponent(store.id)}/reservations`, {
      headers: authHeaders(session),
      signal: controller.signal
    })))
      .then((lists) => {
        if (!controller.signal.aborted) {
          setReservations(lists.flat().sort((a, b) => new Date(a.reservationTime) - new Date(b.reservationTime)));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setReservationsError("예약을 불러오지 못했어요.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setReservationsLoading(false);
      });
    return () => controller.abort();
  }, [stores, session, loading, error, reloadReservations]);

  const selectedStatus = reservationTabs[selectedTab].status;
  const visibleReservations = selectedStatus === "ALL" ? reservations : reservations.filter((reservation) => reservation.status === selectedStatus);
  const isLoadingReservations = loading || (!error && stores.length > 0 && reservationsLoading);
  const reservationCount = visibleReservations.length;
  const showIllustration = !isLoadingReservations && !error && !reservationsError && reservationCount < 10;
  const rowSpacing = reservationCount <= 3
    ? "min-h-28 py-5 sm:min-h-24"
    : reservationCount >= 7 && reservationCount <= 9 ? "py-2.5" : "py-4";

  const handleTabKey = (event, index) => {
    const last = reservationTabs.length - 1;
    const tabTargets = { ArrowLeft: (index + last) % reservationTabs.length, ArrowRight: (index + 1) % reservationTabs.length, Home: 0, End: last };
    const next = tabTargets[event.key];
    if (typeof next !== "number") return;
    event.preventDefault();
    setSelectedTab(next);
    event.currentTarget.parentElement.querySelectorAll('[role="tab"]')[next].focus();
  };

  return (
    <div className="min-h-screen bg-[#fffaf6] text-stone-900">
      <div className="mx-auto max-w-6xl px-4 pb-14 pt-5 sm:px-6 lg:px-8">
        {header}
        <main className="mt-5">
          <section className="flex flex-col gap-5 rounded-[2rem] border border-[#efd8c7] bg-[linear-gradient(135deg,#fff8ef_0%,#f4dacd_100%)] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-9">
            <div>
              <h1 className="font-['Cormorant_Garamond'] text-4xl font-semibold sm:text-5xl">점주 홈</h1>
              <p className="mt-3 text-sm leading-6 text-stone-700">들어온 예약을 상태별로 확인하세요.</p>
            </div>
            <button type="button" onClick={() => navigate("/owner/reservations")} className="shrink-0 rounded-full bg-[#a94444] px-6 py-3 text-sm font-semibold text-white hover:bg-[#903939] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444]">
              예약 관리로 이동
            </button>
          </section>

          <section aria-labelledby="owner-reservation-overview-title" className="mt-7">
            <h2 id="owner-reservation-overview-title" className="mb-4 text-xl font-semibold">예약 현황</h2>
            <div role="tablist" aria-labelledby="owner-reservation-overview-title" className="grid grid-cols-2 gap-2 rounded-[1.4rem] bg-[#f7eee6] p-2 sm:grid-cols-4">
              {reservationTabs.map(({ status, label }, index) => (
                <button key={status} id={`owner-reservation-tab-${status}`} type="button" role="tab" aria-selected={index === selectedTab} aria-controls={`owner-reservation-panel-${status}`} tabIndex={index === selectedTab ? 0 : -1} onClick={() => setSelectedTab(index)} onKeyDown={(event) => handleTabKey(event, index)} className={`min-h-11 rounded-xl px-2 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] ${index === selectedTab ? "bg-[#a94444] text-white" : "text-stone-700 hover:bg-white"}`}>
                  {label}
                </button>
              ))}
            </div>
            {reservationTabs.map(({ status }, index) => (
              <div key={status} id={`owner-reservation-panel-${status}`} role="tabpanel" aria-labelledby={`owner-reservation-tab-${status}`} hidden={index !== selectedTab} tabIndex={0} className="mt-3 h-[75rem] overflow-y-auto overscroll-y-contain rounded-[1.5rem] border border-stone-100 bg-white p-5 [scrollbar-gutter:stable] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] sm:h-[53rem] sm:p-6">
                {index === selectedTab && <div className="flex h-full flex-col">
                  {isLoadingReservations ? (
                    <p role="status" className="text-sm text-stone-600">예약을 불러오는 중입니다…</p>
                  ) : error || reservationsError ? (
                    <div>
                      <p role="alert" className="text-sm text-red-700">{error ? "매장 정보를 불러오지 못해 예약 현황을 확인할 수 없어요." : reservationsError}</p>
                      <button type="button" onClick={error ? retry : () => setReloadReservations((key) => key + 1)} className="mt-3 rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444]">다시 시도</button>
                    </div>
                  ) : visibleReservations.length === 0 ? (
                    <p className="text-sm text-stone-700">
                      {stores.length === 0 ? "아직 등록된 매장이 없어 표시할 예약이 없어요." : selectedStatus === "ALL" ? "아직 들어온 예약이 없어요." : "이 상태의 예약이 없어요."}
                    </p>
                  ) : (
                    <ul className="shrink-0 divide-y divide-stone-100">
                      {visibleReservations.map((reservation) => (
                        <li key={reservation.id} className={`flex flex-wrap items-start justify-between gap-2 first:pt-0 last:pb-0 ${rowSpacing}`}>
                          <div className={reservationCount < 10 ? "min-w-0 break-words" : undefined}>
                            <p className="font-semibold">{reservation.customerName}님 · {reservation.storeName}</p>
                            <p className="mt-1 text-sm text-stone-600">{dateTime.format(new Date(reservation.reservationTime))} · {reservation.partySize}명</p>
                          </div>
                          <span className="rounded-full bg-[#fff1ef] px-3 py-1 text-xs font-semibold text-[#a94444]">
                            {reservationTabs.find((tab) => tab.status === reservation.status)?.label || (reservation.status === "CANCELED" ? "예약 취소" : reservation.status)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {showIllustration && (
                    <div className="relative mt-3 min-h-0 flex-1">
                      <img src={reservationIllustration} alt="" className="absolute inset-0 h-full w-full object-contain object-bottom" />
                    </div>
                  )}
                </div>}
              </div>
            ))}
          </section>

        </main>
      </div>
    </div>
  );
}
