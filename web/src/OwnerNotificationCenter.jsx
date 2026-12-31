import { useEffect, useRef, useState } from "react";
import { notificationTitles } from "./ownerNotifications.js";
import { noticeTitle } from "./customerNotice.js";
import { CustomerNoticeContent } from "./CustomerNoticeContent";
import "./OwnerNotificationCenter.css";

const icons = {
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4",
  NEW: "M4 6h16v15H4zM8 3v6m8-6v6M4 11h16m-8 2v6m-3-3h6",
  CANCELED: "M12 3a9 9 0 1 0 .01 0M9 9l6 6m0-6-6 6",
  CHANGED: "M4 6h16v15H4zM8 3v6m8-6v6M4 11h16m-4 2-5 5-3 1 1-3 5-5z",
  SOON: "M12 3a9 9 0 1 0 .01 0M12 7v5l3 2",
  LATE: "M12 3a9 9 0 1 0 .01 0M12 7v6m0 3v.1",
  sound: "M3 9h4l5-4v14l-5-4H3zM15 9c2 2 2 4 0 6m3-9c4 4 4 8 0 12",
  muted: "M3 9h4l5-4v14l-5-4H3zM16 9l5 6m0-6-5 6",
  close: "M6 6l12 12M18 6 6 18"
};

function Icon({ name }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]}/></svg>;
}

const dateFormat = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
function visitLabel(value) {
  return dateFormat.format(new Date(/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : value + "+09:00"));
}
function relative(value) {
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(value)) / 60000));
  return minutes < 1 ? "방금" : minutes < 60 ? `${minutes}분 전` : minutes < 1440 ? `${Math.floor(minutes / 60)}시간 전` : dateFormat.format(new Date(value));
}
function description(item) {
  const visit = visitLabel(item.reservationTime);
  if (item.type === "NEW") return `${visit}${item.requestNote ? ` · ${item.requestNote}` : " 예약이 접수되었습니다."}`;
  if (item.type === "CANCELED") return `${visit} 예약이 취소되었습니다.`;
  if (item.type === "CHANGED") return `${visit} 예약 정보가 변경되었습니다.`;
  if (item.type === "SOON") return `${visit} 예약 방문 시간이 임박했습니다.`;
  return `${visit} 예약 방문 시간이 지났습니다.`;
}

function NotificationBody({ item, toast = false, customer = false }) {
  if (customer) return <><span className={`notice-icon notice-${item.type.toLowerCase()}`}><Icon name={item.type}/></span><span className="notice-copy"><strong>{noticeTitle(item.type)} · {item.storeName}</strong><small>{relative(item.at)}</small><span className="notice-customer-content"><CustomerNoticeContent item={item}/></span><span className="notice-detail-link">예약 상세 보기 ›</span></span></>;
  return <><span className={`notice-icon notice-${item.type.toLowerCase()}`}><Icon name={item.type}/></span><span className="notice-copy"><strong>{notificationTitles[item.type]} · {item.name}님 · {item.partySize}명</strong><span>{description(item)}</span><small>{relative(item.at)}</small>{toast && <span className="notice-detail-link">예약 상세 보기 ›</span>}</span></>;
}

export default function OwnerNotificationCenter({ data, onOpen }) {
  const [open, setOpen] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const wrapper = useRef(null);
  const trigger = useRef(null);
  const unread = data.notifications.filter(item => !item.read).length;
  const visible = unreadOnly ? data.notifications.filter(item => !item.read) : data.notifications;
  useEffect(() => {
    if (!open) return;
    const outside = event => { if (!wrapper.current?.contains(event.target)) setOpen(false); };
    const escape = event => { if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);

  async function choose(item) { const ok = await onOpen(item); if (ok === false) return; setOpen(false); data.dismissToast?.(); }
  return <div ref={wrapper} className="owner-notification-control">
    <button ref={trigger} type="button" className="owner-notification-trigger" aria-label={`알림${unread ? `, ${unread}개 미확인` : ""}`} aria-expanded={open} aria-controls="owner-notification-panel" onClick={() => { setOpen(value => !value); setUnreadOnly(false); }}><Icon name="bell"/>{unread > 0 && <span className="owner-notification-count">{unread > 99 ? "99+" : unread}</span>}</button>
    {open && <section id="owner-notification-panel" aria-labelledby="owner-notification-title" className="owner-notification-panel">
      <div className="notice-heading"><div><h2 id="owner-notification-title">알림</h2><span className="notice-unread">{unread}개 미확인</span></div><button type="button" onClick={data.markAllRead} disabled={!unread} className="notice-outline">모두 읽음</button></div>
      <div className="notice-toolbar"><div role="group" aria-label="알림 필터"><button type="button" aria-pressed={!unreadOnly} onClick={() => setUnreadOnly(false)}>전체</button><button type="button" aria-pressed={unreadOnly} onClick={() => setUnreadOnly(true)}>미확인</button></div>{!data.customer && <button type="button" className="notice-sound" role="switch" aria-checked={data.soundEnabled} onClick={data.toggleSound}><Icon name={data.soundEnabled ? "sound" : "muted"}/><span>알림음 {data.soundEnabled ? "켜짐" : "꺼짐"}</span></button>}</div>
      {data.error && <div role="alert" className="notice-empty">{data.error}<button type="button" className="notice-outline mt-2" onClick={data.refresh}>다시 시도</button></div>}
      <div className="notice-list">{data.loading ? <p role="status" className="notice-empty">알림을 불러오는 중입니다…</p> : visible.length ? visible.map(item => <button key={item.id} type="button" className={`notice-item ${item.read ? "" : "notice-new"}`} onClick={() => choose(item)}><NotificationBody item={item} customer={data.customer}/><span className="notice-state">{item.read ? "읽음" : <span aria-label="미확인" className="notice-dot"/>}</span></button>) : <p className="notice-empty">{unreadOnly ? "미확인 알림이 없습니다." : "아직 받은 알림이 없습니다."}</p>}</div>
    </section>}
    {data.toast && <aside className="owner-notification-toast" role="status"><button type="button" className="notice-toast-content" onClick={() => choose(data.toast)}><NotificationBody item={data.toast} toast/></button><button type="button" aria-label="알림 닫기" className="notice-toast-close" onClick={data.dismissToast}><Icon name="close"/></button></aside>}
  </div>;
}
