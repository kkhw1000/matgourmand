import { noticeDate, noticeMessage, noticeReason, noticeReasons, noticeTitle, noticeHasAccount } from "./customerNotice.js";

function NoticeBooking({ label, details, updated }) {
  return <span className={`block min-w-0 rounded-lg p-2.5 ${updated ? "bg-[#ecf4ed] text-emerald-900" : "bg-[#f7f3ef] text-stone-700"}`}><small className="block text-xs font-medium text-stone-600">{label}</small><strong className="mt-1 block text-xs leading-5">{noticeDate(details.reservationTime)} · {details.partySize}명</strong><span className="block text-xs [overflow-wrap:anywhere]">{details.table}</span></span>;
}

export function CustomerNoticeContent({ item }) {
  return <span className="block text-left text-sm leading-6 text-stone-700">
    <span className="block">{noticeMessage(item.type)}</span>
    <span className={`my-3 grid gap-2 ${item.after ? "grid-cols-2" : "grid-cols-1"}`}><NoticeBooking label="기존 예약" details={item.before}/>{item.after && <NoticeBooking label="변경된 예약" details={item.after} updated/>}</span>
    <span className="block rounded-lg bg-[#f7f3ef] p-2.5 text-xs"><strong className="block">매장 안내 사유</strong><span className="block whitespace-pre-wrap [overflow-wrap:anywhere]">{item.reason || "사유를 선택해 주세요."}</span></span>
  </span>;
}

export function CustomerNoticeForm({ reservation, type, before, after, value, onChange }) {
  const reason = noticeReason(value);
  const hasAccount = noticeHasAccount(reservation);
  return <section className="mt-4 space-y-3 rounded-2xl border border-[#eaded5] bg-white p-4">
    <label className="block text-sm font-semibold">고객 안내 사유<select required className="mt-2 block min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm font-normal" value={value.reason} onChange={event => onChange({ reason: event.target.value, detail: "" })}><option value="">사유를 선택해 주세요</option>{noticeReasons.map(reason => <option key={reason}>{reason}</option>)}</select></label>
    {value.reason === "기타 직접 입력" && <label className="block text-sm font-semibold">직접 입력<textarea required className="mt-2 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm font-normal" rows={3} maxLength={300} value={value.detail} onChange={event => onChange({ ...value, detail: event.target.value })} placeholder="고객에게 전달할 사유를 작성해 주세요."/></label>}
    {!hasAccount && <div role="status" className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-950"><strong>앱 알림을 보낼 수 없는 예약입니다.</strong><p>고객 계정이 없어 처리 사유만 기록됩니다.{reservation.customerPhone ? ` 연락처 ${reservation.customerPhone}로 직접 안내해 주세요.` : " 별도로 고객에게 안내해 주세요."}</p></div>}
    <div className="rounded-xl border border-stone-200 bg-[#fffaf6] p-3"><h3 className="mb-2 text-sm font-bold text-[#a94444]">{hasAccount ? "고객 안내 미리보기" : "직접 안내 참고 내용"}</h3><CustomerNoticeContent item={{ type, reason, before, after }}/></div>
  </section>;
}

export function CustomerNoticeHistory({ notices = [], owner = false }) {
  if (!notices.length) return null;
  return <section className="mt-4 rounded-2xl border border-stone-200 bg-white p-4">
    <h3 className="text-sm font-bold">{owner ? "고객 안내 이력" : "매장 안내"}</h3>
    <ul className="mt-3 space-y-3">{[...notices].reverse().map(item => <li key={item.id} className="rounded-xl border border-stone-200 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm">{noticeTitle(item.type)}</strong>{owner && <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.delivery === "DELIVERED" ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-950"}`}>{item.delivery === "DELIVERED" ? "서비스 내 안내 전달" : "앱 발송 불가"}</span>}</div><p className="my-2 text-xs text-stone-500">{noticeDate(item.at)}{owner && item.delivery === "DELIVERED" ? ` · 고객 ${item.read ? "확인 완료" : "미확인"}` : ""}</p><CustomerNoticeContent item={item}/></li>)}</ul>
  </section>;
}
