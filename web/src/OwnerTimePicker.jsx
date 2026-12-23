import { useId, useLayoutEffect, useRef, useState } from "react";
import "./OwnerTimePicker.css";

const digits = n => String(n).padStart(2, "0");

function TimeColumn({ unit, count, selected, choose }) {
  const list = useRef(null);
  useLayoutEffect(() => {
    const node = list.current;
    const option = node.children[selected];
    if (option) node.scrollTop = option.offsetTop - (node.clientHeight - option.offsetHeight) / 2;
  }, [selected]);

  function move(event) {
    const next = { ArrowDown: selected + 1, ArrowUp: selected - 1, Home: 0, End: count - 1,
      PageDown: selected + 5, PageUp: selected - 5 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    choose(Math.max(0, Math.min(next, count - 1)));
  }

  const id = useId();
  return <div>
    <div className="otp-unit">{unit}</div>
    <div className="otp-list" ref={list} role="listbox" tabIndex={0} aria-label={unit}
      aria-activedescendant={id + selected} onKeyDown={move}>
      {Array.from({length:count}, (_, n) =>
        <div key={n} role="option" id={id + n} aria-selected={selected === n}
          onClick={() => { choose(n); list.current.focus({preventScroll:true}); }}>{digits(n)}</div>
      )}
    </div>
  </div>;
}

export default function OwnerTimePicker({ label, value, onChange }) {
  const trigger = useRef(null);
  const popup = useRef(null);
  const id = useId();
  const [draft, setDraft] = useState(null);
  const open = draft !== null;
  const [hour, minute] = draft ?? [0, 0];

  useLayoutEffect(() => {
    if (!open) return;
    const panel = popup.current;
    const button = trigger.current;
    function position() {
      const width = document.documentElement.clientWidth;
      panel.style.maxWidth = (width - 20) + "px";
      const rect = button.getBoundingClientRect();
      const below = rect.bottom + 8;
      const above = rect.top - panel.offsetHeight - 8;
      panel.style.left = Math.max(10, Math.min(width - panel.offsetWidth - 10, rect.left + (rect.width - panel.offsetWidth) / 2)) + "px";
      panel.style.top = Math.max(10, below + panel.offsetHeight <= innerHeight - 10 ? below : above >= 10 ? above : (innerHeight - panel.offsetHeight) / 2) + "px";
    }
    function dismiss(event) {
      if (!panel.contains(event.target) && !button.contains(event.target)) setDraft(null);
    }
    function scroll(event) {
      if (!panel.contains(event.target)) position();
    }
    panel.showPopover?.();
    position();
    panel.querySelector('[role="listbox"]').focus({preventScroll:true});
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", position);
    return () => {
      if (panel.hidePopover && panel.matches(":popover-open")) panel.hidePopover();
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", position);
    };
  }, [open]);

  function close() {
    setDraft(null);
    trigger.current.focus({preventScroll:true});
  }

  function apply() {
    onChange(digits(hour) + ":" + digits(minute));
    close();
  }

  return <>
    <button type="button" ref={trigger} className="os-clock-button" aria-label={label + " " + value}
      aria-expanded={open} aria-haspopup="dialog" aria-controls={open ? id : undefined}
      onClick={() => setDraft(open ? null : (value || "00:00").split(":").map(Number))}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>
      </svg>
      {value?.slice(0,5) || "--:--"}
    </button>
    {open && <div className="otp-popup" popover="manual" ref={popup} role="dialog" aria-label={label} id={id} onKeyDown={event => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); }
      if (event.key === "Enter" && event.target.getAttribute("role") === "listbox") { event.preventDefault(); apply(); }
    }}>
      <div className="otp-heading"><strong>{label}</strong><b>{digits(hour)}:{digits(minute)}</b></div>
      <div className="otp-columns">
        <TimeColumn unit="시 (24시간)" count={24} selected={hour} choose={n => setDraft([n,minute])}/>
        <TimeColumn unit="분" count={60} selected={minute} choose={n => setDraft([hour,n])}/>
      </div>
      <div className="otp-quick">
        {[0,15,30,45].map(n => <button type="button" key={n} aria-pressed={minute === n}
          onClick={() => setDraft([hour,n])}>{digits(n)}분</button>)}
      </div>
      <div className="otp-actions">
        <button type="button" onClick={close}>취소</button>
        <button type="button" className="os-primary" onClick={apply}>적용</button>
      </div>
    </div>}
  </>;
}
