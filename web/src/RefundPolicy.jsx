import { periods, refundFor, won } from "./refundPolicy.js";

export function PolicySettings({ draft, change }) {
  const policy = draft.refundPolicy;
  const seats = draft.reservationMode === "SEAT_ONLY";
  const update = patch => change({ refundPolicy: { ...policy, ...patch } });
  return <div className="my-5 rounded-2xl bg-stone-50 p-4 text-sm">
    <h3 className="font-semibold">{seats ? "예약금·환불 설정" : "메뉴 선결제·환불 설정"}</h3>
    {seats ? <>
      <label className="mt-3 flex items-center justify-between">예약금 받기
        <input type="checkbox" style={{width:20,height:20}} checked={policy.enabled}
          onChange={e => update({ enabled: e.target.checked, amount: Number.isInteger(policy.amount) && policy.amount > 0 && policy.amount <= 10000000 ? policy.amount : 10000 })}/>
      </label>
      {policy.enabled && <label className="mt-3 flex flex-wrap items-center justify-between gap-2">1인당 예약금 (원)
        <input style={{width:140}} type="number" min="1" max="10000000" value={policy.amount}
          onChange={e => update({ amount: e.target.value === "" ? "" : Number(e.target.value) })}/>
      </label>}
    </> : <p className="mt-2">선택한 메뉴 금액 전액을 선결제합니다. 별도 예약금은 없습니다.</p>}
    {(!seats || policy.enabled) && <>
      <h4 className="mt-4 border-t border-stone-200 pt-4 font-semibold">취소 시 환불 비율 · 5% 단위</h4>
      {periods.map((label, index) => <label key={label} className="mt-2 flex flex-wrap items-center justify-between gap-2">
        {label}
        <select className="rounded-lg border border-stone-200 bg-white p-2" style={{width:92}} value={policy.rates[index]}
          onChange={e => update({ rates: policy.rates.map((rate,i) => i === index ? Number(e.target.value) : rate) })}>
          {Array.from({length:21}, (_,i) => <option key={i} value={i*5}>{i*5}%</option>)}
        </select>
      </label>)}
      <p className="mt-3 text-stone-600">매장 취소 시 전액 환불합니다. 변경한 정책은 새 예약부터 적용됩니다.</p>
    </>}
  </div>;
}

export function RefundTerms({ payment }) {
  if (!payment.total) return null;
  return <div className="mt-3 text-sm leading-6 text-stone-600">
    <b>취소 시 환불 비율</b>
    {periods.map((period,i) => <div key={period} className="flex justify-between gap-2"><span>{period}</span><b>{payment.rates[i]}%</b></div>)}
    매장 취소 시 전액 환불
  </div>;
}

export function PaymentSummary({ reservation, action, owner = false }) {
  const payment = reservation?.payment;
  if (!payment?.total) return null;
  const refund = reservation.refund ?? (action ? refundFor(reservation, action, owner) : null);
  return <div className="my-3 rounded-xl bg-[#fff5f1] p-4 text-sm leading-6">
    <b>{payment.label} · {won(payment.total)}</b>
    {refund ? <p>{reservation.refund ? "모의 환불 결과" : "환불 예정"} {won(refund.amount)} ({refund.rate}%) · 취소 수수료 {won(payment.total - refund.amount)}</p>
      : <details><summary className="cursor-pointer">환불 정책 보기</summary><RefundTerms payment={payment}/></details>}
  </div>;
}
