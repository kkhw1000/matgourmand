export const periods = ["방문 24시간 이상 전", "방문 3시간 이상 ~ 24시간 미만 전", "방문 3시간 미만 전", "노쇼"];
export const defaultPolicy = { enabled: true, amount: 10000, rates: [100, 50, 0, 0] };

export function validatePolicy(policy) {
  if (typeof policy?.enabled !== "boolean" || !Number.isSafeInteger(policy.amount) ||
      policy.amount < 1 || policy.amount > 10000000) {
    throw new Error("1인당 예약금은 1원부터 1,000만 원까지 정수로 입력해 주세요.");
  }
  if (!Array.isArray(policy.rates) || policy.rates.length !== periods.length ||
      !policy.rates.every(rate => Number.isInteger(rate) && rate >= 0 && rate <= 100 && rate % 5 === 0)) {
    throw new Error("환불률은 0~100% 사이에서 5% 단위로 설정해 주세요.");
  }
}

export function paymentFor({ reservationMode = "SEAT_ONLY", refundPolicy = defaultPolicy, partySize, menuItems = [] }) {
  const seats = reservationMode === "SEAT_ONLY";
  const total = seats ? (refundPolicy.enabled ? partySize * refundPolicy.amount : 0)
    : menuItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  return { total, label: seats ? "예약금" : "메뉴 선결제", rates: total ? refundPolicy.rates : [] };
}

export function checkPayment(expected, actual) {
  if (expected && JSON.stringify(expected) !== JSON.stringify(actual)) {
    throw new Error("결제 금액 또는 환불 정책이 변경되었습니다. 예약 내용을 수정해 주세요.");
  }
}

export function refundFor(reservation, action, owner, now = Date.now()) {
  const { total, rates } = reservation.payment;
  const hours = (Date.parse(reservation.reservationTime) - now) / 3600000;
  const index = action === "no-show" ? 3 : hours >= 24 ? 0 : hours >= 3 ? 1 : 2;
  const rate = owner && action === "cancel" ? 100 : rates[index];
  return { rate, amount: Math.floor(total / 100) * rate + Math.floor((total % 100) * rate / 100) };
}

export const won = amount => amount.toLocaleString("ko-KR") + "원";
