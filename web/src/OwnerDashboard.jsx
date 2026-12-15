import "./OwnerService.css";
import { useEffect, useRef, useState } from "react";
import { dashboardDate, getOwnerDashboardReservations } from "./ownerDashboardReservations";

const card = "min-w-0 rounded-[1.5rem] border border-[#efe2d8] bg-white p-5 sm:p-6";
const quiet = "text-sm leading-6 text-stone-600";

export default function OwnerDashboard({ reservations, loading, error, retry, hasStore, capacity }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const refresh = () => setNow(new Date());
    const interval = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  const [hour, setHour] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const [detail, setDetail] = useState(null);
  const dialog = useRef(null);
  const opener = useRef(null);
  const listHeading = useRef(null);
  useEffect(() => {
    if (detail) dialog.current?.showModal();
  }, [detail]);
  const data = getOwnerDashboardReservations(reservations, now);
  const { approvedTeams, approvedPeople, summary, hourlyPeople, upcoming, todayReservations } = data;
  const current = clock.format(now);
  const [hh, mm] = current.split(":").map(Number);
  const rows = hour === null ? upcoming : todayReservations.filter(({time}) => hourOf(time) === hour);
  const people = new Map(hourlyPeople.map(([h,n]) => [Number(h),n]));
  const first = Math.min(11,...people.keys());
  const last = Math.max(21,...people.keys());
  const hours = Array.from({length:last-first+1}, (_, i) => first+i);
  const peak = Math.max(0,...people.values());
  const peakHours = hours.filter(h => peak > 0 && people.get(h) === peak);
  const [activeKey, setActiveKey] = useState(null);
  const [hoverKey, setHoverKey] = useState(null);
  const highlight = hoverKey ?? activeKey;
  const position = Math.min(100, Math.max(0, (hh-first+mm/60)*100/hours.length));
  const metrics = [
    ["오늘 방문 팀", approvedTeams, "팀"],
    ["오늘 방문 인원", approvedPeople, "명"],
    ["매장 최대 수용 인원", capacity, "명"],
  ];

  function selectHour(value) {
    setHour(value);
    setExpanded(false);
  }

  return (
    <div className="owner-service">
      <header><div><small>맛구르망　 /　 {dashboardDate.format(now)}</small><h1>운영 대시보드</h1></div></header>
      {loading ? (
        <p role="status" className={`${card} ${quiet} mt-5`}>예약을 불러오는 중입니다…</p>
      ) : error ? (
        <div className={`${card} mt-5`}>
          <p role="alert" className="text-sm text-red-800">{error}</p>
          <button type="button" onClick={retry} className="mt-3 rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a94444]">다시 시도</button>
        </div>
      ) : !hasStore ? (
        <p className={`${card} ${quiet} mt-5`}>아직 등록된 매장이 없어 표시할 예약이 없어요.</p>
      ) : (
        <>
          <article>
            {metrics.map(([title,value,unit],i) => (
              <section key={title}>
                <div>{title}<strong>{value == null ? "미설정" : <><Counter value={value}/>{unit}</>}</strong></div>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icons[i]}/></svg>
              </section>
            ))}
          </article>
          <div className="service-grid">
            <div>
              <aside>
                <div className="service-row">
                  <h2>시간대별 방문 인원</h2>
                  {(hh < first || hh > last) && <small>현재 {current}</small>}
                  {peak > 0 && <mark><Flame/> 피크타임 {peakHours.join("시 · ")}시 · {peak}명</mark>}
                </div>
                <p>막대 높이는 방문 인원, 숫자는 승인 예약 건수입니다. 시간을 선택해 예약을 확인하세요.</p>
                <div className="chart-scroll">
                  <div className="plot" style={{minWidth: hours.length * 46, "--pos": position+"%"}}>
                    {hours.map((h,i) => {
                      const n = people.get(h) ?? 0;
                      const count = todayReservations.filter(({time}) => hourOf(time) === h).length;
                      const isPeak = peakHours.includes(h);
                      const period = h < hh ? "past" : "future";
                      const dim = highlight && !(highlight === "peak" ? isPeak : highlight === period);
                      const label = h+"시 · "+count+"건 · "+n+"명"+(isPeak ? " · 피크타임" : "");
                      return (
                        <button key={h} type="button" title={label} aria-label={label} aria-pressed={hour === h}
                          className={"col "+period+(isPeak ? " peak" : "")+(dim ? " dim" : "")}
                          onClick={() => selectHour(hour === h ? null : h)}>
                          {isPeak && <small className="peak-badge"><Flame/>피크</small>}
                          <b>{count}건</b>
                          <i style={{height: (65*n/Math.max(1,peak))+"%", "--delay": i*38+"ms"}}/>
                          <span>{h}시</span>
                        </button>
                      );
                    })}
                    {hh >= first && hh <= last && (
                      <div className="now">
                        <b style={{transform: hh <= first+1 ? "none" : hh >= last-1 ? "translateX(-100%)" : undefined}}>
                          <svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg>
                          현재 {current}
                        </b>
                      </div>
                    )}
                  </div>
                </div>
                <div className="key" role="group" aria-label="시간대 강조">
                  {[["past","지난 시간"],["future","방문 예정"],["peak","피크타임"]].map(([key,title]) => (
                    <button type="button" key={key} className={key} aria-pressed={activeKey === key}
                      disabled={key === "peak" && !peak}
                      onMouseEnter={() => setHoverKey(key)} onMouseLeave={() => setHoverKey(null)}
                      onClick={() => { setHoverKey(null); setActiveKey(activeKey === key ? null : key); }}>
                      {key === "peak" ? <Flame/> : <i/>}{title}
                    </button>
                  ))}
                </div>
              </aside>
              <aside className="summary">
                <div className="service-row"><h2>예약 요약</h2><small>방문일 기준 · 승인 건수 및 인원</small></div>
                <div className="days">
                  {summary.map(({teams,people}, i) => (
                    <div key={i}>
                      {["어제","오늘","내일"][i]}<small>{shortDate.format(now.getTime()+(i-1)*86400000)}</small>
                      <b><span>{teams}건</span><u>/</u><span>{people}명</span></b>
                    </div>
                  ))}
                </div>
              </aside>
            </div>
            <aside className="side">
              <div className="service-row" aria-live="polite">
                <div>
                  <h2 ref={listHeading} tabIndex={-1}>{hour === null ? "오늘 다가오는 예약" : hour+"시 예약"}</h2>
                  <small>{hour === null ? current+" 이후 · 승인 예약" : "오늘 승인 예약"}</small>
                </div>
                <mark>{rows.length}건 · {rows.reduce((sum,{reservation}) => sum+reservation.partySize,0)}명</mark>
              </div>
              <div key={hour}>
                {!rows.length && <p>{hour === null ? "오늘 남은 승인 예약이 없어요." : "이 시간에 시작하는 예약이 없습니다."}</p>}
                {rows.slice(0,expanded ? rows.length : 6).map(({reservation:r,time},i) => (
                  <button type="button" key={r.storeId+"-"+r.id} className="slot" style={{"--delay": Math.min(i,6)*45+"ms"}}
                    aria-haspopup="dialog" onClick={event => {
                      opener.current = event.currentTarget;
                      setDetail({ ...r, time });
                    }}>
                    <time dateTime={new Date(time).toISOString()}>
                      {clock.format(time)}
                      {time > now.getTime() && (hour !== null || i === 0) && <small>{Math.ceil((time-now.getTime())/60000)}분 후</small>}
                    </time>
                    <span>
                      <b>{r.customerName} 님</b>
                      {r.storeName && <small>{r.storeName}</small>}
                      <small>{r.requestNote?.trim() || "요청사항 없음"}</small>
                    </span>
                    <b>{r.partySize}명</b>
                  </button>
                ))}
              </div>
              {rows.length > 6 && <button type="button" className="reset" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                {expanded ? "접기 ︿" : "예약 "+(rows.length-6)+"건 더 보기 ﹀"}
              </button>}
              {hour !== null && <button type="button" className="reset" onClick={() => selectHour(null)}>← 다가오는 예약 전체로</button>}
            </aside>
          </div>
          <dialog ref={dialog} aria-labelledby="service-detail-title" onClose={() => {
            setDetail(null);
            (opener.current?.isConnected ? opener.current : listHeading.current)?.focus();
          }}>
            <h2 id="service-detail-title">예약 상세</h2>
            {detail && <dl>
              <dt>예약자</dt><dd>{detail.customerName || "이름 없음"}</dd>
              <dt>전화번호</dt><dd>{detail.customerPhone || "등록된 번호 없음"}</dd>
              <dt>방문 일시</dt><dd>{dashboardDate.format(detail.time)} {clock.format(detail.time)}</dd>
              <dt>방문 인원</dt><dd>{detail.partySize}명</dd>
              <dt>매장</dt><dd>{detail.storeName || "매장 정보 없음"}</dd>
              <dt>요청사항</dt><dd>{detail.requestNote?.trim() || "요청사항 없음"}</dd>
            </dl>}
            <button type="button" className="reset" onClick={() => dialog.current.close()}>닫기</button>
          </dialog>
          <footer>시간대별 인원은 한 시간 동안 시작하는 예약의 합계이며, 매장 최대 수용 인원은 각 예약 시작 시각별 정원입니다.</footer>
        </>
      )}
    </div>
  );
}

const icons = [
  "M4 5H20V21H4Z M8 3V7 M16 3V7 M4 10H20 M9 15L11 17L15 13",
  "M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M3 21v-2q0-4 7-4t7 4v2 M17 5q6 3 0 6 M19 15q3 1 3 5",
  "M3 14h18v4H3z M5 14V5Q5 3 7 3H17Q19 3 19 5V14 M5 18V21 M19 18V21"
];
const timeZone = "Asia/Seoul";
const clock = new Intl.DateTimeFormat("en-GB",{timeZone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const shortDate = new Intl.DateTimeFormat("ko-KR",{timeZone,month:"numeric",day:"numeric",weekday:"short"});
const hourOf = time => Number(clock.format(time).slice(0,2));

function Flame() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M13 1C15 8 5 9 7 15 4 14 4 10 4 10-2 24 21 29 21 14c0-4-2-7-4-9 0 4-2 5-2 5s2-5-2-9Z"/></svg>;
}

function Counter({value}) {
  const [display,setDisplay] = useState(value);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(value);
      return;
    }
    const start = performance.now();
    let frame;
    function tick(t) {
      const k = Math.min(1,Math.max(0,(t-start)/700));
      setDisplay(Math.round(value*(1-(1-k)**3)));
      if (k < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <em><span aria-hidden="true">{display}</span><span className="sr-only">{value}</span></em>;
}
