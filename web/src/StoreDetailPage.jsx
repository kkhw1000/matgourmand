import { lazy, Suspense, useEffect, useState } from "react";
import { apiRequest } from "./api";
import { mapStore } from "./storeData";
import StoreOverview from "./StoreOverview";
import StoreNavigationButton from "./StoreNavigationButton";

const ReservationDialog = lazy(() => import("./ReservationDialog"));

export default function StoreDetailPage({ storeId, reservationPage, requestReservation, navigate, header }) {
  const [store, setStore] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const detailPath = `/stores/${encodeURIComponent(storeId)}`;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    apiRequest(`/api/stores/${encodeURIComponent(storeId)}`, { signal: controller.signal })
      .then((data) => setStore(mapStore(data)))
      .catch((requestError) => {
        if (requestError.name !== "AbortError") setError(requestError instanceof TypeError ? "서버에 연결할 수 없습니다." : requestError.message);
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [storeId, reloadKey]);

  if (loading || error) {
    return <div className="min-h-screen bg-[#fffaf6] text-stone-900"><div className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 lg:px-8">{header}<main className="mx-auto mt-16 max-w-xl rounded-[2rem] bg-white p-8 text-center shadow-sm"><p role={error ? "alert" : "status"} className="text-stone-600">{error || "식당 정보를 불러오는 중입니다..."}</p>{error && <button type="button" onClick={() => setReloadKey((key) => key + 1)} className="mt-5 rounded-full bg-[#dd6b6b] px-6 py-3 text-sm font-semibold text-white">다시 시도</button>}</main></div></div>;
  }
  if (!store) {
    return (
      <div className="min-h-screen bg-[#fffaf6] text-stone-900">
        <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 lg:px-8">
          {header}
          <main className="mx-auto mt-16 max-w-xl rounded-[2rem] border border-stone-100 bg-white p-8 text-center shadow-sm">
            <p className="font-['Cormorant_Garamond'] text-6xl text-[#dd6b6b]">404</p>
            <h1 className="mt-3 text-2xl font-semibold">식당을 찾을 수 없어요</h1>
            <p className="mt-3 text-sm text-stone-500">목록에서 다른 식당을 선택해 주세요.</p>
            <button type="button" onClick={() => navigate("/")} className="mt-7 rounded-full bg-[#dd6b6b] px-6 py-3 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf4f4f]">
              식당 목록으로
            </button>
          </main>
        </div>
      </div>
    );
  }

  if (reservationPage) {
    return (
      <div className="min-h-screen bg-[#fffaf6] text-stone-900">
        <div className="mx-auto max-w-7xl px-4 pb-14 pt-5 sm:px-6 lg:px-8">
          {header}
          <main className="mx-auto mt-5 max-w-5xl">
            <nav aria-label="식당 페이지 이동" className="flex flex-wrap gap-2">
              <StoreNavigationButton onClick={() => navigate("/")}>
                ← 식당 목록
              </StoreNavigationButton>
              <StoreNavigationButton onClick={() => navigate(detailPath)}>
                ← 식당 상세
              </StoreNavigationButton>
            </nav>
            {store.availableNow ? (
              <Suspense fallback={<p role="status" className="mt-5 text-stone-600">예약 화면을 불러오는 중입니다…</p>}>
                <ReservationDialog page selectedStore={store} navigate={navigate} returnTo={detailPath} />
              </Suspense>
            ) : (
              <section className="mt-5 rounded-[2rem] border border-stone-100 bg-white p-6">
                <h1 className="text-2xl font-semibold">{store.name} 예약하기</h1>
                <p className="mt-3 text-stone-600">현재 예약을 받지 않는 식당입니다.</p>
              </section>
            )}
          </main>
        </div>
      </div>
    );
  }

  return <StoreOverview store={store} detailPath={detailPath} requestReservation={requestReservation} navigate={navigate} header={header} />;
}
