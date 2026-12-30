import { useRef, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { formatSeoulDate } from "./ownerBookingRules.js";
import "./OwnerCalendar.css";

const dateLabel = new Intl.DateTimeFormat("ko-KR", { dateStyle: "full", timeZone: "UTC" });
const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
const keyOf = date => date.toISOString().slice(0, 10);
const displayDate = day => day.replaceAll("-", ".");

function moveMonth(date, delta) {
  const start = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + delta, 1);
  const next = new Date(start);
  const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  return next;
}

function Arrow({ delta, onMove }) {
  const year = Math.abs(delta) === 12;
  return (
    <button type="button" aria-label={(delta < 0 ? "이전 " : "다음 ") + (year ? "연도" : "달")}
      onClick={() => onMove(delta)}>
      <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor"
        strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7">
        <path transform={delta > 0 ? "rotate(180 10 10)" : undefined}
          d={year ? "M9 5 4 10l5 5 M16 5l-5 5 5 5" : "M12.5 5 7.5 10l5 5"}/>
      </svg>
    </button>
  );
}

export default function OwnerCalendar({ value, now = Date.now(), onChange, mode = "range", minDate, label = "날짜 선택", id, portalContainer }) {
  const today = formatSeoulDate(now);
  const single = mode === "single";
  const initialDate = single ? value || minDate || today : value?.startDate || today;
  const clamp = date => minDate && keyOf(date) < minDate ? new Date(minDate) : date;
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(() => clamp(new Date(initialDate)));
  const [startDate, setStartDate] = useState(single ? value || "" : value?.startDate || "");
  const [endDate, setEndDate] = useState(value?.endDate || "");
  const focusDay = useRef(null);
  const year = cursor.getUTCFullYear();
  const month = cursor.getUTCMonth();
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const pickingEnd = !!startDate && !endDate;
  const rangeLabel = single ? value && displayDate(value) : value && (value.startDate === value.endDate ? displayDate(value.startDate) :
    `${displayDate(value.startDate)} ~ ${displayDate(value.startDate.slice(0, 4) === value.endDate.slice(0, 4) ? value.endDate.slice(5) : value.endDate)}`);

  function pick(day) {
    if (minDate && day < minDate) return;
    if (single) {
      onChange(day);
      setOpen(false);
      return;
    }
    if (!pickingEnd) {
      setStartDate(day);
      setEndDate("");
      setCursor(new Date(day));
      requestAnimationFrame(() => focusDay.current?.focus());
      return;
    }
    const [start, end] = [startDate, day].sort();
    onChange({ startDate: start, endDate: end });
    setOpen(false);
  }

  function navigate(event) {
    const day = cursor.getUTCDay();
    const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -day, End: 6 - day };
    const step = steps[event.key];
    if (typeof step === "number") {
      setCursor(clamp(new Date(Date.UTC(year, month, cursor.getUTCDate() + step))));
    } else if (event.key === "PageUp" || event.key === "PageDown") {
      setCursor(clamp(moveMonth(cursor, (event.key === "PageUp" ? -1 : 1) * (event.shiftKey ? 12 : 1))));
    } else return;
    event.preventDefault();
    requestAnimationFrame(() => focusDay.current?.focus());
  }

  return (
    <Popover.Root open={open} onOpenChange={next => {
      if (next) {
        setCursor(clamp(new Date(initialDate)));
        setStartDate(single ? value || "" : value?.startDate || "");
        setEndDate(value?.endDate || "");
      }
      setOpen(next);
    }}>
      <Popover.Trigger id={id} className={`owner-date-trigger${single ? " owner-date-single" : ""}`} aria-pressed={!!value} aria-label={single ? `${label}${value ? ` ${displayDate(value)}` : ""}` : value ? `방문 기간 ${displayDate(value.startDate)}부터 ${displayDate(value.endDate)}까지` : "기간 선택"} type="button">
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <rect x="2.5" y="4" width="15" height="14" rx="3"/>
          <path d="M6 2v4m8-4v4M3 9h14M6.5 13H9"/>
        </svg>
        {rangeLabel || (single ? label : "기간 선택")}
      </Popover.Trigger>
      <Popover.Portal container={portalContainer}>
        <Popover.Positioner align="start" sideOffset={8} collisionPadding={10} positionMethod={portalContainer ? "fixed" : undefined} className={portalContainer ? "z-[60]" : "z-50"}>
          <Popover.Popup className="owner-calendar" aria-label={single ? label : "방문 기간 선택"} initialFocus={focusDay}>
            <div className={`oc-range-summary${single ? " oc-single-summary" : ""}`} aria-live="polite" aria-atomic="true">
              <div><span>{single ? "선택한 날짜" : "시작일"}</span><strong>{startDate ? displayDate(startDate) : "선택하세요"}</strong></div>
              {!single && <div><span>종료일</span><strong>{endDate ? displayDate(endDate) : "선택하세요"}</strong></div>}
            </div>
            <p className="oc-range-guide" role="status">{single ? "원하는 날짜를 선택하세요." : pickingEnd ? "종료일을 선택하세요. 앞선 날짜를 선택하면 순서를 맞춰 적용합니다." : "시작일을 선택하세요. 같은 날짜를 두 번 선택하면 하루만 조회합니다."}</p>
            <div className="oc-head">
              {[-12, -1].map(delta => <Arrow key={delta} delta={delta} onMove={n => setCursor(clamp(moveMonth(cursor, n)))}/>)}
              <strong aria-live="polite">{year}년 {month + 1}월</strong>
              {[1, 12].map(delta => <Arrow key={delta} delta={delta} onMove={n => setCursor(clamp(moveMonth(cursor, n)))}/>)}
            </div>
            <div className="oc-grid" onKeyDown={navigate}>
              {weekdays.map(day => <span key={day} aria-hidden="true">{day}</span>)}
              {Array.from({ length: 42 }, (_, index) => {
                const date = new Date(Date.UTC(year, month, index + 1 - first));
                const day = keyOf(date);
                const focused = day === keyOf(cursor);
                const isStart = day === startDate;
                const isEnd = day === endDate;
                const inside = !!endDate && day > startDate && day < endDate;
                const selectionLabel = single && isStart ? "선택한 날짜" : isStart && isEnd ? "시작일 및 종료일" : isStart ? "시작일" : isEnd ? "종료일" : inside ? "선택한 기간" : "";
                return (
                  <button type="button" key={day} ref={focused ? focusDay : null} tabIndex={focused ? 0 : -1} disabled={!!minDate && day < minDate}
                    aria-label={`${dateLabel.format(date)}${selectionLabel ? `, ${selectionLabel}` : ""}`} aria-current={day === today ? "date" : undefined}
                    aria-pressed={isStart || isEnd || inside} data-outside={date.getUTCMonth() !== month || undefined}
                    data-range-edge={isStart || isEnd || undefined} data-in-range={inside || undefined}
                    onClick={() => pick(day)}>
                    {date.getUTCDate()}
                  </button>
                );
              })}
            </div>
            <div className="oc-footer">
              {!single && <button type="button" disabled={!startDate} onClick={() => { setStartDate(""); setEndDate(""); }}>다시 선택</button>}
              {!single && value && <button type="button" onClick={() => { onChange(null); setOpen(false); }}>기간 해제</button>}
              <Popover.Close>닫기</Popover.Close>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
