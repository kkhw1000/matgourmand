import { reservationEditTime } from "./reservationEdit.js";
import { tableName, tableKey } from "./tableNames.js";

export const noticeReasons = ["매장 운영시간 조정", "매장 사정", "매장 임시휴무", "재료 소진", "기타 직접 입력"];
export function noticeReason(input) {
  if (!noticeReasons.includes(input?.reason)) return "";
  return input.reason === "기타 직접 입력" ? typeof input.detail === "string" && input.detail.trim().length <= 300 ? input.detail.trim() : "" : input.reason;
}

export function noticeHasAccount(row) { return Number(row.customerId) > 0 && !row.ownerExample; }

export function bookingNoticeDetails(row, store) {
  return { reservationTime: row.reservationTime, partySize: row.partySize, table: tableName(row, store), tableKey: tableKey(row) };
}

export function noticeDetailsChanged(before, after) {
  return reservationEditTime(before.reservationTime) !== reservationEditTime(after.reservationTime) || before.partySize !== after.partySize || before.tableKey !== after.tableKey;
}

export function createCustomerNotice({ reservation, updated, store, notice, users, type }) {
  const reason = noticeReason(notice);
  if (!reason) throw new Error("고객 안내 사유를 선택해 주세요. 직접 입력은 300자 이내입니다.");
  const before = bookingNoticeDetails(reservation, store);
  const after = type === "CHANGED" ? bookingNoticeDetails(updated, store) : null;
  if (after && !noticeDetailsChanged(before, after)) throw new Error("변경된 예약 정보가 없습니다.");
  const delivered = noticeHasAccount(reservation) && users.some(user => user.id === reservation.customerId && user.role === "CUSTOMER");
  return { id: globalThis.crypto.randomUUID(), reservationId: reservation.id, storeId: reservation.storeId, storeName: reservation.storeName,
    customerId: delivered ? reservation.customerId : null, customerName: reservation.customerName, type, reason, before, after,
    at: new Date().toISOString(), delivery: delivered ? "DELIVERED" : "UNAVAILABLE", read: false };
}

const formatter = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const noticeDate = value => formatter.format(new Date(reservationEditTime(value)));
export const noticeTitle = type => type === "CHANGED" ? "예약 변경 안내" : "예약 취소 안내";
export const noticeMessage = type => type === "CHANGED" ? "매장에서 예약 정보를 변경했습니다. 변경된 방문 일정을 확인해 주세요." : "매장에서 예약을 취소했습니다. 이용에 불편을 드려 죄송합니다.";
