import OwnerCalendar from "./OwnerCalendar";
import OwnerWalkIn from "./OwnerWalkIn";
import { filterReservations, groupReservationsByDate } from "./ownerFilters.js";
import { arrivalInfo, availableTables, formatSeoulDate, needsTable } from "./ownerBookingRules.js";
import { tableLabel, reservationVisitParts, tableWarning } from "./OwnerReservationDetails";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { apiRequest, authHeaders } from "./api";
import AnimatedList from "./AnimatedList";
import CountUp from "./CountUp";
import FadeContent from "./FadeContent";
import OwnerDashboard from "./OwnerDashboard";
import OwnerReservationDialog from "./OwnerReservationDialog";
import useOwnerReservationActions from "./useOwnerReservationActions";
import "./OwnerReservationMotion.css";

const arrivals = {
  normal: { row: "bg-white", badge: "bg-emerald-100 text-emerald-950" },
  soon: { row: "bg-[#e2f0e6]", badge: "bg-yellow-200 text-yellow-950" },
  imminent: { row: "bg-[#cfe8d5]", badge: "bg-orange-200 text-orange-950" },
  due: { row: "bg-[#e3edf9]", badge: "bg-blue-100 text-blue-950" },
  late: { row: "bg-[#fae1dc]", badge: "bg-red-100 text-red-900" },
  check: { row: "bg-[#f5d8df]", badge: "bg-red-900 text-white" }
};
const arrivalFilters = [
  ["soon", "방문 임박", "bg-emerald-500"],
  ["late", "방문 지연", "bg-red-500"],
  ["check", "노쇼 확인 필요", "bg-red-900"]
];

const defaultFilters = { period: "전체 기간", startDate: "", endDate: "", query: "" };
const reservationTabs = [
  { status: "ALL", label: "전체", tint: "bg-stone-100 text-stone-900", active: "bg-stone-900 text-white" },
  { status: "CONFIRMED", label: "방문 예정", tint: "bg-emerald-100 text-emerald-950", active: "bg-emerald-800 text-white", row: "bg-white" },
  { status: "SEATED", label: "이용 중", tint: "bg-blue-100 text-blue-950", active: "bg-blue-800 text-white", row: "bg-[#e3edf9]" },
  { status: "COMPLETED", label: "이용 완료", tint: "bg-stone-100 text-stone-900", active: "bg-stone-800 text-white", row: "bg-[#eeece9]" },
  { status: "CANCELED", label: "취소", tint: "bg-gray-200 text-gray-900", active: "bg-gray-600 text-white", row: "bg-[#e5e0e2]" },
  { status: "NO_SHOW", label: "노쇼", tint: "bg-orange-100 text-orange-950", active: "bg-orange-800 text-white", row: "bg-[#fce4d1]" },
];

function tabFor(row, now) {
  const tab = reservationTabs.find(tab => tab.status === row.status);
  return row.status === "CONFIRMED" && row.reservationTime.slice(0, 10) < formatSeoulDate(now)
    ? { ...tab, label: "예약 확정" } : tab;
}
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

export default function OwnerHomePage({ stores, session, loading, error, retry, header, dashboard }) {
  const [walkIn, setWalkIn] = useState(false);
  const [selectedTab, setSelectedTab] = useState(0);
  const [requestedPage, setRequestedPage] = useState(1);
  const [reservations, setReservations] = useState([]);
  const [reservationsLoading, setReservationsLoading] = useState(true);
  const [reservationsError, setReservationsError] = useState("");
  const [reloadReservations, setReloadReservations] = useState(0);
  const prefersReducedMotion = useReducedMotion();
  const { busyId, actionError, dialog, openDialog, closeDialog, updateReservation } = useOwnerReservationActions(session, setReservations);
  const openerRef = useRef(null);
  const headingRef = useRef(null);
  const scrollOnPageChangeRef = useRef(false);
  const tabListRef = useRef(null);
  const indicatorRef = useRef(null);
  const mainRef = useRef(null);
  const previousSectionRef = useRef({ dashboard });

  useLayoutEffect(() => {
    const previous = previousSectionRef.current;
    if (previous.dashboard === dashboard) return;
    previousSectionRef.current = { dashboard };
    if (!dashboard) {
      setSelectedTab(0);
      setRequestedPage(1);
    }
    mainRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [dashboard]);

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
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    let boundary = Date.parse(`${formatSeoulDate(now)}T00:00:00+09:00`) + 86400000;
    for (const row of reservations) {
      if (row.status !== "CONFIRMED") continue;
      for (const minutes of [30, 10, 0, -5, -15]) {
        const time = Date.parse(row.reservationTime) - minutes * 60000;
        if (time > now) boundary = Math.min(boundary, time);
      }
    }
    const timer = setTimeout(refresh, Math.min(30000, Math.max(1, boundary - Date.now())));
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [reservations, now]);
  const [arrivalGroup, setArrivalGroup] = useState(null);
  const [waitingOnly, setWaitingOnly] = useState(false);
  const [filters, setFilters] = useState(defaultFilters);
  const filtered = waitingOnly || filters.period !== "전체 기간" || !!filters.query.trim();
  function changeFilter(changes) {
    if (changes.period) setArrivalGroup(null);
    setRequestedPage(1);
    setFilters(current => ({ ...current, ...changes }));
  }
  function resetFilters() {
    setArrivalGroup(null);
    setWaitingOnly(false);
    setSelectedTab(0);
    setFilters(defaultFilters);
    setRequestedPage(1);
  }
  const timing = new Map();
  const arrivalCounts = { soon: 0, late: 0, check: 0 };
  for (const row of reservations) {
    const info = arrivalInfo(row, now);
    if (!info) continue;
    timing.set(row.id, info);
    if (info.group) arrivalCounts[info.group]++;
  }
  function toggleArrival(group) {
    if (arrivalGroup === group) return resetFilters();
    setSelectedTab(0);
    setWaitingOnly(false);
    setRequestedPage(1);
    setFilters({ ...defaultFilters, period: "오늘" });
    setArrivalGroup(group);
  }
  const waitingCount = reservations.filter(row => needsTable(row) && row.reservationTime.slice(0, 10) >= formatSeoulDate(now)).length;
  function toggleWaiting() {
    if (waitingOnly) return resetFilters();
    resetFilters();
    setWaitingOnly(true);
  }
  const source = waitingOnly ? reservations.filter(needsTable) : arrivalGroup ? reservations.filter(row => timing.get(row.id)?.group === arrivalGroup) : reservations;
  const { visible: visibleReservations, counts } = filterReservations(source, filters, selectedStatus, now);
  const warnings = new Map(reservations.filter(row => ["SEATED", "CONFIRMED"].includes(row.status))
    .map(row => [row.id, tableWarning(row, reservations, now)]).filter(([, warning]) => warning));
  const storeFor = row => stores.find(store => String(store.id) === String(row.storeId));
  useEffect(() => {
    function refresh(event) {
      if (event.key !== "matgourmand-demo-v1") return;
      setReloadReservations(key => key + 1);
      closeDialog();
    }
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [closeDialog]);
  const isLoadingReservations = loading || (!error && stores.length > 0 && reservationsLoading);
  const reservationCount = visibleReservations.length;
  const pageCount = Math.max(1, Math.ceil(reservationCount / reservationsPerPage));
  const page = Math.min(requestedPage, pageCount);
  const pageStart = (page - 1) * reservationsPerPage;
  const dateGroups = groupReservationsByDate(visibleReservations, now);
  const groupCounts = new Map(dateGroups.map(group => [group.date, group.rows.length]));
  const pageReservations = dateGroups.flatMap(group => group.rows).slice(pageStart, pageStart + reservationsPerPage);
  const pageGroupStarts = new Map(groupReservationsByDate(pageReservations, now).map(group => [group.rows[0].id, group]));
  const hasLoadedReservations = !isLoadingReservations && !error && !reservationsError;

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
    if (index === selectedTab && !arrivalGroup && !waitingOnly) return;
    setArrivalGroup(null);
    setWaitingOnly(false);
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
              weeklyHours={stores[0]?.hours}
              capacity={stores[0]?.capacityPerSlot ?? null}
              reservations={reservations}
              loading={isLoadingReservations}
              error={error ? "매장 정보를 불러오지 못했어요." : reservationsError}
              retry={error ? retry : () => setReloadReservations((key) => key + 1)}
              hasStore={stores.length > 0}
            />
          ) : <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              {stores.length === 1 && <p className="mb-1 text-sm font-semibold text-[#974340]">{stores[0].name}</p>}
              <h1 className="text-3xl font-bold">예약 관리</h1>
            </div>
            <button type="button" aria-haspopup="dialog" disabled={!hasLoadedReservations || !stores.length}
              className="min-h-11 rounded-full bg-[#a94444] px-4 text-sm font-semibold text-white hover:bg-[#903939] disabled:opacity-50"
              onClick={() => { setNow(Date.now()); setWalkIn(true); }}>＋ 현장 손님 등록</button>
          </div>
          {walkIn && stores.length > 0 && <OwnerWalkIn stores={stores} session={session} reservations={reservations}
            now={now} onClose={() => setWalkIn(false)} onCreated={created => {
              setReservations(rows => [...rows, created].sort((a, b) => Date.parse(a.reservationTime) - Date.parse(b.reservationTime)));
              setWalkIn(false);
              resetFilters();
              openDialog(created);
            }}/>}
          {hasLoadedReservations && stores.map(store => {
            const occupied = reservations.filter(row => row.status === "SEATED" && storeFor(row) === store);
            const types = (store.tableTypes ?? []).filter(type => type.quantity > 0);
            if (!types.length) return null;
            return <details key={store.id} className="mt-5 rounded-3xl border border-stone-200 bg-white p-5">
              <summary className="cursor-pointer font-semibold">{stores.length > 1 && `${store.name} · `}현재 사용 중 <span className="text-[#a94444]">{occupied.length} / {types.reduce((sum, t) => sum + t.quantity, 0)}개</span>
                {occupied.some(row => warnings.has(row.id)) && <span className="ml-2 text-sm text-amber-900">퇴점 확인 필요</span>}
              </summary>
              <p className="mt-2 text-sm text-stone-600">현재 입장한 팀 기준입니다. 사용 중인 테이블을 선택하면 배정 변경과 퇴점 처리가 가능합니다.</p>
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {types.map(({ seats, quantity }) => Array.from({ length: quantity }, (_, index) => {
                  const row = occupied.find(item => item.tableSeats === seats && item.tableNumber === index + 1);
                  return <button key={seats + "-" + index} disabled={!row} onClick={event => { openerRef.current = event.currentTarget; openDialog(row); }}
                    className="rounded-xl bg-blue-50 p-3 text-left text-sm font-semibold text-blue-900 disabled:bg-stone-50 disabled:text-stone-600">
                    {seats}인용 {index + 1}번
                    <span className="block font-normal">{row ? "사용 중 · " + (row.walkIn ? "현장 손님 " + row.partySize + "명" : row.customerName + "님") : "비어 있음"}</span>
                    {warnings.has(row?.id) && <span className="block text-amber-900">{warnings.get(row.id)}</span>}
                  </button>;
                }))}
              </div>
            </details>;
          })}
          {!dialog && actionError && <p role="alert" className="mt-3 text-sm text-red-800">{actionError}</p>}

          <section aria-labelledby="owner-reservation-overview-title" className="mt-7">
            <h2 ref={headingRef} id="owner-reservation-overview-title" tabIndex={-1} className="mb-4 scroll-mt-5 text-xl font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444]">예약 현황</h2>
            {hasLoadedReservations && stores.length > 0 && (
              <div role="group" aria-label="오늘 방문 현황" className="mb-4">
                <p className="mb-2 text-sm font-semibold text-stone-700">오늘 방문 현황</p>
                <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
                  {arrivalFilters.map(([group, label, color]) => (
                    <button key={group} type="button" aria-pressed={arrivalGroup === group}
                      onClick={() => toggleArrival(group)}
                      className="flex min-w-0 flex-col items-center justify-between gap-2 rounded-2xl border border-[#eaded6] bg-white px-1 py-3 text-stone-800 hover:border-[#c58b80] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] aria-pressed:border-[#a94444] aria-pressed:bg-[#fff1eb] aria-pressed:ring-1 aria-pressed:ring-[#a94444] sm:flex-row sm:px-5">
                      <span className="flex items-center gap-1 text-xs font-semibold [word-break:keep-all] sm:gap-2 sm:text-sm">
                        <span aria-hidden="true" className={`hidden size-2 shrink-0 rounded-full min-[380px]:block ${color}`} />{label}
                      </span>
                      <span className="text-sm"><strong className="mr-0.5 text-xl tabular-nums">{arrivalCounts[group]}</strong>건</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {hasLoadedReservations && (waitingOnly || waitingCount > 0 || stores.some(store => store.autoAssignSeats === false)) && (
              <button type="button" aria-pressed={waitingOnly} onClick={toggleWaiting}
                className="mb-4 flex w-full items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] aria-pressed:border-[#a94444] aria-pressed:ring-1 aria-pressed:ring-[#a94444]">
                <span>테이블 배정 대기</span><span><strong className="text-lg tabular-nums">{waitingCount}</strong>건</span>
              </button>
            )}
            <div role="search" aria-label="예약 검색" className="mb-4 flex flex-wrap items-center gap-2">
              <div className="flex w-full flex-wrap gap-1.5 sm:w-auto" role="group" aria-label="방문 날짜">
                {["전체 기간", "오늘", "내일", "이번 주"].map(period => (
                  <button key={period} type="button" aria-pressed={period === filters.period} aria-label={period === "전체 기간" ? "전체 기간, 오늘부터" : undefined}
                    className="min-h-10 rounded-xl border border-stone-200 bg-white px-2.5 text-sm font-semibold text-stone-700 aria-pressed:border-[#a94444] aria-pressed:bg-[#fff1eb] aria-pressed:text-[#913838]"
                    onClick={() => changeFilter({ period, startDate: "", endDate: "" })}>{period === "전체 기간" ? "전체 기간 · 오늘부터" : period}</button>
                ))}
                <OwnerCalendar value={filters.period === "기간 선택" ? { startDate: filters.startDate, endDate: filters.endDate } : null} now={now}
                  onChange={range => changeFilter(range ? { period: "기간 선택", ...range } : { period: "전체 기간", startDate: "", endDate: "" })}/>
              </div>
              <input type="search" aria-label="예약자명, 전화번호 뒷자리 또는 예약번호 검색" placeholder="예약자명, 전화번호 뒷자리, 예약번호"
                value={filters.query} onChange={event => changeFilter({ query: event.target.value })}
                className="min-h-11 min-w-0 flex-auto rounded-xl border border-stone-300 bg-white px-3 text-sm sm:ml-auto"/>
              <button type="button" onClick={resetFilters} disabled={!filtered && !selectedTab}
                className="min-h-11 px-2 text-sm font-semibold text-[#963d3d] disabled:text-stone-400">초기화</button>
            </div>
            <div ref={tabListRef} role="tablist" aria-labelledby="owner-reservation-overview-title" className="owner-pill-nav grid grid-cols-2 gap-2 rounded-[1.4rem] bg-[#f7eee6] p-2 sm:grid-cols-3 lg:grid-cols-6">
              {reservationTabs.map(({ status, label, tint, active }, index) => {
                const count = counts[status] ?? 0;
                return (
                  <button key={status} id={`owner-reservation-tab-${status}`} type="button" role="tab" aria-label={hasLoadedReservations ? `${label} ${count}건` : label} aria-selected={index === selectedTab} aria-controls={`owner-reservation-panel-${status}`} tabIndex={index === selectedTab ? 0 : -1} onClick={() => selectTab(index)} onKeyDown={(event) => handleTabKey(event, index)} className={`owner-pill-tab flex min-h-11 flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-xl px-2 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] ${index === selectedTab ? active : tint}`}>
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
              <div key={status} id={`owner-reservation-panel-${status}`} role="tabpanel" aria-labelledby={`owner-reservation-tab-${status}`} hidden={index !== selectedTab} tabIndex={hasLoadedReservations && reservationCount > 0 ? undefined : 0} className="mt-5 min-w-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444]">
                {index === selectedTab && <>
                  {isLoadingReservations ? (
                    <p role="status" className="py-4 text-center text-sm text-stone-600">예약을 불러오는 중입니다…</p>
                  ) : error || reservationsError ? (
                    <div className="py-4 text-center">
                      <p role="alert" className="text-sm text-red-700">{error ? "매장 정보를 불러오지 못해 예약 현황을 확인할 수 없어요." : reservationsError}</p>
                      <button type="button" onClick={error ? retry : () => setReloadReservations((key) => key + 1)} className="mt-3 rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444]">다시 시도</button>
                    </div>
                  ) : !reservationCount && waitingOnly && filters.period === "전체 기간" && !filters.query.trim() ? (
                    <p role="status" className="py-4 text-center text-sm text-stone-700">테이블 배정을 기다리는 예약이 없습니다.</p>
                  ) : !reservationCount && filtered ? (
                    <p role="status" className="py-4 text-center text-sm text-stone-700">조건에 맞는 예약이 없어요. 날짜, 검색어 또는 예약 상태를 변경해 주세요.</p>
                  ) : visibleReservations.length === 0 ? (
                    stores.length > 0 && selectedStatus !== "ALL" ? (
                      <FadeContent trigger="mount" duration={0.32} blur={3}>
                        <p className="mx-auto flex w-fit max-w-full items-center gap-2.5 pt-3 text-center text-base leading-relaxed font-semibold text-[#713e39] before:h-px before:w-3 before:shrink-0 before:bg-[#d8a99c] after:h-px after:w-3 after:shrink-0 after:bg-[#d8a99c] sm:gap-4 sm:text-xl sm:before:w-5 sm:after:w-5">
                          이 상태의 예약이 없어요.
                        </p>
                      </FadeContent>
                    ) : (
                      <p className="py-4 text-center text-sm text-stone-700">
                        {stores.length === 0 ? "아직 등록된 매장이 없어 표시할 예약이 없어요." : "등록된 예약이 없어요."}
                      </p>
                    )
                  ) : (
                    <AnimatedList
                      items={pageReservations}
                      interactiveItems
                      selectOnHover={false}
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
                      gap={8}
                      radius={8}
                      className="owner-animated-reservations"
                      renderItem={(reservation, index) => {
                        const info = timing.get(reservation.id);
                        const style = arrivals[info?.key];
                        const status = tabFor(reservation, now);
                        const countdown = info?.group === "soon";
                        const visit = reservationVisitParts(reservation);
                        const group = pageGroupStarts.get(reservation.id);
                        const dateHeadingId = `owner-reservation-date-${reservation.reservationTime.slice(0, 10)}`;
                        return (
                          <>
                          {group && (
                            <div className={`mb-2 flex w-full flex-wrap items-center justify-between gap-2 px-1 ${index > 0 ? "mt-5" : ""}`}>
                              <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold text-stone-800 sm:text-base">
                                <span id={dateHeadingId}>{group.label}</span>
                                {group.tag && <span className="rounded-full bg-[#fce5e4] px-2 py-0.5 text-xs font-semibold text-[#a94444]">{group.tag}</span>}
                              </h3>
                              <span className="text-xs font-semibold text-stone-600 tabular-nums">{groupCounts.get(group.date)}건{group.rows.length !== groupCounts.get(group.date) && ` · 이 페이지 ${group.rows.length}건`}</span>
                            </div>
                          )}
                          <button type="button" aria-haspopup="dialog" aria-describedby={dateHeadingId} data-leading={index === 0 ? "" : undefined} data-trailing={index === pageReservations.length - 1 ? "" : undefined} onClick={(event) => { openerRef.current = event.currentTarget; openDialog(reservation); }} className={`owner-reservation-card flex w-full cursor-pointer flex-wrap items-start justify-between gap-2 rounded-2xl border border-[#cdbbad] px-3 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] sm:px-4 ${style?.row ?? status?.row ?? "bg-white"}`}>
                            <span className="min-w-0 max-w-full [overflow-wrap:anywhere]">
                              <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                <span className="whitespace-nowrap text-lg font-bold leading-tight text-stone-900 tabular-nums">{reservation.walkIn ? "이용 시작" : "예약 시간"} {visit.startTime} · {reservation.partySize}명</span>
                                <span className="text-xs font-medium text-stone-600">종료 {visit.endTime}</span>
                              </span>
                              <span className="mt-1 block text-sm text-stone-600">{reservation.walkIn ? "현장 손님" : reservation.customerName + "님"}{stores.length > 1 && ` · ${reservation.storeName}`} <span className="text-stone-500">#{reservation.id}</span></span>
                              {warnings.has(reservation.id) && <span className="mt-1 block text-sm font-semibold text-amber-900">{warnings.get(reservation.id)}</span>}
                            </span>
                            <span className="flex max-w-full flex-wrap items-center gap-1.5">
                              {countdown && <span className="owner-arrival-countdown inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white/70 px-2.5 py-1 font-semibold text-emerald-950">
                                <svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="10" cy="10" r="7.5"/><path d="M10 5.5v4.7l3 1.8"/></svg>
                                <span className="whitespace-nowrap text-xs">방문까지 <strong className="text-xl font-bold leading-tight tabular-nums">{info.minutes}</strong>분</span>
                              </span>}
                              {needsTable(reservation) ? <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-950">배정 대기</span> : <span className="text-sm font-semibold text-stone-700">{tableLabel(reservation)}</span>}
                              {reservation.requestNote?.trim() && <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-semibold text-indigo-950">요청사항</span>}
                              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${style?.badge ?? status?.tint ?? "bg-stone-100 text-stone-800"}`}>
                                {info?.label ?? status?.label ?? reservation.status}
                                {info && !countdown && <span className="whitespace-nowrap tabular-nums"> · {info.minutes}분 {info.key === "normal" ? "남음" : "경과"}</span>}
                              </span>
                            </span>
                          </button>
                          </>
                        );
                      }}
                    />
                  )}
                  {hasLoadedReservations && pageCount > 1 && (
                    <nav aria-label="예약 목록 페이지" className="mt-5 flex flex-wrap items-center justify-center gap-1 border-t border-[#e8d9cd] pt-5 sm:gap-2">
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
                </>}
              </div>
            ))}
          </section>
          </>}
        </main>
      </div>
      {dialog && (
        <OwnerReservationDialog
          key={[dialog.id, dialog.status, tableLabel(dialog)].join("-")}
          reservation={dialog} warning={warnings.get(dialog.id)} status={tabFor(dialog, now)} now={now}
          tables={storeFor(dialog) ? availableTables(storeFor(dialog), reservations, dialog) : []}
          busy={busyId !== null} error={actionError} onClose={closeReservationDialog} onUpdate={updateReservation}
        />
      )}
    </div>
  );
}
