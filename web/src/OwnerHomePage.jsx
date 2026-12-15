import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { apiRequest, authHeaders } from "./api";
import AnimatedList from "./AnimatedList";
import CountUp from "./CountUp";
import FadeContent from "./FadeContent";
import reservationIllustration from "./assets/owner-reservation-illustration.png";
import OwnerDashboard from "./OwnerDashboard";
import OwnerReservationDialog from "./OwnerReservationDialog";
import useOwnerReservationActions from "./useOwnerReservationActions";
import "./OwnerReservationMotion.css";

const reservationTabs = [
  { status: "ALL", label: "전체 예약상황", tint: "bg-stone-100 text-stone-900", active: "bg-stone-900 text-white" },
  { status: "PENDING", label: "예약대기", tint: "bg-orange-100 text-orange-950", active: "bg-orange-800 text-white" },
  { status: "CONFIRMED", label: "예약 승인", tint: "bg-emerald-100 text-emerald-950", active: "bg-emerald-800 text-white" },
  { status: "REJECTED", label: "예약 거절", tint: "bg-red-100 text-red-950", active: "bg-red-800 text-white" },
  { status: "CANCELED", label: "예약 취소", tint: "bg-gray-200 text-gray-900", active: "bg-gray-600 text-white" }
];
const dateTime = new Intl.DateTimeFormat("ko-KR", { dateStyle: "long", timeStyle: "short" });
const tabFor = (status) => reservationTabs.find((tab) => tab.status === status);
const reservationsPerPage = 15;
const paginationButtonClass = "min-h-11 min-w-11 rounded-full border px-2.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444]";
const inactivePaginationButtonClass = `${paginationButtonClass} border-stone-300 hover:bg-stone-100 disabled:cursor-default disabled:opacity-45 disabled:hover:bg-transparent`;

function getPageNumbers(page, pageCount) {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, index) => index + 1);

  const start = Math.max(2, Math.min(page - 1, pageCount - 3));
  const end = start + 2;
  const pages = [1];
  if (start > 2) pages.push("leading-ellipsis");
  pages.push(start, start + 1, end);
  if (end < pageCount - 1) pages.push("trailing-ellipsis");
  pages.push(pageCount);
  return pages;
}

export default function OwnerHomePage({ stores, session, loading, error, retry, header, dashboard, pendingOnly }) {
  const [selectedTab, setSelectedTab] = useState(pendingOnly ? 1 : 0);
  const [requestedPage, setRequestedPage] = useState(1);
  const [reservations, setReservations] = useState([]);
  const [reservationsLoading, setReservationsLoading] = useState(true);
  const [reservationsError, setReservationsError] = useState("");
  const [reloadReservations, setReloadReservations] = useState(0);
  const [notice, setNotice] = useState("");
  const prefersReducedMotion = useReducedMotion();
  const { busyId, actionError, dialog, messages, openDialog, closeDialog, updateReservation, loadMessageDialog, saveMessages } = useOwnerReservationActions(session, setReservations);
  const openerRef = useRef(null);
  const headingRef = useRef(null);
  const scrollOnPageChangeRef = useRef(false);
  const tabListRef = useRef(null);
  const indicatorRef = useRef(null);
  const mainRef = useRef(null);
  const previousSectionRef = useRef({ dashboard, pendingOnly });

  useLayoutEffect(() => {
    const previous = previousSectionRef.current;
    if (previous.dashboard === dashboard && previous.pendingOnly === pendingOnly) return;
    previousSectionRef.current = { dashboard, pendingOnly };
    if (!dashboard) {
      setSelectedTab(pendingOnly ? 1 : 0);
      setRequestedPage(1);
    }
    mainRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [dashboard, pendingOnly]);

  useLayoutEffect(() => {
    const tabList = tabListRef.current;
    const indicator = indicatorRef.current;
    const tab = tabList?.querySelector('[aria-selected="true"]');
    if (!tabList || !tab || !indicator) return;

    const moveIndicator = () => {
      indicator.style.setProperty("--owner-dot-x", `${tab.offsetLeft + tab.offsetWidth / 2 - 2}px`);
      indicator.style.setProperty("--owner-dot-y", `${tab.offsetTop + tab.offsetHeight - 6}px`);
      indicator.dataset.positioned = "";
    };
    moveIndicator();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(moveIndicator);
    observer.observe(tabList);
    observer.observe(tab);
    return () => observer.disconnect();
  }, [dashboard, selectedTab]);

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
  const pageCount = Math.max(1, Math.ceil(reservationCount / reservationsPerPage));
  const page = Math.min(requestedPage, pageCount);
  const pageStart = (page - 1) * reservationsPerPage;
  const pageReservations = visibleReservations.slice(pageStart, pageStart + reservationsPerPage);
  const counts = { ALL: reservations.length };
  for (const reservation of reservations) counts[reservation.status] = (counts[reservation.status] ?? 0) + 1;
  const hasLoadedReservations = !isLoadingReservations && !error && !reservationsError;
  const showIllustration = hasLoadedReservations && pageReservations.length < 10;
  const rowSpacing = reservationCount <= 3
    ? "min-h-28 py-5 sm:min-h-24"
    : reservationCount >= 7 && reservationCount <= 9 ? "py-2.5" : "py-4";

  useEffect(() => {
    if (hasLoadedReservations && requestedPage !== page) setRequestedPage(page);
  }, [hasLoadedReservations, requestedPage, page]);

  useLayoutEffect(() => {
    if (!scrollOnPageChangeRef.current) return;
    scrollOnPageChangeRef.current = false;
    const heading = headingRef.current;
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "start" });
  }, [page]);

  const selectTab = (index) => {
    if (index === selectedTab) return;
    setSelectedTab(index);
    setRequestedPage(1);
  };

  const changePage = (nextPage) => {
    if (nextPage === page) return;
    scrollOnPageChangeRef.current = true;
    setRequestedPage(nextPage);
  };

  const handleTabKey = (event, index) => {
    const last = reservationTabs.length - 1;
    const tabTargets = { ArrowLeft: (index + last) % reservationTabs.length, ArrowRight: (index + 1) % reservationTabs.length, Home: 0, End: last };
    const next = tabTargets[event.key];
    if (typeof next !== "number") return;
    event.preventDefault();
    selectTab(next);
    event.currentTarget.parentElement.querySelectorAll('[role="tab"]')[next].focus();
  };

  const closeReservationDialog = () => {
    if (dialog.kind === "reject") {
      openDialog("details", dialog.reservation);
      return;
    }
    closeDialog();
    restoreDialogFocus();
  };

  const restoreDialogFocus = () => {
    requestAnimationFrame(() => {
      const opener = openerRef.current;
      const target = opener?.isConnected ? opener : tabListRef.current?.querySelector('[aria-selected="true"]');
      target?.focus({ preventScroll: true });
    });
  };

  return (
    <div className="min-h-screen bg-[#fffaf6] text-stone-900">
      <div className="mx-auto max-w-6xl px-4 pb-14 pt-5 sm:px-6 lg:px-8">
        {header}
        <main ref={mainRef} tabIndex={-1} className="mt-5 outline-none">
          {dashboard ? (
            <OwnerDashboard
              capacity={stores[0]?.capacityPerSlot ?? null}
              reservations={reservations}
              loading={isLoadingReservations}
              error={error ? "매장 정보를 불러오지 못했어요." : reservationsError}
              retry={error ? retry : () => setReloadReservations((key) => key + 1)}
              hasStore={stores.length > 0}
            />
          ) : <>
          <section className="flex flex-col gap-5 rounded-[2rem] border border-[#efd8c7] bg-[linear-gradient(135deg,#fff8ef_0%,#f4dacd_100%)] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-9">
            <div>
              <h1 className="font-['Cormorant_Garamond'] text-4xl font-semibold sm:text-5xl">점주 홈</h1>
              <p className="mt-3 text-sm leading-6 text-stone-700">들어온 예약을 상태별로 확인하세요.</p>
            </div>
            <button type="button" aria-haspopup="dialog" disabled={busyId !== null} onClick={(event) => { openerRef.current = event.currentTarget; setNotice(""); loadMessageDialog("templates"); }} className="shrink-0 rounded-full bg-[#a94444] px-6 py-3 text-sm font-semibold text-white hover:bg-[#903939] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] disabled:opacity-60">
              {busyId === "templates" && !dialog ? "문구 불러오는 중…" : "거절 안내 문구 관리"}
            </button>
          </section>
          {notice && <p role="status" className="mt-3 text-sm font-semibold text-emerald-800">{notice}</p>}
          {!dialog && actionError && <p role="alert" className="mt-3 text-sm text-red-800">{actionError}</p>}

          <section aria-labelledby="owner-reservation-overview-title" className="mt-7">
            <h2 ref={headingRef} id="owner-reservation-overview-title" tabIndex={-1} className="mb-4 scroll-mt-5 text-xl font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444]">예약 현황</h2>
            <div ref={tabListRef} role="tablist" aria-labelledby="owner-reservation-overview-title" className="owner-pill-nav grid grid-cols-2 gap-2 rounded-[1.4rem] bg-[#f7eee6] p-2 sm:grid-cols-5">
              {reservationTabs.map(({ status, label, tint, active }, index) => {
                const count = counts[status] ?? 0;
                return (
                  <button key={status} id={`owner-reservation-tab-${status}`} type="button" role="tab" aria-label={hasLoadedReservations ? `${label} ${count}건` : label} aria-selected={index === selectedTab} aria-controls={`owner-reservation-panel-${status}`} tabIndex={index === selectedTab ? 0 : -1} onClick={() => selectTab(index)} onKeyDown={(event) => handleTabKey(event, index)} className={`owner-pill-tab flex min-h-11 flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-xl px-2 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] ${status === "ALL" ? "col-span-2 sm:col-span-1" : ""} ${index === selectedTab ? active : tint}`}>
                    <span className="owner-pill-tab__fill" aria-hidden="true" />
                    <span className="owner-pill-tab__label">{label}</span>
                    <span aria-hidden="true" className="whitespace-nowrap tabular-nums">
                      {hasLoadedReservations
                        ? prefersReducedMotion ? `${count}건` : <CountUp to={count} duration={0.48} trigger="load" mode="roll" suffix="건" />
                        : "–"}
                    </span>
                  </button>
                );
              })}
              <span ref={indicatorRef} aria-hidden="true" className="owner-pill-nav__dot" />
            </div>
            {reservationTabs.map(({ status }, index) => (
              <div key={status} id={`owner-reservation-panel-${status}`} role="tabpanel" aria-labelledby={`owner-reservation-tab-${status}`} hidden={index !== selectedTab} tabIndex={hasLoadedReservations && reservationCount > 0 ? undefined : 0} className="mt-3 rounded-[1.5rem] border border-stone-100 bg-white p-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] sm:p-6">
                {index === selectedTab && <>
                  {isLoadingReservations ? (
                    <p role="status" className="text-sm text-stone-600">예약을 불러오는 중입니다…</p>
                  ) : error || reservationsError ? (
                    <div>
                      <p role="alert" className="text-sm text-red-700">{error ? "매장 정보를 불러오지 못해 예약 현황을 확인할 수 없어요." : reservationsError}</p>
                      <button type="button" onClick={error ? retry : () => setReloadReservations((key) => key + 1)} className="mt-3 rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444]">다시 시도</button>
                    </div>
                  ) : visibleReservations.length === 0 ? (
                    stores.length > 0 && selectedStatus !== "ALL" ? (
                      <FadeContent trigger="mount" duration={0.32} blur={3}>
                        <p className="mx-auto flex w-fit max-w-full items-center gap-2.5 pt-3 text-center text-base leading-relaxed font-semibold text-[#713e39] before:h-px before:w-3 before:shrink-0 before:bg-[#d8a99c] after:h-px after:w-3 after:shrink-0 after:bg-[#d8a99c] sm:gap-4 sm:text-xl sm:before:w-5 sm:after:w-5">
                          이 상태의 예약이 없어요.
                        </p>
                      </FadeContent>
                    ) : (
                      <p className="text-sm text-stone-700">
                        {stores.length === 0 ? "아직 등록된 매장이 없어 표시할 예약이 없어요." : "아직 들어온 예약이 없어요."}
                      </p>
                    )
                  ) : (
                    <AnimatedList
                      items={pageReservations}
                      interactiveItems
                      ariaLabel="예약 목록"
                      enableArrowNavigation={false}
                      animation={prefersReducedMotion ? "none" : "slide"}
                      animateOnce
                      stagger={0.045}
                      showGradients={false}
                      frame={false}
                      theme="light"
                      width="100%"
                      maxHeight="none"
                      accentColor="#bc7468"
                      gap={0}
                      radius={8}
                      className="owner-animated-reservations"
                      renderItem={(reservation, index) => (
                          <button type="button" aria-haspopup="dialog" data-leading={index === 0 ? "" : undefined} data-trailing={index === pageReservations.length - 1 ? "" : undefined} onClick={(event) => { openerRef.current = event.currentTarget; openDialog("details", reservation); }} className={`flex w-full cursor-pointer flex-wrap items-start justify-between gap-2 rounded-lg text-left hover:bg-[#fff8f2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] data-[leading]:pt-0 data-[trailing]:pb-0 ${rowSpacing}`}>
                            <span className="min-w-0 max-w-full [overflow-wrap:anywhere]">
                              <span className="block font-semibold">{reservation.customerName}님 · {reservation.storeName}</span>
                              <span className="mt-1 block text-sm text-stone-600">{dateTime.format(new Date(reservation.reservationTime))} · {reservation.partySize}명</span>
                            </span>
                            <span className="flex max-w-full flex-wrap items-center gap-1.5">
                              {reservation.requestNote?.trim() && <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-semibold text-indigo-950">요청사항</span>}
                              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${tabFor(reservation.status)?.tint ?? "bg-stone-100 text-stone-800"}`}>{tabFor(reservation.status)?.label ?? reservation.status}</span>
                            </span>
                          </button>
                      )}
                    />
                  )}
                  {hasLoadedReservations && pageCount > 1 && (
                    <nav aria-label="예약 목록 페이지" className="mt-5 flex flex-wrap items-center justify-center gap-1 border-t border-stone-100 pt-5 sm:gap-2">
                      <button type="button" onClick={() => changePage(page - 1)} disabled={page === 1} className={inactivePaginationButtonClass}>이전</button>
                      {getPageNumbers(page, pageCount).map((number) => (
                        typeof number === "number" ? (
                          <button
                            key={number}
                            type="button"
                            aria-label={`${number}페이지`}
                            aria-current={page === number ? "page" : undefined}
                            onClick={() => changePage(number)}
                            className={page === number ? `${paginationButtonClass} border-[#a94444] bg-[#a94444] text-white` : inactivePaginationButtonClass}
                          >
                            {number}
                          </button>
                        ) : <span key={number} aria-hidden="true" className="px-1 text-stone-600">…</span>
                      ))}
                      <button type="button" onClick={() => changePage(page + 1)} disabled={page === pageCount} className={inactivePaginationButtonClass}>다음</button>
                      <p role="status" className="sr-only">총 {pageCount}페이지 중 {page}페이지</p>
                    </nav>
                  )}
                  {showIllustration && (
                    <img src={reservationIllustration} alt="" className="mx-auto mt-3 h-auto max-h-64 w-full object-contain sm:max-h-80" />
                  )}
                </>}
              </div>
            ))}
          </section>
          </>}
        </main>
      </div>
      {dialog && (
        <OwnerReservationDialog
          key={dialog.kind}
          dialog={dialog.reservation ? { ...dialog, reservationStatus: tabFor(dialog.reservation.status) } : dialog}
          messages={messages}
          busy={busyId !== null}
          error={actionError}
          onClose={closeReservationDialog}
          onConfirm={() => updateReservation(dialog.reservation, "confirm")}
          onSelectRejection={() => loadMessageDialog("reject", dialog.reservation)}
          onReject={(message) => updateReservation(dialog.reservation, "reject", message)}
          onSave={(drafts) => saveMessages(drafts, () => { setNotice("거절 안내 문구를 저장했어요."); restoreDialogFocus(); })}
        />
      )}
    </div>
  );
}
