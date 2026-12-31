import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import TearTicket from "./TearTicket";
import AnimatedList from "./AnimatedList";
import RubberSegment from "./RubberSegment";
import RegionCombobox from "./RegionCombobox";
import SiteHeader from "./SiteHeader";
import { apiRequest, authHeaders } from "./api";
import { getReservationDraft } from "./reservationDraft";
import { mapStore } from "./storeData";
import useOwnerReservations from "./useOwnerReservations";
import useOwnerNotifications from "./useOwnerNotifications";
import useCustomerNotifications from "./useCustomerNotifications";

const AuthPage = lazy(() => import("./AuthPage"));
const StoreDetailPage = lazy(() => import("./StoreDetailPage"));
const ReservationDialog = lazy(() => import("./ReservationDialog"));
const ReservationPage = lazy(() => import("./ReservationPage"));
const ReservationListPage = lazy(() => import("./ReservationListPage"));
const OwnerHomePage = lazy(() => import("./OwnerHomePage"));
const OwnerTables = lazy(() => import("./OwnerTables"));
const OwnerStoreSettings = lazy(() => import("./OwnerStoreSettings"));
const OwnerOnboardingPage = lazy(() => import("./StoreOnboardingPages").then(module => ({ default: module.OwnerOnboardingPage })));
const AdminOnboardingPage = lazy(() => import("./StoreOnboardingPages").then(module => ({ default: module.AdminOnboardingPage })));

const priceRanges = [
  { key: "under-20000", label: "2만원 미만", min: 0, max: 20000 },
  { key: "20000-39999", label: "2~4만원", min: 20000, max: 40000 },
  { key: "40000-59999", label: "4~6만원", min: 40000, max: 60000 },
  { key: "over-60000", label: "6만원 이상", min: 60000, max: Infinity }
];

const filters = [
  { key: "available-now", label: "예약 접수 중" }
];

const sortOptions = [
  { value: "recommended", label: "추천순" },
  { value: "price-low", label: "가격 낮은 순" },
  { value: "price-high", label: "가격 높은 순" }
];

function getRoute() {
  const route = window.location.hash.slice(1) || "/";
  return route.startsWith("/") ? route : "/";
}

function StoreAvailabilityWeek({ storeId }) {
  const [days, setDays] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const today = new Date();
    const weekday = new Intl.DateTimeFormat("ko-KR", { weekday: "short" });
    const week = Array.from({ length: 7 }, (_, index) => {
      const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + index + 1);
      const month = day.getMonth() + 1;
      const date = `${day.getFullYear()}-${String(month).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
      return { date, label: `${month}.${day.getDate()} ${weekday.format(day)}` };
    });

    Promise.all(week.map(async (day) => {
      const times = await apiRequest(
        `/api/stores/${encodeURIComponent(storeId)}/available-times?date=${day.date}&partySize=2`,
        { signal: controller.signal }
      );
      return { ...day, available: times.length > 0 };
    })).then((result) => {
      if (!controller.signal.aborted) setDays(result);
    }).catch(() => {
      if (!controller.signal.aborted) setLoadFailed(true);
    });

    return () => controller.abort();
  }, [storeId]);

  if (!days) {
    return <p className="col-span-2 text-xs text-stone-600">{loadFailed ? "예약 상태를 불러오지 못했어요." : "예약 상태 확인 중…"}</p>;
  }

  return (
    <div className="col-span-2 min-w-0 border-t border-[#987662] pt-2.5">
      <p className="mb-2 text-xs text-stone-600">예약 상태 · 2인 기준</p>
      <ul className="flex flex-wrap gap-1.5">
        {days.map(({ date, label, available }) => (
          <li
            key={date}
            className={`min-w-15 rounded-md border px-2 py-1.5 text-xs group-hover/store:border-stone-400 group-focus-visible/store:border-stone-400 ${available ? "border-stone-300 bg-white text-[#86402b] group-hover/store:bg-stone-50 group-focus-visible/store:bg-stone-50" : "border-stone-300 bg-stone-100 text-stone-600 group-hover/store:bg-stone-200 group-focus-visible/store:bg-stone-200"}`}
          >
            <time dateTime={date} className={`block border-b border-stone-300 pb-1 font-bold ${available ? "text-stone-800" : ""}`}>{label}</time>
            <span className={`flex items-center gap-1 whitespace-nowrap pt-1 ${available ? "font-semibold" : ""}`}>
              {available && <span aria-hidden="true" className="size-1.5 rounded-full bg-[#a8543b]" />}
              <span className="sr-only">예약 </span>{available ? "가능" : "불가"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function App() {
  const [route, setRoute] = useState(getRoute);
  const [pendingReservationPath, setPendingReservationPath] = useState(null);
  const loginDialogRef = useRef(null);
  const [storeRecords, setStoreRecords] = useState([]);
  const [storesLoading, setStoresLoading] = useState(true);
  const [storesError, setStoresError] = useState("");
  const [storesReloadKey, setStoresReloadKey] = useState(0);
  const [session, setSession] = useState(() => {
    try {
      const savedSession = JSON.parse(window.sessionStorage.getItem("matgourmand-session"));
      return savedSession?.accessToken?.startsWith("demo-user-") ? savedSession : null;
    } catch {
      return null;
    }
  });
  const isOwner = session?.user?.role === "OWNER";
  const isAdmin = session?.user?.role === "ADMIN";
  const ownerId = isOwner ? session.user.id : null;
  const stores = useMemo(() => storeRecords.filter((store) => store.status !== "HIDDEN").map(mapStore), [storeRecords]);
  const ownedStores = useMemo(() => {
    const store = ownerId === null ? undefined : storeRecords.find((item) => String(item.ownerId) === String(ownerId));
    return store ? [store] : [];
  }, [storeRecords, ownerId]);
  const ownerReservations = useOwnerReservations(ownedStores, session, storesLoading, storesError);
  const notifications = useOwnerNotifications(ownedStores.length ? ownerId : null, ownerReservations.notificationReservations, ownerReservations.lastSuccessfulAt);
  const customerNotifications = useCustomerNotifications(session);
  const [notificationTarget, setNotificationTarget] = useState(null);

  useEffect(() => {
    const handleHashChange = () => setRoute(getRoute());
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setStoresLoading(true);
    setStoresError("");
    apiRequest("/api/stores", { signal: controller.signal, headers: session ? authHeaders(session) : undefined })
      .then((data) => { if (!controller.signal.aborted) setStoreRecords(data); })
      .catch((error) => {
        if (error.name !== "AbortError") setStoresError(error instanceof TypeError ? "서버에 연결할 수 없습니다." : error.message);
      })
      .finally(() => { if (!controller.signal.aborted) setStoresLoading(false); });
    return () => controller.abort();
  }, [storesReloadKey, session]);

  useEffect(() => {
    function syncStores(event) {
      if (event.key !== "matgourmand-demo-v1") return;
      const before = JSON.parse(event.oldValue || "{}");
      const after = JSON.parse(event.newValue || "{}");
      if (JSON.stringify(before.approvedStores) !== JSON.stringify(after.approvedStores) || JSON.stringify(before.storeSettings) !== JSON.stringify(after.storeSettings)) {
        setStoresReloadKey(key => key + 1);
      }
    }
    window.addEventListener("storage", syncStores);
    return () => window.removeEventListener("storage", syncStores);
  }, []);

  const navigate = (path) => {
    window.location.hash = path;
    setRoute(path);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleAuthenticated = (auth) => {
    const nextSession = { accessToken: auth.accessToken, user: auth.user };
    window.sessionStorage.setItem("matgourmand-session", JSON.stringify(nextSession));
    setSession(nextSession);
    const returnTo = window.sessionStorage.getItem("matgourmand-return-to");
    window.sessionStorage.removeItem("matgourmand-return-to");
    if (auth.user?.role === "OWNER") {
      navigate(["/owner/tables", "/owner/settings", "/owner/dashboard", "/owner/onboarding"].includes(returnTo) ? returnTo : "/owner");
    } else if (auth.user?.role === "ADMIN") {
      navigate("/admin");
    } else {
      navigate(!returnTo || returnTo === "/owner" || returnTo.startsWith("/owner/") || returnTo === "/admin" ? "/" : returnTo);
    }
  };

  const handleLogout = () => {
    setNotificationTarget(null);
    window.sessionStorage.removeItem("matgourmand-session");
    setSession(null);
    if (ownerHome || adminHome) navigate("/");
  };

  const [pathname, query] = route.split("?");
  const searchParams = new URLSearchParams(query);
  const reservationPage = pathname.startsWith("/stores/") &&
    (pathname.endsWith("/reserve") || searchParams.get("reserve") === "1");
  const requestedStoreId = pathname === "/" ? searchParams.get("store") : null;
  const reservationDraftPage = ["/reservations/preview", "/reservations/payment", "/reservations/payment/demo-complete"].includes(pathname);
  const legacyOwnerRoute = pathname === "/owner/reservations";
  const ownerDashboard = pathname === "/owner/dashboard";
  const ownerTables = pathname === "/owner/tables";
  const ownerSettings = pathname === "/owner/settings";
  const ownerOnboarding = pathname === "/owner/onboarding";
  const adminHome = pathname === "/admin";
  const ownerHome = pathname === "/owner" || legacyOwnerRoute || ownerDashboard || ownerSettings || ownerTables || ownerOnboarding;
  const ownerHomeForbidden = ownerHome && Boolean(session) && !isOwner;
  const adminHomeForbidden = adminHome && Boolean(session) && !isAdmin;
  const ownerNeedsOnboarding = ownerHome && isOwner && !storesLoading && !storesError && ownedStores.length === 0;
  const loginRequired = !session && (reservationPage || reservationDraftPage || ownerHome || adminHome || Boolean(requestedStoreId));

  useEffect(() => {
    if (!loginRequired) return;
    // A hash change can be observed before the authenticated React state commits.
    const pendingSession = window.sessionStorage.getItem("matgourmand-session");
    try {
      if (JSON.parse(pendingSession)?.accessToken?.startsWith("demo-user-")) return;
    } catch {
      // Invalid stored sessions still require login.
    }
    window.sessionStorage.setItem("matgourmand-return-to", legacyOwnerRoute ? "/owner" : route);
    window.location.replace("#/login");
    setRoute("/login");
    window.scrollTo({ top: 0 });
  }, [loginRequired, legacyOwnerRoute, route]);

  useEffect(() => {
    if (!ownerHomeForbidden && !adminHomeForbidden && !(legacyOwnerRoute && isOwner)) return;
    const destination = ownerHomeForbidden || adminHomeForbidden ? "/" : "/owner";
    window.location.replace(`#${destination}`);
    setRoute(destination);
    window.scrollTo({ top: 0 });
  }, [isOwner, legacyOwnerRoute, ownerHomeForbidden, adminHomeForbidden]);

  useEffect(() => {
    if (!ownerNeedsOnboarding || ownerOnboarding) return;
    window.location.replace("#/owner/onboarding");
    setRoute("/owner/onboarding");
  }, [ownerNeedsOnboarding, ownerOnboarding]);

  useEffect(() => {
    if (pendingReservationPath) loginDialogRef.current?.showModal();
  }, [pendingReservationPath]);

  const requestReservation = (path) => {
    if (session) navigate(path);
    else setPendingReservationPath(path);
  };

  const continueToLogin = () => {
    window.sessionStorage.setItem("matgourmand-return-to", pendingReservationPath);
    loginDialogRef.current.close();
    setPendingReservationPath(null);
    navigate("/login");
  };

  const header = (
    <>
      <SiteHeader navigate={navigate} session={session} onLogout={handleLogout} ownerOnboardingOnly={ownerNeedsOnboarding} ownerSection={ownerHome && isOwner ? (ownerOnboarding || ownerNeedsOnboarding ? "onboarding" : ownerTables ? "tables" : ownerSettings ? "settings" : ownerDashboard ? "dashboard" : "reservations") : undefined} notifications={isOwner && ownedStores.length > 0 ? notifications : session?.user?.role === "CUSTOMER" ? customerNotifications : null} onOpenNotification={async item => { if (isOwner) { notifications.markRead(item.id); setNotificationTarget(item.reservationId); navigate("/owner"); } else { if (!await customerNotifications.markRead(item.id)) return false; navigate(`/reservations/${item.reservationId}`); } }} />
      {pendingReservationPath && (
        <dialog ref={loginDialogRef} onClose={() => setPendingReservationPath(null)} aria-labelledby="reservation-login-title" className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl bg-white p-6 text-stone-900 shadow-xl backdrop:bg-stone-950/50">
          <h2 id="reservation-login-title" className="text-xl font-semibold">예약하려면 로그인이 필요해요</h2>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button type="button" onClick={() => loginDialogRef.current.close()} className="rounded-full border border-stone-300 px-5 py-3 text-sm font-semibold text-stone-700 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444]">
              취소
            </button>
            <button type="button" onClick={continueToLogin} className="rounded-full bg-[#a94444] px-5 py-3 text-sm font-semibold text-white hover:bg-[#903939] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444]">
              로그인하기
            </button>
          </div>
        </dialog>
      )}
    </>
  );

  if (loginRequired || ownerHomeForbidden || adminHomeForbidden || legacyOwnerRoute) return null;

  const renderPage = (page) => (
    <Suspense fallback={
      <div className="min-h-screen bg-[#fffaf6] px-4 pt-5 text-stone-900">
        <div className="mx-auto max-w-7xl">
          {header}
          <p role="status" className="mt-12 text-center text-stone-600">화면을 불러오는 중입니다…</p>
        </div>
      </div>
    }>
      {page}
    </Suspense>
  );

  if (route === "/login" || route === "/signup") {
    const returnPath = window.sessionStorage.getItem("matgourmand-return-to")?.split("?")[0];
    return renderPage(
      <AuthPage
        key={route}
        mode={route === "/login" ? "login" : "signup"}
        navigate={navigate}
        reservationLogin={route === "/login" && Boolean(returnPath) && returnPath !== "/owner" && !returnPath.startsWith("/owner/") && returnPath !== "/admin"}
        onAuthenticated={handleAuthenticated}
        header={header}
      />
    );
  }

  if (route.startsWith("/stores/")) {
    const storeId = decodeURIComponent(pathname.slice("/stores/".length).replace(/\/reserve$/, ""));
    return renderPage(
      <StoreDetailPage
        key={route}
        storeId={storeId}
        reservationPage={reservationPage}
        requestReservation={requestReservation}
        navigate={navigate}
        header={header}
      />
    );
  }

  if (route === "/reservations") {
    return renderPage(<ReservationListPage session={session} navigate={navigate} header={header} />);
  }

  function updateStoreRecord(saved) {
    setStoreRecords(records => records.some(record => record.id === saved.id) ? records.map(record => record.id === saved.id ? saved : record) : [...records, saved]);
  }

  if (adminHome && isAdmin) {
    return renderPage(<AdminOnboardingPage key={session.user.id} session={session} header={header} onStoreChange={updateStoreRecord} />);
  }

  if ((ownerOnboarding || ownerNeedsOnboarding) && isOwner) {
    return renderPage(<OwnerOnboardingPage key={ownerId} session={session} store={ownedStores[0]} header={header} navigate={navigate} onStoreChange={updateStoreRecord} />);
  }

  if ((ownerSettings || ownerTables) && isOwner) {
    const store = ownedStores[0];
    async function saveSettings(draft, section) {
      const { thumbnail, description, address, addressDetail, hours, menu, reservationMode, autoAssignSeats } = draft;
      const changes = section === "tables" ? draft : section === "menu" ? { menu } : { thumbnail, description, address, addressDetail, hours, reservationMode, autoAssignSeats, refundPolicy: draft.refundPolicy };
      const saved = await apiRequest(`/api/stores/${store.id}/${section}`, {
        method: "PUT", headers: authHeaders(session), body: JSON.stringify(changes)
      });
      updateStoreRecord(saved);
      return saved;
    }
    return renderPage(
      <div className="min-h-screen bg-[#fffaf6] text-stone-900">
        <div className="mx-auto max-w-6xl px-4 pb-14 pt-5 sm:px-6 lg:px-8">
          {header}
          {storesLoading ? <p className="mt-6" role="status">매장 정보를 불러오는 중입니다…</p>
            : storesError ? <div className="mt-6" role="alert">{storesError} <button onClick={() => setStoresReloadKey(key => key + 1)}>다시 시도</button></div>
            : store && ownerTables ? <OwnerTables key={store.id} store={store} onSave={saveSettings} />
            : store ? <OwnerStoreSettings key={store.id} store={store} onSave={saveSettings} session={session} />
            : <p className="mt-6">등록된 매장이 없습니다.</p>}
          {store?.publicationPending && <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">이 매장은 아직 공개되지 않았습니다. <button className="font-semibold underline" onClick={() => navigate("/owner/onboarding")}>입점 관리에서 공개하기</button></div>}
        </div>
      </div>
    );
  }

  if (ownerHome && isOwner) {
    return renderPage(<OwnerHomePage
      key={ownerId}
      stores={ownedStores}
      session={session}
      loading={storesLoading}
      error={storesError}
      retry={() => setStoresReloadKey((key) => key + 1)}
      header={header}
      dashboard={ownerDashboard}
      reservationData={ownerReservations}
      notificationTarget={notificationTarget}
      onNotificationOpened={() => setNotificationTarget(null)}
    />);
  }

  if (route.startsWith("/reservations/")) {
    const reservationId = decodeURIComponent(route.slice("/reservations/".length).replace(/\/complete$/, ""));
    return renderPage(
      <ReservationPage
        reservationId={reservationId}
        isComplete={route.endsWith("/complete")}
        draft={getReservationDraft()}
        session={session}
        navigate={navigate}
        header={header}
      />
    );
  }

  return <HomePage navigate={navigate} header={header} initialStoreId={requestedStoreId} signedIn={Boolean(session)} requestReservation={requestReservation} stores={stores} loading={storesLoading} error={storesError} retry={() => setStoresReloadKey((key) => key + 1)} />;
}

function StoreTicket({ children, label, onBeforeTear, onTear }) {
  const cardRef = useRef(null);
  const [size, setSize] = useState(null);

  useLayoutEffect(() => {
    const card = cardRef.current;
    const info = card.firstElementChild;
    const measure = () => {
      const width = card.clientWidth;
      const height = card.clientHeight;
      const stubSize = width - info.offsetWidth;
      if (width && height && stubSize) {
        setSize((previous) => previous?.width === width && previous.height === height &&
          previous.stubSize === stubSize ? previous : { width, height, stubSize });
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(card);
    observer.observe(info);
    return () => observer.disconnect();
  }, []);

  return (
    <article className="discovery-store" ref={cardRef}>
      {children}
      {size && (
        <TearTicket
          {...size}
          clickToTear
          onBeforeTear={onBeforeTear}
          onTear={onTear}
          radius={16}
          holes={10}
          holeSize={4}
          notch={6}
          roughness={1.5}
          stretch={16}
          rotate={0}
          tilt={false}
          recenter={false}
          background="#f4e5d5"
          color="#743622"
          borderColor="#cba68f"
          ariaLabel={label}
          className="discovery-ticket"
          stub={<span className="discovery-ticket-label">예약하기</span>}
        />
      )}
    </article>
  );
}

function getStoreRegion(store) {
  const fields = (store.address || "").trim().split(/\s+/);
  const district = /[시군구]$/.test(fields[1] || "") ? fields.slice(0, 2).join(" ") : "";
  return { value: JSON.stringify([district, store.region]), label: store.region, district };
}

function HomePage({ navigate, header, initialStoreId, signedIn, requestReservation, stores, loading, error, retry }) {
  const initialStore = stores.find((store) => store.id === initialStoreId);
  const [regionQuery, setRegionQuery] = useState(initialStore?.region || "");
  const [selectedRegion, setSelectedRegion] = useState(initialStore?.region ? getStoreRegion(initialStore).value : "");
  const [selectedTheme, setSelectedTheme] = useState("");
  const [selectedPrice, setSelectedPrice] = useState("");
  const [selectedFilters, setSelectedFilters] = useState([]);
  const [sortBy, setSortBy] = useState("recommended");
  const [selectedStoreId, setSelectedStoreId] = useState(initialStoreId || "");
  const [showReservationModal, setShowReservationModal] = useState(false);
  const triggerRef = useRef(null);

  useEffect(() => {
    const store = stores.find((item) => item.id === initialStoreId);
    if (store) {
      setRegionQuery(store.region);
      setSelectedRegion(store.region ? getStoreRegion(store).value : "");
      setSelectedStoreId(store.id);
      setShowReservationModal(true);
    }
  }, [initialStoreId, stores]);

  const allRegions = useMemo(() => {
    const regions = new Map();
    for (const store of stores) {
      if (!store.region) continue;
      const region = getStoreRegion(store);
      if (!regions.has(region.value)) regions.set(region.value, { ...region, searchTerms: [region.label] });
      if (store.address) regions.get(region.value).searchTerms.push(store.address);
    }
    return [...regions.values()];
  }, [stores]);
  const foodThemes = useMemo(() => [...new Set(stores.map((store) => store.theme).filter(Boolean))], [stores]);

  const visibleStores = useMemo(() => {
    let result = stores.filter((store) => !selectedRegion || getStoreRegion(store).value === selectedRegion);

    if (!selectedRegion && regionQuery.trim()) {
      const query = regionQuery.trim().toLowerCase();
      result = result.filter((store) => `${store.region} ${store.address}`.toLowerCase().includes(query));
    }

    if (selectedTheme) {
      result = result.filter((store) => store.theme === selectedTheme);
    }

    if (selectedPrice) {
      const range = priceRanges.find((item) => item.key === selectedPrice);
      result = result.filter((store) => store.averagePrice != null && store.averagePrice >= range.min && store.averagePrice < range.max);
    }

    if (selectedFilters.includes("available-now")) {
      result = result.filter((store) => store.availableNow);
    }

    if (sortBy === "price-low") result = [...result].sort((a, b) => (a.averagePrice ?? Infinity) - (b.averagePrice ?? Infinity));
    if (sortBy === "price-high") result = [...result].sort((a, b) => (b.averagePrice ?? -1) - (a.averagePrice ?? -1));

    return result;
  }, [stores, regionQuery, selectedFilters, selectedPrice, selectedRegion, selectedTheme, sortBy]);

  const selectedStore = stores.find((store) => store.id === selectedStoreId) ?? null;

  const toggleFilter = (key) => {
    setSelectedFilters((prev) => {
      if (prev.includes(key)) {
        return prev.filter((item) => item !== key);
      }
      return [...prev, key];
    });
  };

  const handleSelectRegion = (region) => {
    setSelectedRegion(region?.value ?? "");
    setRegionQuery(region?.label ?? "");
  };

  const handleResetFilters = () => {
    setSelectedRegion("");
    setRegionQuery("");
    setSelectedTheme("");
    setSelectedPrice("");
    setSelectedFilters([]);
  };

  const hasVisibleStores = visibleStores.length > 0;


  return (
    <div className="discovery-home min-h-screen text-stone-900">
      <div className="mx-auto max-w-7xl px-4 pb-14 pt-4 sm:px-6 lg:px-8">
        {header}

        <main className="mt-5">
          <section aria-labelledby="discovery-title" className="discovery-search">
            <div>
              <h1 id="discovery-title" className="text-3xl font-bold tracking-tight sm:text-4xl">식당 찾기</h1>
              <p className="mt-2 text-sm text-stone-600">가고 싶은 동네를 검색해 보세요.</p>
            </div>
            <div className="min-w-0">
              <RegionCombobox
                regions={allRegions}
                query={regionQuery}
                selected={allRegions.find((region) => region.value === selectedRegion) ?? null}
                onQueryChange={(query) => {
                  setRegionQuery(query);
                  setSelectedRegion("");
                }}
                onSelect={handleSelectRegion}
              />
            </div>
          </section>

          <div className="discovery-layout">
            <section aria-labelledby="filter-title" className="discovery-filters">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="filter-title" className="text-base font-bold">검색 조건</h2>
                <button type="button" onClick={handleResetFilters} className="rounded-md px-2 py-1 text-sm font-semibold text-[#91412d] hover:bg-[#f8ede7]">초기화</button>
              </div>
              <div className="mt-4 border-t border-stone-200 pt-4">
                <p className="text-sm font-semibold text-stone-700">음식 테마</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {["전체", ...foodThemes].map((theme) => {
                    const value = theme === "전체" ? "" : theme;
                    const active = selectedTheme === value;
                    return (
                      <button key={theme} type="button" onClick={() => setSelectedTheme(value)} aria-pressed={active} className={`rounded-full px-4 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf4f4f] ${active ? "bg-[#dd6b6b] text-white" : "bg-[#fbf6f0] text-stone-700 hover:bg-[#f3e7d8]"}`}>
                        {theme}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-6 border-t border-stone-100 pt-5">
                <p className="text-sm font-semibold text-stone-700">1인 예상 가격대</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {[{ key: "", label: "전체 가격" }, ...priceRanges].map((range) => {
                    const active = selectedPrice === range.key;
                    return (
                      <button key={range.key || "all"} type="button" onClick={() => setSelectedPrice(range.key)} aria-pressed={active} className={`rounded-full px-4 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf4f4f] ${active ? "bg-[#dd6b6b] text-white" : "bg-[#fbf6f0] text-stone-700 hover:bg-[#f3e7d8]"}`}>
                        {range.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-6 border-t border-stone-100 pt-5">
                <p className="text-sm font-semibold text-stone-700">예약 상태</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {filters.map((filter) => {
                    const active = selectedFilters.includes(filter.key);
                    return (
                      <button key={filter.key} type="button" onClick={() => toggleFilter(filter.key)} aria-pressed={active} className={`rounded-full px-4 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf4f4f] ${active ? "bg-[#fff1ef] text-[#a94444] ring-1 ring-[#eab0aa]" : "bg-[#fbf6f0] text-stone-700 hover:bg-[#f3e7d8]"}`}>
                        {filter.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            <section aria-labelledby="results-title" className="min-w-0">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 id="results-title" className="text-xl font-bold tracking-tight sm:text-2xl">검색 결과</h2>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <p aria-live="polite" className="text-sm font-medium text-stone-500">
                    {visibleStores.length}개 결과
                  </p>
                  <RubberSegment
                    items={sortOptions}
                    value={sortBy}
                    onChange={setSortBy}
                    aria-label="식당 정렬"
                    className="discovery-sort"
                    trackColor="#f3e9df"
                    thumbColor="#eeb7a5"
                    textColor="#725a4e"
                    activeTextColor="#562416"
                    size="lg"
                    radius={26}
                    inset={4}
                  />
                </div>
              </div>

              {loading ? (
                <p role="status" className="mt-5 rounded-[1.6rem] bg-[#fbf6f0] px-5 py-8 text-center text-sm text-stone-600">식당을 불러오는 중입니다...</p>
              ) : error ? (
                <div role="alert" className="mt-5 rounded-[1.6rem] bg-[#fbf6f0] px-5 py-8 text-center text-sm text-stone-700">
                  <p>{error}</p>
                  <button type="button" onClick={retry} className="mt-4 rounded-full bg-[#dd6b6b] px-5 py-2.5 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf4f4f]">다시 시도</button>
                </div>
              ) : hasVisibleStores ? (
                <AnimatedList
                  className="discovery-store-list mt-4"
                  items={visibleStores}
                  ariaLabel="검색 결과 식당 목록"
                  interactiveItems
                  enableArrowNavigation={false}
                  selectOnHover={false}
                  frame={false}
                  theme="light"
                  accentColor="#873d2a"
                  width="100%"
                  maxHeight="min(68dvh, 38rem)"
                  fadeSize={24}
                  animateOnce
                  gap={12}
                  renderItem={(store) => (
                    <StoreTicket
                      key={store.id}
                      label={`${store.name} 예약하기`}
                      onBeforeTear={() => {
                        if (signedIn) return true;
                        requestReservation(`/stores/${encodeURIComponent(store.id)}/reserve`);
                        return false;
                      }}
                      onTear={() => requestReservation(`/stores/${encodeURIComponent(store.id)}/reserve`)}
                    >
                      <a
                        href={`#/stores/${encodeURIComponent(store.id)}`}
                        onClick={(event) => {
                          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                          event.preventDefault();
                          navigate(`/stores/${encodeURIComponent(store.id)}`);
                        }}
                        aria-label={`${store.name} 상세 보기`}
                        className="discovery-store-link group/store"
                      >
                        <div aria-hidden="true" className={`discovery-store-image ${store.thumbnail}`}>{store.cover && <img className="size-full object-cover" src={store.cover} alt="" />}</div>
                        <div className="min-w-0">
                          <h3 className="break-words text-base font-bold leading-tight sm:text-lg">{store.name}</h3>
                          <p className="mt-1 flex flex-wrap gap-x-2 text-sm text-stone-600">
                            <span>{store.region || store.address}</span>
                            {store.theme && <span>{store.theme}</span>}
                          </p>
                          <p className="mt-2 line-clamp-2 text-sm text-stone-600">{store.summary}</p>
                          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                            {store.averagePrice != null && (
                              <span className="font-semibold text-stone-800">1인 약 {store.averagePrice.toLocaleString("ko-KR")}원</span>
                            )}
                            <span className={store.availableNow ? "font-semibold text-[#86402b]" : "text-stone-600"}>
                              {store.availableNow ? "예약 접수 중" : "예약 접수 중지"}
                            </span>
                          </div>
                        </div>
                        <span className="col-span-2 inline-flex items-center gap-1 py-1 text-xs font-semibold text-[#86402b]">
                          상세 보기 <span aria-hidden="true">›</span>
                        </span>
                        <StoreAvailabilityWeek storeId={store.id} />
                      </a>
                    </StoreTicket>
                  )}
                />
              ) : (
                <div className="mt-5 rounded-[1.6rem] bg-[#fbf6f0] px-5 py-8 text-center text-sm text-stone-500">
                  {stores.length === 0 ? "등록된 식당이 아직 없어요." : "현재 선택한 조건에 맞는 식당이 없어요. 조건을 바꾸거나 초기화해 보세요."}
                </div>
              )}
            </section>
          </div>

          {selectedStore && showReservationModal && (
            <Suspense fallback={<p role="status" className="mt-4 text-center text-stone-600">예약 화면을 불러오는 중입니다…</p>}>
              <ReservationDialog key={selectedStore.id} selectedStore={selectedStore} open={showReservationModal} setOpen={setShowReservationModal} triggerRef={triggerRef} navigate={navigate} returnTo="/" />
            </Suspense>
          )}
        </main>
      </div>
    </div>
  );
}
