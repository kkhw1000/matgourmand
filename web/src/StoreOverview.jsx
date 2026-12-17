import { useEffect, useRef, useState } from "react";
import FadeContent from "./FadeContent";
import MenuThumbnail from "./MenuThumbnail";
import { reservationMode } from "./reservationMode";
import StoreNavigationButton from "./StoreNavigationButton";
import { apiRequest } from "./api";

const tabs = ["홈", "메뉴", "리뷰"];
const weekdays = {
  MONDAY: "월", TUESDAY: "화", WEDNESDAY: "수", THURSDAY: "목",
  FRIDAY: "금", SATURDAY: "토", SUNDAY: "일"
};
const cardClass = "rounded-[1.4rem] border border-[#ebdfd5] bg-[#fffdfb] p-5 sm:p-6";
const headingClass = "text-xl font-bold tracking-tight";

function StoreMenu({ items }) {
  const [category, setCategory] = useState("전체");
  const categories = ["전체", ...new Set(items.map(item => item.category))];
  const filtered = category === "전체" ? items : items.filter(item => item.category === category);
  if (!items.length) return <p className="mt-2 text-sm text-[#695951]">공개된 메뉴 정보가 없어요.</p>;

  return <>
    {categories.length > 2 && <div role="group" aria-label="메뉴 카테고리" className="mt-4 flex flex-wrap gap-2">
      {categories.map(name => (
        <button key={name} type="button" aria-pressed={category === name} onClick={() => setCategory(name)}
          className="rounded-full border border-[#ebdfd5] bg-white px-4 py-2 text-sm font-semibold text-stone-700 aria-pressed:border-[#993f3b] aria-pressed:bg-[#993f3b] aria-pressed:text-white">
          {name}
        </button>
      ))}
    </div>}
    <ul className="mt-3 divide-y divide-stone-200">
      {filtered.map(item => (
        <li className="flex items-center gap-3 py-4" key={item.id}>
          <MenuThumbnail item={item} />
          <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold">{item.name}</h3>
              <span className="text-xs text-stone-500">{item.category}</span>
              {item.soldOut && <span className="rounded-full bg-stone-700 px-2 py-1 text-xs font-bold text-white">품절</span>}
            </div>
            {item.description && <p className="mt-1 text-sm text-[#695951]">{item.description}</p>}
            <p className="mt-1 font-semibold">{item.price.toLocaleString("ko-KR")}원</p>
          </div>
        </li>
      ))}
    </ul>
  </>;
}

function BusinessHours({ detailPath }) {
  const [hours, setHours] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest(`/api${detailPath}/business-hours`, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setHours(data ?? []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [detailPath, attempt]);

  if (error) {
    return <div><p role="alert">영업시간을 불러오지 못했어요.</p><button type="button" className="mt-2 min-h-11 text-sm font-bold text-[#993f3b] underline" onClick={() => { setError(false); setAttempt((count) => count + 1); }}>다시 시도</button></div>;
  }
  if (hours === null) return <p role="status">영업시간을 불러오는 중이에요.</p>;
  if (!hours.length) return <p>등록된 영업시간이 없어요.</p>;

  return <ul className="grid gap-1">{hours.map(({ dayOfWeek, closed, openTime, closeTime, breakStart, breakEnd }) => (
    <li className="flex flex-wrap gap-x-3" key={dayOfWeek}>
      <span className="font-semibold">{weekdays[dayOfWeek] ?? dayOfWeek}</span>
      <span>{closed ? "휴무" : `${openTime.slice(0, 5)}–${closeTime.slice(0, 5)}`}</span>
      {!closed && breakStart && <span>휴게 {breakStart}–{breakEnd}</span>}
    </li>
  ))}</ul>;
}

export default function StoreOverview({ store, detailPath, requestReservation, navigate, header }) {
  const [activeTab, setActiveTab] = useState(0);
  const tabButtons = useRef([]);
  const price = store.averagePrice == null ? "" : `1인 약 ${store.averagePrice.toLocaleString("ko-KR")}원`;

  function selectTab(index) {
    setActiveTab(index);
    tabButtons.current[index]?.focus();
  }

  function handleTabKey(event, index) {
    const next = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectTab(next);
  }

  return (
    <div className="min-h-screen bg-[#fbf7f2] text-[#302622]">
      <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 lg:px-8">
        {header}
        <main className="mx-auto max-w-[1120px] pb-32 lg:pb-14">
          <nav aria-label="식당 페이지 이동" className="my-3">
            <StoreNavigationButton onClick={() => navigate("/")}>
              ← 식당 목록
            </StoreNavigationButton>
          </nav>

          <div aria-hidden="true" className={`relative h-36 overflow-hidden rounded-[1.4rem] sm:h-52 lg:h-64 ${store.thumbnail}`}>
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(255,251,240,0.75),transparent_65%)]" />
            <div className="absolute -right-12 -bottom-32 size-80 rounded-full border border-white/45 sm:right-10" />
            <div className="absolute -right-32 -bottom-44 size-112 rounded-full border border-white/45 sm:-right-5" />
            {store.cover && <img className="absolute inset-0 size-full object-cover" src={store.cover} alt="" />}
          </div>

          <div className="mt-5 grid items-start gap-6 lg:mt-7 lg:grid-cols-[minmax(0,1fr)_310px] lg:gap-8">
            <div className="min-w-0">
              <section aria-labelledby="store-name" className="pb-4">
                {(store.region || store.theme) && <p className="text-sm font-bold text-[#993f3b]">{[store.region, store.theme].filter(Boolean).join(" · ")}</p>}
                <h1 id="store-name" className="mt-1 text-3xl font-bold tracking-tight [overflow-wrap:anywhere] sm:text-5xl">{store.name}</h1>
                {store.description && <p className="mt-2 text-base text-[#695951]">{store.description}</p>}
                {price && <p className="mt-3 text-sm text-[#695951]">{price}</p>}
              </section>

              <div role="tablist" aria-label="매장 상세 메뉴" className="mb-4 grid grid-cols-3 border-b border-[#ebdfd5]">
                {tabs.map((name, index) => (
                  <button key={name} ref={(element) => { tabButtons.current[index] = element; }}
                    type="button" role="tab" id={`store-tab-${index}`}
                    aria-controls={`store-panel-${index}`} aria-selected={activeTab === index} tabIndex={activeTab === index ? 0 : -1}
                    onClick={() => setActiveTab(index)} onKeyDown={(event) => handleTabKey(event, index)}
                    className="min-h-12 border-b-[3px] border-transparent text-sm font-semibold text-[#695951] aria-selected:border-[#993f3b] aria-selected:text-[#993f3b] focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[#993f3b] sm:text-base">
                    {name}
                  </button>
                ))}
              </div>

              {tabs.map((name, index) => (
                <div key={name} role="tabpanel" id={`store-panel-${index}`} aria-labelledby={`store-tab-${index}`}
                  tabIndex={activeTab === index ? 0 : -1} hidden={activeTab !== index}
                  className="rounded-[1.4rem] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#993f3b]">
                  {activeTab === index && <FadeContent trigger="mount" duration={0.24} initialOpacity={0.65}>
                    {index === 0 && <div className="grid gap-3">
                      <section className={cardClass}>
                        <h2 className={headingClass}>매장 소개</h2>
                        <p className="mt-2 text-sm leading-7 text-[#695951]">{store.description || "등록된 매장 소개가 없어요."}</p>
                      </section>
                      <section className={cardClass}>
                        <h2 className={headingClass}>매장정보</h2>
                        <dl className="mt-4 grid grid-cols-[5rem_minmax(0,1fr)] gap-x-2 gap-y-4 text-sm">
                          <dt className="font-bold">주소</dt><dd className="text-[#695951] [overflow-wrap:anywhere]">{store.address || "등록된 주소가 없어요."}</dd>
                          {store.phone && <><dt className="font-bold">전화번호</dt><dd><a href={`tel:${store.phone}`} className="text-[#993f3b] underline underline-offset-4">{store.phone}</a></dd></>}
                          <dt className="font-bold">영업시간</dt><dd className="text-[#695951]"><BusinessHours detailPath={detailPath} /></dd>
                        </dl>
                      </section>
                    </div>}
                    {index === 1 && <section className={cardClass}>
                      <h2 className={headingClass}>메뉴</h2>
                      <StoreMenu items={store.menu} />
                    </section>}
                    {index === 2 && <section className={cardClass}>
                      <h2 className={headingClass}>방문 리뷰</h2>
                      <p className="mt-2 text-sm text-[#695951]">공개된 방문 리뷰가 없어요.</p>
                    </section>}
                  </FadeContent>}
                </div>
              ))}
            </div>

            <aside aria-label="예약" className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 rounded-t-2xl border border-[#ebdfd5] bg-[#fffaf5] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-sm lg:sticky lg:top-5 lg:block lg:rounded-[1.4rem] lg:p-6">
              <div className="min-w-0">
                <h2 className="text-sm font-bold lg:text-xl">{reservationMode(store).label}</h2>
                <p className="mt-1 text-xs leading-relaxed text-[#695951] lg:text-sm">
                  {store.availableNow ? reservationMode(store).description : "현재 예약을 받지 않는 식당이에요."}
                </p>
              </div>
              <button type="button" disabled={!store.availableNow} onClick={() => requestReservation(`${detailPath}/reserve`)}
                className="min-h-12 min-w-24 flex-1 rounded-xl bg-[#993f3b] px-3 py-2 text-sm font-bold text-white hover:bg-[#7e302d] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#993f3b] disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-600 lg:mt-5 lg:w-full">
                예약하기 <span aria-hidden="true">→</span>
              </button>
            </aside>
          </div>
        </main>
      </div>
    </div>
  );
}
