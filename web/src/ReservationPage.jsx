import { PaymentSummary } from "./RefundPolicy.jsx";
import useReservationRefresh from "./useReservationRefresh";
import ReservationMenuSummary from "./ReservationMenuSummary";
import { useEffect, useRef, useState } from "react";
import { apiRequest, authHeaders } from "./api";
import ReservationDeposit, { formatEstimatedDeposit } from "./ReservationDeposit";
import { CustomerNoticeHistory } from "./CustomerNoticeContent";

const statusLabels = { CONFIRMED: "예약 확정", SEATED: "이용 중", COMPLETED: "이용 완료", CANCELED: "예약 취소", NO_SHOW: "미방문" };

const statusGuides = {
  CONFIRMED: "예약이 확정되었습니다. 방문 일시를 다시 확인해 주세요.",
  SEATED: "현재 매장을 이용 중입니다. 즐거운 식사 되세요.",
  COMPLETED: "이용이 완료되었습니다. 방문해 주셔서 감사합니다.",
  CANCELED: "취소된 예약입니다.",
  NO_SHOW: "미방문으로 처리되었습니다. 문의 사항은 매장으로 연락해 주세요."
};

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
    hour: "numeric",
    minute: "2-digit",
    hour12: true
  }).format(date);
}

export default function ReservationPage({ reservationId, isComplete = false, draft, session, navigate, header }) {
  const isPreview = reservationId === "preview";
  const isPayment = reservationId === "payment";
  const isDemoComplete = reservationId === "payment/demo-complete";
  const hasDemoCompletion = isDemoComplete && Boolean(draft && session?.accessToken);
  const isDraftPage = isPreview || isPayment || isDemoComplete;
  const detailReturnPath = draft?.returnTo?.startsWith("/stores/") ? draft.returnTo : null;
  const [reloadKey] = useReservationRefresh();
  const [reservation, setReservation] = useState(null);
  const [loading, setLoading] = useState(!isDraftPage && Boolean(session?.accessToken));
  const [error, setError] = useState("");
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const [cancelSuccess, setCancelSuccess] = useState(false);
  const cancelDialogRef = useRef(null);
  const cancelingRef = useRef(false);
  const demoCompletionHeadingRef = useRef(null);
  cancelingRef.current = canceling;

  useEffect(() => {
    if (hasDemoCompletion) demoCompletionHeadingRef.current?.focus();
  }, [hasDemoCompletion]);

  useEffect(() => {
    if (isDraftPage || !session?.accessToken) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    apiRequest(`/api/reservations/${encodeURIComponent(reservationId)}?includeCustomerNotices=1`, {
      headers: authHeaders(session),
      signal: controller.signal
    })
      .then(result => { if (!controller.signal.aborted) setReservation(result); })
      .catch((requestError) => {
        if (requestError.name !== "AbortError") {
          setError(requestError instanceof TypeError ? "서버에 연결할 수 없습니다." : requestError.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [isDraftPage, reservationId, session?.accessToken, reloadKey]);

  useEffect(() => {
    if (!showCancelDialog) return;
    const previousFocus = document.activeElement;
    cancelDialogRef.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !cancelingRef.current) setShowCancelDialog(false);
      if (event.key !== "Tab") return;
      const buttons = cancelDialogRef.current?.querySelectorAll('button:not([disabled])');
      if (!buttons?.length) return;
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (document.activeElement === cancelDialogRef.current || event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => { document.removeEventListener("keydown", handleKeyDown); previousFocus?.focus?.(); };
  }, [showCancelDialog]);

  const cancelReservation = async () => {
    if (!reservation || canceling) return;
    setCanceling(true);
    setCancelError("");
    try {
      const result = await apiRequest(`/api/reservations/${reservation.id}/cancel`, {
        method: "PUT",
        headers: authHeaders(session)
      });
      setReservation(current => ({ ...result, customerNotices: current?.customerNotices ?? [] }));
      setCancelSuccess(true);
      setShowCancelDialog(false);
    } catch (requestError) {
      setCancelError(requestError instanceof TypeError ? "서버에 연결할 수 없습니다." : requestError.message);
    } finally {
      setCanceling(false);
    }
  };

  const details = isDraftPage
    ? draft && {
        storeName: draft.storeName,
        region: draft.region,
        theme: draft.theme,
        dateTime: `${draft.date}T${draft.time}:00`,
        partySize: draft.partySize,
        durationMinutes: draft.durationMinutes ?? 120,
        requestNote: draft.requestNote
      }
    : reservation
      ? {
          storeName: reservation.storeName,
          dateTime: reservation.reservationTime,
          partySize: reservation.partySize,
          durationMinutes: reservation.durationMinutes ?? 120,
          requestNote: reservation.requestNote,
          customerName: reservation.customerName
        }
      : null;
  const showCompletion = isComplete && reservation?.status === "CONFIRMED";
  const returnPath = isDemoComplete ? "/reservations/payment" : isPayment ? "/reservations/preview" : isPreview ? "/" : "/reservations";
  const returnLabel = isDemoComplete ? "결제 화면으로 돌아가기" : isPayment ? "예약 내용으로 돌아가기" : isPreview ? "식당 목록으로 돌아가기" : "내 예약으로 돌아가기";

  return (
    <div className="min-h-screen bg-[#fffaf6] text-stone-900">
      <div className="mx-auto max-w-6xl px-4 pb-14 pt-5 sm:px-6 lg:px-8">
        {header}
        <main className="mt-5">
          <button type="button" onClick={() => navigate(returnPath)} className="rounded-lg py-2 text-sm font-semibold text-stone-600 hover:text-[#a94444] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf4f4f]">← {returnLabel}</button>

          {hasDemoCompletion ? (
            <section aria-labelledby="demo-completion-title" className="mt-4 rounded-[2rem] border border-emerald-200 bg-[#f0faf3] p-6 sm:p-9">
              <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-5 lg:items-center">
                <div className="flex min-w-0 items-start gap-4 sm:items-center">
                  <span aria-hidden="true" className="reservation-demo-success-mark grid size-12 shrink-0 place-items-center rounded-full bg-emerald-700 text-white sm:size-15" />
                  <div>
                    <h1 id="demo-completion-title" ref={demoCompletionHeadingRef} tabIndex={-1} aria-describedby="demo-completion-description" className="rounded-md text-2xl font-semibold tracking-tight text-emerald-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 sm:text-4xl">체험 결제 완료</h1>
                    <p id="demo-completion-description" className="mt-2 text-sm leading-6 text-emerald-950">실제 결제는 이루어지지 않았어요. 데모 예약 확정 버튼을 누르면 예약이 확정됩니다.</p>
                  </div>
                </div>
                <dl className="rounded-2xl border border-emerald-200 bg-white px-4 py-3 sm:px-5">
                  <dt className="text-sm font-semibold text-emerald-800">체험 금액</dt>
                  <dd className="mt-1 text-2xl font-semibold tracking-tight text-emerald-950 tabular-nums sm:text-3xl">{formatEstimatedDeposit(draft)}</dd>
                </dl>
              </div>
            </section>
          ) : <section className="mt-4 overflow-hidden rounded-[2rem] border border-[#f0dfcf] bg-[linear-gradient(135deg,#fff8ef_0%,#f4dacd_100%)] p-6 shadow-[0_24px_60px_rgba(122,73,34,0.08)] sm:p-9">
            <p className="text-sm font-semibold tracking-[0.14em] text-[#a94444]">RESERVATION</p>
            <h1 className="mt-3 font-['Cormorant_Garamond'] text-4xl font-semibold leading-tight sm:text-5xl">
              {isDemoComplete ? "체험 결제 결과" : isPayment ? "예약 결제" : isPreview ? "예약 내용을 확인해 주세요." : showCompletion ? "예약이 확정됐어요." : "예약 상세"}
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-stone-700 sm:text-base">
              {isDemoComplete ? "실제 결제는 이루어지지 않았어요. 데모 예약 확정 버튼을 누르면 예약이 확정됩니다."
                : isPayment ? "예약 내용과 결제 금액을 확인한 후 결제를 진행해 주세요."
                : isPreview ? "선택한 날짜와 인원, 요청 사항을 한 번 더 살펴보세요. 이 화면은 예약 확정 전 미리보기입니다."
                : showCompletion ? `데모 예약 번호 #${reservationId} · 방문 일시와 테이블 배정 상태를 확인해 주세요.` : "예약 정보와 현재 상태를 확인할 수 있습니다."}
            </p>
          </section>}

          {!isDraftPage && !session ? (
            <section className="mt-5 rounded-[2rem] bg-white p-7 text-center shadow-sm">
              <h2 className="text-xl font-semibold">로그인이 필요합니다</h2>
              <p className="mt-2 text-sm text-stone-500">예약 상세는 본인 계정으로 로그인한 뒤 확인할 수 있어요.</p>
              <button type="button" onClick={() => navigate("/login")} className="mt-5 rounded-full bg-[#dd6b6b] px-6 py-3 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf4f4f]">로그인</button>
            </section>
          ) : !isDraftPage && loading ? (
            <p role="status" className="mt-5 rounded-[2rem] bg-white p-8 text-center text-stone-600">예약 정보를 불러오는 중입니다...</p>
          ) : (!isDraftPage && error) || !details ? (
            <section className="mt-5 rounded-[2rem] bg-white p-8 text-center shadow-sm">
              <h2 className="text-xl font-semibold">예약 정보를 표시할 수 없어요</h2>
              <p role="alert" className="mt-2 text-sm text-stone-500">{(!isDraftPage && error) || "확인할 예약 내용이 없습니다. 식당을 선택해 다시 진행해 주세요."}</p>
            </section>
          ) : (
            <div className="mt-5 grid gap-5 lg:grid-cols-[1.3fr_0.7fr]">
              <section className="rounded-[2rem] border border-stone-100 bg-white p-6 shadow-[0_14px_40px_rgba(15,23,42,0.05)] sm:p-8">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 pb-6">
                  <div>
                    <p className="text-sm font-semibold text-[#a94444]">{isPreview ? "예약 전 확인" : isDraftPage ? "예약 요약" : `예약 번호 #${reservation.id}`}</p>
                    <h2 className="mt-2 text-2xl font-semibold">{details.storeName}</h2>
                    {details.region && <p className="mt-1 text-sm text-stone-500">서울 {details.region} · {details.theme}</p>}
                  </div>
                  <span className={`rounded-full px-4 py-2 text-sm font-semibold ${["CANCELED", "NO_SHOW"].includes(reservation?.status) ? "bg-stone-100 text-stone-600" : "bg-[#fff1ef] text-[#a94444]"}`}>
                    {isDemoComplete ? "체험용" : isDraftPage ? "확정 전" : statusLabels[reservation.status] || reservation.status}
                  </span>
                </div>

                <dl className="grid gap-5 py-6 sm:grid-cols-2">
                  <div><dt className="text-sm text-stone-500">방문 일시</dt><dd className="mt-2 font-semibold">{formatDateTime(details.dateTime)}</dd></div>
                  <div><dt className="text-sm text-stone-500">방문 인원</dt><dd className="mt-2 font-semibold">{details.partySize}명</dd></div>
                  <div><dt className="text-sm text-stone-500">테이블 이용 시간</dt><dd className="mt-2 font-semibold">{details.durationMinutes}분</dd></div>
                  {reservation?.tableSeats && ["CONFIRMED", "SEATED"].includes(reservation.status) && (
                    <div><dt className="text-sm text-stone-500">배정 테이블</dt><dd className="mt-2 font-semibold">{reservation.tableSeats}인용 · {reservation.tableNumber}번</dd></div>
                  )}
                  {reservation?.status === "CONFIRMED" && !reservation.tableSeats && (
                    <div><dt className="text-sm text-stone-500">테이블 배정</dt><dd className="mt-2 font-semibold">매장에서 배정 예정</dd></div>
                  )}
                  {details.customerName && <div><dt className="text-sm text-stone-500">예약자</dt><dd className="mt-2 font-semibold">{details.customerName}</dd></div>}
                  {!isDraftPage && <div><dt className="text-sm text-stone-500">예약 일시</dt><dd className="mt-2 font-semibold">{formatDateTime(reservation.createdAt)}</dd></div>}
                </dl>
                {!isDraftPage && <PaymentSummary reservation={reservation}/>}
                <ReservationMenuSummary menuItems={isDraftPage ? draft.menuItems : reservation.menuItems} />
                <div className="border-t border-stone-100 pt-6">
                  <h3 className="text-sm font-semibold">요청 사항</h3>
                  <p className="mt-2 rounded-[1.4rem] bg-[#fbf6f0] p-4 text-sm leading-6 text-stone-700">{details.requestNote || "요청 사항이 없습니다."}</p>
                </div>
                {!isDraftPage && <CustomerNoticeHistory notices={reservation.customerNotices}/>}
              </section>

              {isDraftPage ? (
                <ReservationDeposit
                  key={reservationId}
                  session={session}
                  onSubmitted={id => navigate(`/reservations/${id}/complete`)}
                  draft={draft}
                  isPayment={isPayment}
                  isDemoComplete={isDemoComplete}
                  onDemoComplete={() => navigate("/reservations/payment/demo-complete")}
                  onContinue={() => navigate("/reservations/payment")}
                  onEdit={() => navigate(detailReturnPath ? `${detailReturnPath}/reserve` : `/?store=${encodeURIComponent(draft.storeId)}`)}
                />
              ) : <aside className="self-start rounded-[2rem] bg-[#f7f1e8] p-4 sm:p-5">
                <div className="rounded-[1.7rem] bg-white p-6">
                  <p className="text-sm font-semibold text-[#a94444]">안내</p>
                  <h2 className="mt-2 text-lg font-semibold">예약 상태를 확인해 주세요</h2>
                  <p className="mt-3 text-sm leading-6 text-stone-600">
                    {statusGuides[reservation.status]}
                  </p>
                  {cancelSuccess && <p role="status" className="mt-4 rounded-xl bg-[#fff1ef] p-3 text-sm text-[#a94444]">예약이 취소되었습니다.</p>}
                  {reservation.status === "CONFIRMED" && new Date(reservation.reservationTime) > new Date() && <button type="button" onClick={() => { setCancelError(""); setShowCancelDialog(true); }} className="mt-5 w-full rounded-full border border-[#dd6b6b] px-5 py-3 text-sm font-semibold text-[#a94444] hover:bg-[#fff1ef] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf4f4f]">예약 취소</button>}
                  <button type="button" onClick={() => navigate("/reservations")} className="mt-3 w-full rounded-full bg-[#fbf6f0] px-5 py-3 text-sm font-semibold text-stone-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf4f4f]">내 예약 목록</button>
                </div>
              </aside>}
            </div>
          )}
        </main>
      </div>
      {showCancelDialog && <div className="fixed inset-0 z-50 flex items-center justify-center p-4"><button type="button" aria-label="취소 확인 창 닫기" onClick={() => !canceling && setShowCancelDialog(false)} className="absolute inset-0 bg-stone-950/60" /><section ref={cancelDialogRef} tabIndex={-1} role="alertdialog" aria-modal="true" aria-labelledby="cancel-title" aria-describedby="cancel-description" className="relative w-full max-w-md rounded-[2rem] bg-white p-6 shadow-[0_30px_100px_rgba(28,20,16,0.35)] outline-none"><h2 id="cancel-title" className="text-xl font-semibold">예약을 취소할까요?</h2><p id="cancel-description" className="mt-3 text-sm leading-6 text-stone-600">{reservation?.storeName} · {formatDateTime(reservation?.reservationTime)} 예약이 취소됩니다.</p><PaymentSummary reservation={reservation} action="cancel"/>{cancelError && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{cancelError}</p>}<div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={() => setShowCancelDialog(false)} disabled={canceling} className="rounded-full bg-stone-100 px-5 py-3 text-sm font-semibold text-stone-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf4f4f]">돌아가기</button><button type="button" onClick={cancelReservation} disabled={canceling} className="rounded-full bg-[#dd6b6b] px-5 py-3 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf4f4f] disabled:cursor-wait disabled:opacity-60">{canceling ? "취소 처리 중..." : "예약 취소하기"}</button></div></section></div>}
    </div>
  );
}
