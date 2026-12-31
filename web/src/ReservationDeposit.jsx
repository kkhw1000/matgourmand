import { RefundTerms } from "./RefundPolicy.jsx";
import { paymentFor, checkPayment, won as formatPrice } from "./refundPolicy.js";
import { useEffect, useRef, useState } from "react";
import "./ReservationDeposit.css";
import { apiRequest, authHeaders } from "./api";
import { snapshotMenu } from "./reservationMode";



export const formatEstimatedDeposit = draft => formatPrice(paymentFor(draft).total);
const checkoutEndpoint = import.meta.env.VITE_RESERVATION_CHECKOUT_ENDPOINT?.trim();
const primaryButton = "mt-3 w-full rounded-full bg-stone-900 px-5 py-3 text-sm font-semibold text-white hover:bg-stone-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf4f4f] disabled:cursor-not-allowed disabled:opacity-60";

export default function ReservationDeposit({ draft, session, onSubmitted, isPayment, isDemoComplete, onDemoComplete, onContinue, onEdit }) {
  const requestRef = useRef(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState("");
  const payment = paymentFor(draft);
  const estimatedAmount = formatPrice(payment.total);
  const menu = Boolean(draft.menuItems?.length);
  const perPerson = formatPrice(payment.total / draft.partySize);

  useEffect(() => () => requestRef.current?.abort(), []);

  const requestBody = {
    storeId: Number(draft.storeId),
    reservationTime: `${draft.date}T${draft.time}:00`,
    partySize: draft.partySize,
    durationMinutes: draft.durationMinutes ?? 120,
    requestNote: draft.requestNote,
    reservationMode: draft.reservationMode ?? "SEAT_ONLY",
    menuItems: draft.menuItems ?? []
  };

  async function submitDemo() {
    if (connecting) return;
    setConnecting(true);
    setError("");
    try {
      const result = await apiRequest("/api/reservations", {
        method: "POST", headers: authHeaders(session), body: JSON.stringify({ ...requestBody, expectedPayment: payment })
      });
      window.sessionStorage.removeItem("matgourmand-reservation-draft");
      onSubmitted(result.id);
    } catch (err) {
      setError(err.message);
      setConnecting(false);
    }
  }

  async function validateAndContinue(next) {
    setError("");
    try {
      const store = await apiRequest(`/api/stores/${requestBody.storeId}`);
      if ((store.durationMinutes ?? 120) !== requestBody.durationMinutes) {
        throw new Error("매장의 테이블 이용 시간이 변경되었습니다. 예약 내용을 수정해 주세요.");
      }
      snapshotMenu(store, requestBody.menuItems, requestBody.reservationMode);
      checkPayment(payment, paymentFor({ ...store, partySize: draft.partySize, menuItems: requestBody.menuItems }));
      const times = await apiRequest(`/api/stores/${requestBody.storeId}/available-times?date=${draft.date}&partySize=${draft.partySize}`);
      if (!times.includes(draft.time)) throw new Error("선택한 시간에 배정할 수 있는 테이블이 없습니다. 예약 내용을 수정해 주세요.");
      next();
    } catch (err) {
      setError(err.message);
    }
  }

  const openCheckout = async () => {
    if (!checkoutEndpoint || requestRef.current) return;
    const request = new AbortController();
    requestRef.current = request;
    setConnecting(true);
    setError("");
    try {
      const endpoint = new URL(checkoutEndpoint, window.location.origin);
      if (endpoint.origin !== window.location.origin) throw new Error("invalid checkout endpoint");

      // The server authenticates the customer and determines the payable amount.
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
        signal: request.signal
      });
      if (!response.ok) throw new Error("checkout request failed");

      const { checkoutUrl } = await response.json();
      const destination = new URL(checkoutUrl);
      if (destination.protocol !== "https:" || destination.username || destination.password) {
        throw new Error("invalid checkout URL");
      }
      request.signal.throwIfAborted();
      window.location.assign(destination.href);
    } catch {
      if (!request.signal.aborted) {
        setError("결제 페이지를 열지 못했어요. 잠시 후 다시 시도해 주세요.");
        setConnecting(false);
        requestRef.current = null;
      }
    }
  };

  if (payment.total && (isPayment || isDemoComplete)) {
    return (
      <aside aria-labelledby="deposit-payment-title" className="self-start rounded-[2rem] bg-[#f7f1e8] p-4 sm:p-5">
        <div className="rounded-[1.7rem] bg-white p-5 sm:p-6">
          <h2 id="deposit-payment-title" className="text-lg font-semibold">{isDemoComplete ? "체험 결제 내역" : "결제 금액"}</h2>
          <div className="reservation-receipt mt-4">
            <div className="reservation-receipt__printer" aria-hidden="true">
              <span className="reservation-receipt__slot" />
            </div>
            <div className="reservation-receipt__tray">
              <div className="reservation-receipt__paper">
                <dl className="m-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
                    <dt>{menu ? "메뉴 합계" : "1인 예약금"}</dt>
                    <dd className="font-mono">{menu ? estimatedAmount : perPerson}</dd>
                  </div>
                  <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
                    <dt>방문 인원</dt>
                    <dd className="font-mono">{draft.partySize}명</dd>
                  </div>
                  <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-dashed border-[#dbc3af] pt-3">
                    <dt className="text-sm font-semibold">{isDemoComplete ? "체험 금액" : payment.label}</dt>
                    <dd className="font-mono text-2xl font-semibold tracking-tight">{estimatedAmount}</dd>
                  </div>
                </dl>
                <RefundTerms payment={payment}/>
                {isDemoComplete && (
                  <div className="reservation-receipt__stamp-area" aria-hidden="true">
                    <span className="reservation-receipt__stamp">체험 결제 완료</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {!isDemoComplete && (
            <>
              <h3 className="mt-5 text-sm font-semibold">결제 수단</h3>
              {checkoutEndpoint ? (
                <>
                  <p className="mt-2 text-sm leading-6 text-stone-600">결제 서비스에서 결제 수단과 최종 금액을 확인할 수 있어요.</p>
                  <button type="button" onClick={() => validateAndContinue(openCheckout)} disabled={connecting} className={primaryButton}>
                    {connecting ? "결제 페이지 연결 중..." : "결제 서비스 열기"}
                  </button>
                </>
              ) : (
                <>
                  <ul aria-label="예시 결제 수단" className="mt-2 grid grid-cols-2 gap-2 text-center text-sm text-stone-700">
                    <li className="rounded-xl border border-stone-200 px-3 py-2.5">카드</li>
                    <li className="rounded-xl border border-stone-200 px-3 py-2.5">간편결제</li>
                  </ul>
                  <p className="mt-3 text-sm leading-6 text-stone-600">실제 결제 없이 완료 화면을 체험할 수 있어요.</p>
                  <button type="button" onClick={() => validateAndContinue(onDemoComplete)} className={primaryButton}>체험 결제 완료하기</button>
                </>
              )}
            </>
          )}
          {isDemoComplete && !checkoutEndpoint && session?.user?.role === "CUSTOMER" && (
            <button type="button" className={primaryButton} disabled={connecting} onClick={submitDemo}>
              {connecting ? "확정 중…" : "데모 예약 확정"}
            </button>
          )}
          {error && <>
            <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>
            <button type="button" className="mt-3 text-sm underline" onClick={onEdit}>예약 내용 수정하기</button>
          </>}
        </div>
      </aside>
    );
  }

  return (
    <aside className="self-start rounded-[2rem] bg-[#f7f1e8] p-4 sm:p-5">
      <div className="rounded-[1.7rem] bg-white p-6">
        <h2 className="text-sm font-semibold text-[#a94444]">{payment.total ? payment.label : "무료 예약"}</h2>
        <p className="mt-2 text-3xl font-semibold tabular-nums">{estimatedAmount}</p>
        <p className="mt-2 text-sm text-stone-600">{menu ? "주문 금액 전액 선결제" : payment.total ? "1인 " + perPerson + " × " + draft.partySize + "명" : "방문 후 매장에서 결제합니다."}</p>
        <RefundTerms payment={payment}/>
        <p className="mt-4 border-t border-stone-100 pt-4 text-sm leading-6 text-stone-600">
          {draft.autoAssignSeats !== false ? "예약 확정 시 인원에 맞는 가장 작은 빈 테이블을 자동 배정합니다." : "예약 확정 후 매장에서 테이블을 직접 배정합니다."}
        </p>
        <button type="button" onClick={onEdit} className="mt-5 w-full rounded-full bg-[#dd6b6b] px-5 py-3 text-sm font-semibold text-white hover:bg-[#c85858] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf4f4f]">예약 내용 수정하기</button>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <button type="button" disabled={connecting} onClick={() => validateAndContinue(payment.total ? onContinue : submitDemo)} className={primaryButton}>{payment.total ? "결제로 이동" : "예약 확정하기"}</button>
      </div>
    </aside>
  );
}
