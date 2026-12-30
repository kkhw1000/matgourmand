import { useEffect, useRef, useState } from "react";
import { apiRequest, authHeaders } from "./api";
import OwnerCalendar from "./OwnerCalendar";
import OwnerTimePicker from "./OwnerTimePicker";
import { formatSeoulDate } from "./ownerBookingRules.js";
import { validateReservationBlock, blocksOverlap, overlappingReservations } from "./reservationBlocks.js";

const dateFormat = new Intl.DateTimeFormat("ko-KR", { dateStyle: "full", timeZone: "UTC" });
const visitTimeFormat = new Intl.DateTimeFormat("ko-KR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Seoul" });
const displayDate = date => dateFormat.format(new Date(date));
const displayTime = value => visitTimeFormat.format(new Date(/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : value + "+09:00"));

export default function OwnerReservationBlocks({ store, session, active }) {
  const [date, setDate] = useState(() => formatSeoulDate(Date.now()));
  const [mode, setMode] = useState("all");
  const [start, setStart] = useState("18:00");
  const [end, setEnd] = useState("21:00");
  const [reason, setReason] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const writing = useRef(false);
  const path = `/api/stores/${encodeURIComponent(store.id)}/reservation-blocks`;
  const today = formatSeoulDate(Date.now());
  const selection = { date, mode, start, end, reason };
  let block;
  try { block = validateReservationBlock(selection); } catch { block = null; }
  const conflicts = block && data ? overlappingReservations(block, data.reservations, store.durationMinutes) : [];
  const blocks = (data?.blocks ?? []).filter(item => item.date >= today).sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    async function load() {
      if (writing.current) return;
      try {
        const result = await apiRequest(path, { headers: authHeaders(session), signal: controller.signal });
        if (!controller.signal.aborted && !writing.current) { setData(result); setError(""); }
      } catch (err) { if (!controller.signal.aborted && !writing.current) setError(err.message); }
    }
    load();
    function refresh(event) { if (event.key === "matgourmand-demo-v1") load(); }
    window.addEventListener("storage", refresh);
    return () => { controller.abort(); window.removeEventListener("storage", refresh); };
  }, [active, path, session, retry]);

  async function register() {
    if (writing.current || !data) return;
    setError(""); setStatus("");
    let candidate;
    try { candidate = validateReservationBlock(selection); } catch (err) { setError(err.message); return; }
    writing.current = true;
    setBusy(true);
    try {
      const latest = await apiRequest(path, { headers: authHeaders(session) });
      setData(latest);
      if (latest.blocks.some(item => blocksOverlap(item, candidate))) throw new Error("이미 차단된 시간과 겹칩니다.");
      const currentConflicts = overlappingReservations(candidate, latest.reservations, store.durationMinutes);
      if (currentConflicts.some(row => !conflicts.some(existing => existing.id === row.id && existing.reservationTime === row.reservationTime))) {
        setError("새로 확인된 기존 예약을 확인한 후 다시 등록해 주세요.");
        return;
      }
      setData(await apiRequest(path, { method: "POST", headers: authHeaders(session), body: JSON.stringify(candidate) }));
      setReason("");
      setStatus("신규 예약 차단이 등록되었습니다.");
    } catch (err) { setError(err.message); }
    finally { writing.current = false; setBusy(false); }
  }

  async function remove(item) {
    if (writing.current) return;
    writing.current = true;
    setBusy(true); setError(""); setStatus("");
    try {
      setData(await apiRequest(`${path}?blockId=${encodeURIComponent(item.id)}`, { method: "DELETE", headers: authHeaders(session) }));
      setStatus("예약 차단을 해제했습니다.");
    } catch (err) { setError(err.message); }
    finally { writing.current = false; setBusy(false); }
  }

  return <div className="os-block-grid">
    <section aria-labelledby="os-block-heading">
      <h2 id="os-block-heading">신규 예약 차단하기</h2>
      <p className="os-block-intro">임시 휴무, 대관 등으로 새로운 예약을 받지 않을 날짜와 시간을 선택해 주세요.</p>
      <fieldset disabled={busy} className="os-block-fields">
        <div><label htmlFor="os-block-date">날짜</label><OwnerCalendar id="os-block-date" mode="single" label="차단 날짜" minDate={today} value={date} onChange={setDate}/></div>
        <div role="radiogroup" aria-labelledby="os-block-mode"><p id="os-block-mode" className="os-block-label">차단 시간</p><div className="os-modes os-block-modes">
          <label><input type="radio" name="block-mode" checked={mode === "all"} onChange={() => setMode("all")}/>하루 전체</label>
          <label><input type="radio" name="block-mode" checked={mode === "time"} onChange={() => setMode("time")}/>시간 지정</label>
        </div></div>
        {mode === "time" && <div className="os-block-times"><div><p className="os-block-label">시작 시간</p><OwnerTimePicker label="차단 시작 시간" value={start} onChange={setStart}/></div><div><p className="os-block-label">종료 시간</p><OwnerTimePicker label="차단 종료 시간" value={end} onChange={setEnd}/></div></div>}
        <label>차단 사유 <small>(선택)</small><input value={reason} onChange={event => setReason(event.target.value)} maxLength={60} placeholder="예: 단체 대관"/></label>
      </fieldset>
      {conflicts.length > 0 && <div className="os-block-warning" role="status"><strong>차단 시간과 겹치는 기존 예약 {conflicts.length}건</strong><p>기존 예약은 유지됩니다. 변경이나 취소가 필요하면 예약 관리에서 별도로 처리해 주세요.</p><ul>{conflicts.map(row => <li key={row.id}>{displayTime(row.reservationTime)} · {row.customerName} · {row.partySize}명</li>)}</ul></div>}
      {error && <p role="alert">{error}</p>}
      <div className="os-block-actions"><button type="button" className="os-primary" disabled={busy || !data} onClick={register}>{busy ? "처리 중…" : "예약 차단 등록"}</button><small>등록한 구간에는 새 예약이 접수되지 않습니다. 기존 예약은 그대로 유지됩니다.</small></div>
    </section>
    <section aria-labelledby="os-block-list-heading">
      <div className="os-row"><h2 id="os-block-list-heading">예약 차단 현황</h2>{data && <span className="os-block-count">{blocks.length}건 차단 중</span>}</div>
      <p className="os-block-intro">차단 해제 시 해당 날짜와 시간에 다시 예약을 받을 수 있습니다.</p>
      {!data ? error ? <button type="button" onClick={() => setRetry(value => value + 1)}>다시 시도</button> : <p role="status">예약 차단 현황을 불러오는 중입니다…</p> :
        !blocks.length ? <p className="os-block-empty">등록된 예약 차단이 없습니다.</p> : blocks.map(item => <div className="os-block-row" key={item.id}>
          <div><strong>{displayDate(item.date)}</strong><p>{item.mode === "all" ? "하루 전체" : `${item.start} ~ ${item.end}`}{item.reason && ` · ${item.reason}`}</p><span>신규 예약 차단</span></div>
          <button type="button" disabled={busy} aria-label={`${displayDate(item.date)} ${item.mode === "all" ? "하루 전체" : item.start + "부터 " + item.end + "까지"} 차단 해제`} onClick={() => remove(item)}>차단 해제</button>
        </div>)}
      <p className="os-block-status" role="status">{status}</p>
    </section>
  </div>;
}
