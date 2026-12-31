import OwnerCalendar from "./OwnerCalendar";
import OwnerWalkIn from "./OwnerWalkIn";
import { filterReservations, groupReservationsByDate } from "./ownerFilters.js";
import { arrivalInfo, availableTables, formatSeoulDate, needsTable, needsRequestConfirmation, newReservationInfo, reservationHighlightInfo } from "./ownerBookingRules.js";
import { requestConfirmationPrefix, requestConfirmationKey, requestConfirmationStored, storeRequestConfirmation } from "./ownerRequestConfirmation.js";
import { tableLabel, reservationVisitParts, reservationSourceLabel, tableWarning } from "./OwnerReservationDetails";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import AnimatedList from "./AnimatedList";
import CountUp from "./CountUp";
import FadeContent from "./FadeContent";
import OwnerDashboard from "./OwnerDashboard";
import OwnerReservationDialog from "./OwnerReservationDialog";
import OwnerTableStatusDialog from "./OwnerTableStatusDialog";
import { tableKey } from "./tableNames.js";
import useOwnerReservationActions from "./useOwnerReservationActions";
import "./OwnerReservationMotion.css";

const arrivals = {
  normal: { row: "bg-white", badge: "bg-emerald-100 text-emerald-950" },
  soon: { row: "bg-[#e2f0e6]" },
  imminent: { row: "bg-[#cfe8d5]" },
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
  { status: "SEATED", label: "이용 중", tint: "bg-blue-100 text-blue-950", active: "bg-blue-800 text-white", row: "bg-[#e3edf9]", badge: "border border-[#6790bf] bg-white text-[#194c82]" },
  { status: "COMPLETED", label: "이용 완료", tint: "bg-stone-100 text-stone-900", active: "bg-stone-800 text-white", row: "bg-[#eeece9]", badge: "border border-[#a8a29e] bg-white text-[#57534e]" },
  { status: "CANCELED", label: "취소", tint: "bg-gray-200 text-gray-900", active: "bg-gray-600 text-white", row: "bg-[#e5e0e2]", badge: "border border-[#a38c98] bg-white text-[#62535b]" },
  { status: "NO_SHOW", label: "노쇼", tint: "bg-orange-100 text-orange-950", active: "bg-orange-800 text-white", row: "bg-[#fce4d1]", badge: "border border-[#d49b68] bg-white text-[#98480c]" },
];

function tabFor(row, now) {
  const tab = reservationTabs.find(tab => tab.status === row.status);
  return row.status === "CONFIRMED" && row.reservationTime.slice(0, 10) < formatSeoulDate(now)
    ? { ...tab, label: "예약 확정" } : tab;
}

function ReservationTableValue({ reservation, store }) {
  return needsTable(reservation)
    ? <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-950">배정 대기</span>
    : <span className="text-sm font-semibold text-stone-700 [overflow-wrap:anywhere]">{tableLabel(reservation, store)}</span>;
}

function firstRequestLine(note) {
  return note?.trim().split(/\r\n?|\n|\u2028|\u2029/, 1)[0].trim() ?? "";
}

function NewReservationBadge({ info }) {
  if (!info) return null;
  if (info.requestPending) return <span className="owner-new-reservation-badge mt-1 inline-flex rounded-full bg-[#ede2fb] px-2 py-0.5 text-xs font-semibold text-[#6735a4]">요청사항 확인 필요</span>;
  return <span className="owner-new-reservation-badge mt-1 inline-flex flex-wrap items-center gap-1 text-xs font-semibold text-[#7041a9]">
    <strong className="rounded-full bg-[#ede2fb] px-2 py-0.5 text-[#6735a4]">신규</strong>
    <span className="whitespace-nowrap">{info.minutes === 0 ? "방금 접수" : `${info.minutes}분 전 접수`}</span>
  </span>;
}

function ReservationStatusBadge({ reservation, info, status }) {
  if (info?.group === "soon") {
    return <span className="owner-arrival-countdown inline-flex items-center gap-2 rounded-xl border border-emerald-500 bg-white px-3 py-1.5 font-semibold text-emerald-950 shadow-sm">
      <svg aria-hidden="true" width="20" height="20" className="shrink-0" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="10" cy="10" r="7.5"/><path d="M10 5.5v4.7l3 1.8"/></svg>
      <span className="whitespace-nowrap text-sm">방문까지 <strong className="text-2xl font-extrabold leading-none tabular-nums">{info.minutes}</strong>분</span>
    </span>;
  }
  return <span className={`rounded-full px-3 py-1 text-xs font-semibold ${arrivals[info?.key]?.badge ?? status?.badge ?? status?.tint ?? "bg-stone-100 text-stone-800"}`}>
    {info?.label ?? status?.label ?? reservation.status}
    {info && <span className="whitespace-nowrap tabular-nums"> · {info.minutes}분 {info.key === "normal" ? "남음" : "경과"}</span>}
  </span>;
}

function ReservationGroupHeading({ group, count, headingId, spaced }) {
  return <div className={`mb-2 flex w-full flex-wrap items-center justify-between gap-2 px-1 ${spaced ? "mt-5" : ""}`}>
    <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold text-stone-800 sm:text-base">
      <span id={headingId}>{group.label}</span>
      {group.tag && <span className="rounded-full bg-[#fce5e4] px-2 py-0.5 text-xs font-semibold text-[#a94444]">{group.tag}</span>}
    </h3>
    <span className="text-xs font-semibold text-stone-600 tabular-nums">{count}건{group.rows.length !== count && ` · 이 페이지 ${group.rows.length}건`}</span>
  </div>;
}

const reservationsPerPage = 15;
const lastRefreshFormat = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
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

export default function OwnerHomePage({ stores, session, loading, error, retry, header, dashboard, reservationData, notificationTarget, onNotificationOpened }) {
  const [walkIn, setWalkIn] = useState(false);
  const [tableStoreId, setTableStoreId] = useState(null);
  const [selectedTab, setSelectedTab] = useState(0);
  const [requestedPage, setRequestedPage] = useState(1);
  const { reservations, setReservations, refreshing, reservationsError, lastSuccessfulAt, refreshReservations, beginMutation } = reservationData;
  const [confirmedRequestKeys, setConfirmedRequestKeys] = useState(() => new Set());
  const prefersReducedMotion = useReducedMotion();
  const { busyId, actionError, actionMessage, clearActionFeedback, dialog, openDialog, closeDialog, updateReservation } = useOwnerReservationActions(session, reservations, setReservations, beginMutation);
  const openerRef = useRef(null);
  const tableOpenerRef = useRef(null);
  const headingRef = useRef(null);
  const scrollOnPageChangeRef = useRef(false);
  const tabListRef = useRef(null);
  const unconfirmedFilterRef = useRef(null);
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
    } else {
      setTableStoreId(null);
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

  const selectedStatus = reservationTabs[selectedTab].status;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (lastSuccessfulAt !== null) setNow(Date.now());
  }, [lastSuccessfulAt]);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    let boundary = Date.parse(`${formatSeoulDate(now)}T00:00:00+09:00`) + 86400000;
    for (const row of reservations) {
      const received = newReservationInfo(row, now);
      if (received) boundary = Math.min(boundary, received.nextUpdateAt);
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
  const [unconfirmedOnly, setUnconfirmedOnly] = useState(false);
  const [filters, setFilters] = useState(defaultFilters);
  const filtered = waitingOnly || unconfirmedOnly || filters.period !== "전체 기간" || !!filters.query.trim();
  const defaultPeriodLabel = unconfirmedOnly || selectedStatus === "SEATED" ? "전체 기간"
    : selectedStatus === "ALL" && !waitingOnly ? "오늘부터 · 이용 중 전체" : "전체 기간 · 오늘부터";
  function changeFilter(changes) {
    if (changes.period) setArrivalGroup(null);
    setRequestedPage(1);
    setFilters(current => ({ ...current, ...changes }));
  }
  function resetFilters() {
    setArrivalGroup(null);
    setWaitingOnly(false);
    setUnconfirmedOnly(false);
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
    setUnconfirmedOnly(false);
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
  function toggleUnconfirmed() {
    if (unconfirmedOnly) return resetFilters();
    resetFilters();
    setUnconfirmedOnly(true);
  }
  const ownerId = session?.user?.id;
  const unconfirmed = new Set(reservations.filter(row => {
    if (!needsRequestConfirmation(row, now)) return false;
    const key = requestConfirmationKey(ownerId, row);
    return !!key && !confirmedRequestKeys.has(key) && !requestConfirmationStored(key);
  }));
  function confirmRequest(reservation) {
    if (!needsRequestConfirmation(reservation)) return;
    const key = requestConfirmationKey(ownerId, reservation);
    if (!key || confirmedRequestKeys.has(key) || requestConfirmationStored(key)) return;
    storeRequestConfirmation(key);
    setConfirmedRequestKeys(current => new Set(current).add(key));
  }
  function openReservationDetails(reservation) {
    confirmRequest(reservation);
    openDialog(reservation);
  }
  useEffect(() => {
    if (notificationTarget == null || dashboard) return;
    const row = reservations.find(item => item.id === notificationTarget);
    if (!row) return;
    openReservationDetails(row);
    onNotificationOpened();
  }, [notificationTarget, dashboard, reservations]);
  const source = unconfirmedOnly ? [...unconfirmed] : waitingOnly ? reservations.filter(needsTable) : arrivalGroup ? reservations.filter(row => timing.get(row.id)?.group === arrivalGroup) : reservations;
  const { visible: visibleReservations, counts } = filterReservations(source, filters, selectedStatus, now, unconfirmedOnly);
  const warnings = new Map(reservations.filter(row => ["SEATED", "CONFIRMED"].includes(row.status))
    .map(row => [row.id, tableWarning(row, reservations, now)]).filter(([, warning]) => warning));
  const storeFor = row => stores.find(store => String(store.id) === String(row.storeId));
  const tableStore = stores.find(store => store.id === tableStoreId);
  const occupiedTables = store => reservations.filter(row => row.status === "SEATED" && storeFor(row) === store);
  useEffect(() => {
    function refresh(event) {
      if (event.key?.startsWith(requestConfirmationPrefix)) {
        setConfirmedRequestKeys(current => {
          const updated = new Set(current);
          if (event.newValue === "1") updated.add(event.key);
          else updated.delete(event.key);
          return updated;
        });
        return;
      }
    }
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);
  const isLoadingReservations = loading || (!error && stores.length > 0 && refreshing && lastSuccessfulAt === null);
  const initialReservationsError = lastSuccessfulAt === null ? reservationsError : "";
  const refreshError = lastSuccessfulAt !== null ? reservationsError : "";
  const reservationCount = visibleReservations.length;
  const pageCount = Math.max(1, Math.ceil(reservationCount / reservationsPerPage));
  const page = Math.min(requestedPage, pageCount);
  const pageStart = (page - 1) * reservationsPerPage;
  const dateGroups = groupReservationsByDate(visibleReservations, now);
  const groupCounts = new Map(dateGroups.map(group => [group.date, group.rows.length]));
  const pageReservations = dateGroups.flatMap(group => group.rows).slice(pageStart, pageStart + reservationsPerPage);
  const pageGroups = groupReservationsByDate(pageReservations, now);
  const pageGroupStarts = new Map(pageGroups.map(group => [group.rows[0].id, group]));
  const hasLoadedReservations = !isLoadingReservations && !error && !initialReservationsError;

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
    if (index === selectedTab && !arrivalGroup && !waitingOnly && !unconfirmedOnly) return;
    setArrivalGroup(null);
    setWaitingOnly(false);
    setUnconfirmedOnly(false);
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
    if (!tableStore) restoreDialogFocus();
  };

  const closeTableStatus = () => {
    setTableStoreId(null);
    requestAnimationFrame(() => tableOpenerRef.current?.focus({ preventScroll: true }));
  };

  const restoreDialogFocus = () => {
    requestAnimationFrame(() => {
      const opener = openerRef.current;
      const reservationId = opener?.dataset.reservationId;
      const alternate = reservationId && Array.from(mainRef.current?.querySelectorAll("[data-reservation-id]") ?? [])
        .find(element => element.dataset.reservationId === reservationId && element.getClientRects().length);
      const target = opener?.isConnected && opener.getClientRects().length
        ? opener : alternate || (unconfirmedOnly && unconfirmedFilterRef.current) || tabListRef.current?.querySelector('[aria-selected="true"]');
      target?.focus({ preventScroll: true });
    });
  };

  return (
    <div className="min-h-screen bg-[#fffaf6] text-stone-900">
      <div className="mx-auto max-w-6xl px-4 pb-14 pt-5 sm:px-6 lg:px-8">
        {header}
        <main ref={mainRef} tabIndex={-1} className="mt-5 outline-none">
          {dashboard ? (<>
            {refreshError && <p role="alert" className="mb-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">예약 목록 새로고침에 실패했어요. 마지막 조회 결과를 표시합니다.</p>}
            <OwnerDashboard
              stores={stores}
              weeklyHours={stores[0]?.hours}
              capacity={stores[0]?.capacityPerSlot ?? null}
              reservations={reservations}
              loading={isLoadingReservations}
              error={error ? "매장 정보를 불러오지 못했어요." : initialReservationsError}
              retry={error ? retry : refreshReservations}
              hasStore={stores.length > 0}
              onOpenReservation={confirmRequest}
            />
          </>) : <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              {stores.length === 1 && <p className="mb-1 text-sm font-semibold text-[#974340]">{stores[0].name}</p>}
              <h1 className="text-3xl font-bold">예약 관리</h1>
            </div>
            <button type="button" aria-haspopup="dialog" disabled={!hasLoadedReservations || !stores.length}
              className="min-h-11 rounded-full bg-[#a94444] px-4 text-sm font-semibold text-white hover:bg-[#903939] disabled:opacity-50"
              onClick={() => { setNow(Date.now()); setWalkIn(true); }}>＋ 손님 직접 등록</button>
          </div>
          {walkIn && stores.length > 0 && <OwnerWalkIn stores={stores} session={session} reservations={reservations}
            now={now} beginMutation={beginMutation} onClose={() => setWalkIn(false)} onCreated={created => {
              setReservations(rows => [...rows, created].sort((a, b) => Date.parse(a.reservationTime) - Date.parse(b.reservationTime)));
              setWalkIn(false);
              resetFilters();
              openReservationDetails(created);
            }}/>}
          {hasLoadedReservations && stores.map(store => {
            const occupied = occupiedTables(store);
            const types = (store.tableTypes ?? []).filter(type => type.quantity > 0);
            if (!types.length) return null;
            return <button type="button" key={store.id} aria-haspopup="dialog" onClick={event => {
              tableOpenerRef.current = event.currentTarget;
              setNow(Date.now());
              setTableStoreId(store.id);
            }} className="mt-5 flex w-full items-center justify-between gap-3 rounded-3xl border border-stone-200 bg-white p-4 text-left hover:border-[#c58b80] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] sm:p-5">
              <span className="min-w-0">
                <span className="block font-semibold">{stores.length > 1 && `${store.name} · `}현재 사용 중 <span className="text-[#a94444]">{occupied.length} / {types.reduce((sum, t) => sum + t.quantity, 0)}개</span></span>
                {occupied.some(row => warnings.has(row.id)) && <span className="mt-1 block text-sm font-semibold text-amber-900">퇴점 확인 필요</span>}
              </span>
              <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-[#974340] sm:text-sm">
                테이블 현황 <svg aria-hidden="true" className="size-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="m7 5 5 5-5 5" strokeLinecap="round" strokeLinejoin="round"/></svg>
              </span>
            </button>;
          })}
          {!dialog && actionError && <p role="alert" className="mt-3 text-sm text-red-800">{actionError}</p>}

          <section aria-labelledby="owner-reservation-overview-title" className="mt-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 ref={headingRef} id="owner-reservation-overview-title" tabIndex={-1} className="scroll-mt-5 text-xl font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444]">예약 현황</h2>
              {stores.length > 0 && !error && <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="text-xs text-stone-600 tabular-nums">마지막 조회 성공 {lastSuccessfulAt === null ? "—" : <time dateTime={new Date(lastSuccessfulAt).toISOString()}>{lastRefreshFormat.format(lastSuccessfulAt)}</time>}</p>
                <button type="button" aria-label="예약 목록 새로고침" disabled={loading || refreshing} onClick={refreshReservations}
                  className="min-h-11 rounded-full border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-700 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] disabled:opacity-60">
                  {refreshing ? "조회 중…" : "새로고침"}
                </button>
              </div>}
            </div>
            {refreshError && <p role="alert" className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">예약 목록 새로고침에 실패했어요. 마지막 조회 결과를 표시합니다.</p>}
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
            {hasLoadedReservations && stores.length > 0 && (
              <button ref={unconfirmedFilterRef} type="button" data-unconfirmed-reservations-filter aria-pressed={unconfirmedOnly} onClick={toggleUnconfirmed}
                className="mb-4 flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl border border-[#d7bee9] bg-[#f3eafa] px-4 py-3 text-sm font-semibold text-[#6735a4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] aria-pressed:border-[#9263ce] aria-pressed:ring-1 aria-pressed:ring-[#9263ce]">
                <span>미확인 예약</span><span><strong className="text-lg tabular-nums">{unconfirmed.size}</strong>건</span>
              </button>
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
                  <button key={period} type="button" aria-pressed={period === filters.period}
                    className="min-h-10 rounded-xl border border-stone-200 bg-white px-2.5 text-sm font-semibold text-stone-700 aria-pressed:border-[#a94444] aria-pressed:bg-[#fff1eb] aria-pressed:text-[#913838]"
                    onClick={() => changeFilter({ period, startDate: "", endDate: "" })}>{period === "전체 기간" ? defaultPeriodLabel : period}</button>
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
                  ) : error || initialReservationsError ? (
                    <div className="py-4 text-center">
                      <p role="alert" className="text-sm text-red-700">{error ? "매장 정보를 불러오지 못해 예약 현황을 확인할 수 없어요." : initialReservationsError}</p>
                      <button type="button" onClick={error ? retry : refreshReservations} className="mt-3 rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444]">다시 시도</button>
                    </div>
                  ) : !reservationCount && unconfirmedOnly && unconfirmed.size === 0 ? (
                    <div className="py-4 text-center">
                      <p role="status" className="text-sm text-stone-700">미확인 예약이 없습니다.</p>
                      <button type="button" onClick={resetFilters} className="mt-3 rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444]">전체 예약 보기</button>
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
                    <>
                    <div className="hidden lg:block">
                      {pageGroups.map((group, index) => {
                        const headingId = `owner-reservation-table-date-${group.date}`;
                        return <section key={group.date} aria-labelledby={headingId}>
                          <ReservationGroupHeading group={group} count={groupCounts.get(group.date)} headingId={headingId} spaced={index > 0} />
                          <div className="overflow-hidden rounded-2xl border border-[#cdbbad] bg-white">
                            <table aria-labelledby={headingId} className="w-full table-fixed border-collapse text-left text-sm">
                              <thead className="bg-[#f7eee6] text-xs font-semibold text-stone-600">
                                <tr>
                                  <th scope="col" className="w-[14%] px-3 py-3">예약 시간</th>
                                  <th scope="col" className="w-[7%] px-3 py-3">인원</th>
                                  <th scope="col" className="w-[17%] px-3 py-3">예약자</th>
                                  <th scope="col" className="w-[14%] px-3 py-3">테이블</th>
                                  <th scope="col" className="w-[28%] px-3 py-3">요청사항</th>
                                  <th scope="col" className="w-[20%] px-3 py-3">상태</th>
                                </tr>
                              </thead>
                              <tbody>
                                {group.rows.map(reservation => {
                                  const info = timing.get(reservation.id);
                                  const status = tabFor(reservation, now);
                                  const visit = reservationVisitParts(reservation);
                                  const customer = reservation.walkIn ? "현장 손님" : reservation.customerName + "님";
                                  const requestLine = firstRequestLine(reservation.requestNote);
                                  const requestUnconfirmed = unconfirmed.has(reservation);
                                  const received = reservationHighlightInfo(reservation, !requestUnconfirmed, now);
                                  return <tr key={reservation.id} onClick={event => {
                                    openerRef.current = event.currentTarget.querySelector("button");
                                    openReservationDetails(reservation);
                                  }} data-unconfirmed-request={requestUnconfirmed ? "" : undefined} data-new-reservation={received ? "" : undefined} data-new-reservation-pulse={received?.pulse ? "" : undefined} className={`owner-reservation-table-row cursor-pointer border-t border-[#e8d9cd] ${arrivals[info?.key]?.row ?? status?.row ?? "bg-white"}`}>
                                    <td className="px-3 py-3">
                                      <button type="button" data-reservation-id={reservation.id} aria-haspopup="dialog" aria-label={`${customer} ${visit.startTime} 예약 상세 보기`} className="rounded text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444]">
                                        {reservation.walkIn && <span className="block text-xs font-medium text-stone-600">이용 시작</span>}
                                        <span className="block whitespace-nowrap text-lg font-bold leading-tight text-stone-900 tabular-nums">{visit.startTime}</span>
                                        <span className="block whitespace-nowrap text-xs font-medium text-stone-600">종료 {visit.endTime}</span>
                                      </button>
                                    </td>
                                    <td className="px-3 py-3 font-semibold tabular-nums">{reservation.partySize}명</td>
                                    <td className="px-3 py-3 [overflow-wrap:anywhere]">
                                      {customer}{stores.length > 1 && ` · ${reservation.storeName}`}
                                      <span className="block text-xs text-stone-500">{reservationSourceLabel(reservation)} · #{reservation.id}</span>
                                      <NewReservationBadge info={received} />
                                      {warnings.has(reservation.id) && <span className="mt-1 block text-xs font-semibold text-amber-900">{warnings.get(reservation.id)}</span>}
                                    </td>
                                    <td className="px-3 py-3"><ReservationTableValue reservation={reservation} store={storeFor(reservation)} /></td>
                                    <td className="px-3 py-3">{requestLine ? <span className="owner-request-preview block truncate text-sm font-medium text-stone-700">{requestLine}</span> : <span className="text-stone-500">—</span>}</td>
                                    <td className="px-3 py-3"><ReservationStatusBadge reservation={reservation} info={info} status={status} /></td>
                                  </tr>;
                                })}
                              </tbody>
                            </table>
                          </div>
                        </section>;
                      })}
                    </div>
                    <div className="lg:hidden">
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
                        const visit = reservationVisitParts(reservation);
                        const group = pageGroupStarts.get(reservation.id);
                        const requestLine = firstRequestLine(reservation.requestNote);
                        const requestUnconfirmed = unconfirmed.has(reservation);
                        const received = reservationHighlightInfo(reservation, !requestUnconfirmed, now);
                        const dateHeadingId = `owner-reservation-date-${reservation.reservationTime.slice(0, 10)}`;
                        return (
                          <>
                          {group && <ReservationGroupHeading group={group} count={groupCounts.get(group.date)} headingId={dateHeadingId} spaced={index > 0} />}
                          <button type="button" aria-haspopup="dialog" aria-describedby={dateHeadingId} data-reservation-id={reservation.id} data-unconfirmed-request={requestUnconfirmed ? "" : undefined} data-new-reservation={received ? "" : undefined} data-new-reservation-pulse={received?.pulse ? "" : undefined} data-leading={index === 0 ? "" : undefined} data-trailing={index === pageReservations.length - 1 ? "" : undefined} onClick={(event) => { openerRef.current = event.currentTarget; openReservationDetails(reservation); }} className={`owner-reservation-card flex w-full cursor-pointer flex-wrap items-start justify-between gap-2 rounded-2xl border border-[#cdbbad] px-3 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444] sm:px-4 ${style?.row ?? status?.row ?? "bg-white"}`}>
                            <span className="min-w-0 max-w-full [overflow-wrap:anywhere]">
                              <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                <span className="whitespace-nowrap text-lg font-bold leading-tight text-stone-900 tabular-nums">{reservation.walkIn ? "이용 시작" : "예약 시간"} {visit.startTime} · {reservation.partySize}명</span>
                                <span className="text-xs font-medium text-stone-600">종료 {visit.endTime}</span>
                              </span>
                              <span className="mt-1 block text-sm text-stone-600">{reservation.walkIn ? "현장 손님" : reservation.customerName + "님"}{stores.length > 1 && ` · ${reservation.storeName}`} <span className="text-stone-500">{reservationSourceLabel(reservation)} · #{reservation.id}</span></span>
                              <NewReservationBadge info={received} />
                              {requestLine && <span className="owner-request-preview-row mt-1.5 flex min-w-0 items-center gap-1.5 text-xs text-stone-600">
                                <svg aria-hidden="true" width="15" height="15" className="shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M13.5 3H2.5v8h2.8v2l2.7-2h5.5z"/></svg>
                                <span className="sr-only">요청사항: </span><span className="owner-request-preview min-w-0 truncate font-medium">{requestLine}</span>
                              </span>}
                              {warnings.has(reservation.id) && <span className="mt-1 block text-sm font-semibold text-amber-900">{warnings.get(reservation.id)}</span>}
                            </span>
                            <span className="flex max-w-full flex-wrap items-center gap-1.5">
                              <ReservationTableValue reservation={reservation} store={storeFor(reservation)} />
                              <ReservationStatusBadge reservation={reservation} info={info} status={status} />
                            </span>
                          </button>
                          </>
                        );
                      }}
                    />
                    </div>
                    </>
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
      {tableStore && !dashboard && <OwnerTableStatusDialog store={tableStore}
        occupied={occupiedTables(tableStore)} warnings={warnings} visible={!dialog}
        onClose={closeTableStatus} onOpenReservation={openReservationDetails} />}
      {dialog && (
        <OwnerReservationDialog
          key={[dialog.id, dialog.status, tableKey(dialog)].join("-")}
          store={storeFor(dialog)}
          reservation={dialog} warning={warnings.get(dialog.id)} status={tabFor(dialog, now)} now={now}
          tables={storeFor(dialog) ? availableTables(storeFor(dialog), reservations, dialog) : []}
          session={session} busy={busyId !== null} error={actionError} message={actionMessage} onClearFeedback={clearActionFeedback} onClose={closeReservationDialog} onUpdate={updateReservation}
        />
      )}
    </div>
  );
}
