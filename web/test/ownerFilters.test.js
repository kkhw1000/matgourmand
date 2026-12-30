import test from "node:test";
import assert from "node:assert/strict";
import { filterReservations, groupReservationsByDate } from "../src/ownerFilters.js";

const now = Date.parse("2026-12-20T10:00:00+09:00");
const rows = ["2026-12-13", "2026-12-14", "2026-12-20", "2026-12-21"].map((date, index) => ({
  id: index - 2, reservationTime: date + "T11:00:00",
  customerPhone: "010-1234-5678", customerName: "홍 길동",
  status: index < 2 ? "CANCELED" : "CONFIRMED"
}));
const search = (criteria, status = "ALL") => filterReservations(rows, criteria, status, now);
const ids = (criteria, status) => search(criteria, status).visible.map(row => row.id);

test("전체 기간에서는 과거 취소 기록을 제외하며 명시적 기간에서 검색한다", () => {
  const past = { period: "기간 선택", startDate: "2026-12-13", endDate: "2026-12-14" };
  assert.deepEqual(ids({}), [0, 1]);
  assert.deepEqual(ids({ query: "#-2" }), []);
  assert.deepEqual(ids({ ...past, query: "#-2" }), [-2]);
  assert.deepEqual(ids({ query: "없는 이름" }), []);
  assert.deepEqual(ids({ ...past, query: "홍길동" }, "CANCELED"), [-1, -2]);
});

test("이번 주는 오늘부터 일요일까지만 표시하고 날짜 범위와 전화번호를 결합한다", () => {
  const criteria = { period: "이번 주", query: "56-78" };
  assert.deepEqual(ids(criteria, "CANCELED"), []);
  assert.deepEqual(search(criteria).counts, { ALL: 1, CONFIRMED: 1 });
  assert.deepEqual(ids({ period: "오늘" }), [0]);
  assert.deepEqual(ids({ period: "내일" }), [1]);
  assert.deepEqual(ids({ period: "기간 선택", startDate: "2026-12-13", endDate: "2026-12-13", query: "01012345678" }), [-2]);
  assert.deepEqual(ids({ period: "기간 선택", startDate: "2026-12-14", endDate: "2026-12-20" }), [0, -1]);
  assert.deepEqual(ids({ period: "기간 선택", startDate: "2026-12-20", endDate: "2026-12-21" }), [0, 1]);
});

test("기본 기간에는 입장 날짜에 관계없이 이용 중인 손님을 표시하고 퇴점하면 제외한다", () => {
  const bookings = [
    { id: 1, reservationTime: "2026-12-18T18:00:00", status: "SEATED" },
    { id: 2, reservationTime: "2026-12-19T23:00:00", status: "SEATED" },
    { id: 3, reservationTime: "2026-12-19T18:00:00", status: "COMPLETED" },
    { id: 4, reservationTime: "2026-12-20T09:00:00", status: "SEATED" }
  ];
  const criteria = { period: "전체 기간" };
  const { visible, counts } = filterReservations(bookings, criteria, "SEATED", now);
  assert.deepEqual(visible.map(row => row.id), [1, 2, 4]);
  assert.deepEqual(counts, { ALL: 3, SEATED: 3 });
  assert.deepEqual(filterReservations(bookings, {}, "SEATED", now).visible.map(row => row.id), [1, 2, 4]);
  assert.deepEqual(filterReservations(bookings, criteria, "ALL", now).visible.map(row => row.id), [1, 2, 4]);
  assert.deepEqual(filterReservations(bookings, { period: "오늘" }, "SEATED", now).visible.map(row => row.id), [4]);
  assert.deepEqual(filterReservations(bookings, { period: "기간 선택", startDate: "2026-12-19", endDate: "2026-12-19" }, "SEATED", now).visible.map(row => row.id), [2]);
  const afterCheckout = bookings.map(row => row.id === 2 ? { ...row, status: "COMPLETED" } : row);
  const result = filterReservations(afterCheckout, criteria, "SEATED", now);
  assert.deepEqual(result.visible.map(row => row.id), [1, 4]);
  assert.deepEqual(result.counts, { ALL: 2, SEATED: 2 });
});

test("어제 이전 미입장 확정은 기간을 지정한 전체 상태에서만 조회한다", () => {
  const bookings = rows.map(row => ({ ...row, status: "CONFIRMED" }));
  const range = { period: "기간 선택", startDate: "2026-12-13", endDate: "2026-12-21" };
  assert.equal(filterReservations(bookings, {}, "ALL", now).visible.length, 2);
  assert.equal(filterReservations(bookings, range, "ALL", now).visible.length, 4);
  const { counts, visible } = filterReservations(bookings, range, "CONFIRMED", now);
  assert.deepEqual(counts, { ALL: 4, CONFIRMED: 2 });
  assert.deepEqual(visible.map(row => row.id), [0, 1]);
});

test("미확인 예약 전체 기간은 이전 미입장 확정과 앞으로의 예약을 함께 표시한다", () => {
  const bookings = rows.map(row => ({ ...row, status: "CONFIRMED" }));
  const future = { ...bookings[0], id: 2, reservationTime: "2026-12-27T11:00:00" };
  const criteria = { period: "전체 기간" };
  const { visible, counts } = filterReservations([...bookings, future], criteria, "ALL", now, true);
  assert.deepEqual(visible.map(row => row.id), [0, 1, 2, -1, -2]);
  assert.deepEqual(counts, { ALL: 5, CONFIRMED: 5 });
  assert.deepEqual(filterReservations([...bookings, future], { period: "오늘" }, "ALL", now, true).visible.map(row => row.id), [0]);
});

test("같은 방문일의 예정·이전 예약은 한 그룹으로 묶고 진행 중인 예약의 날짜를 우선 유지한다", () => {
  const bookings = [
    { id: 1, reservationTime: "2026-12-19T23:00:00", status: "SEATED" },
    { id: 2, reservationTime: "2026-12-20T18:00:00", status: "CONFIRMED" },
    { id: 3, reservationTime: "2026-12-21T18:00:00", status: "CONFIRMED" },
    { id: 4, reservationTime: "2027-01-05T18:00:00", status: "CONFIRMED" },
    { id: 5, reservationTime: "2026-12-20T09:00:00", status: "COMPLETED" },
    { id: 6, reservationTime: "2026-12-19T18:00:00", status: "CANCELED" },
    { id: 7, reservationTime: "2026-12-18T18:00:00", status: "COMPLETED" }
  ];
  const sorted = bookings.sort((a, b) => a.reservationTime.localeCompare(b.reservationTime));
  const { visible } = filterReservations(sorted, { period: "기간 선택", startDate: "2026-12-18", endDate: "2027-01-05" }, "ALL", now);
  const groups = groupReservationsByDate(visible, now);
  assert.deepEqual(groups.map(group => group.rows.map(row => row.id)), [[1, 6], [2, 5], [3], [4], [7]]);
  assert.deepEqual(groups.map(group => group.tag), ["", "오늘", "내일", "", ""]);
  assert.equal(groups[1].label, "12월 20일 일요일");
  assert.equal(groups[3].label, "2027년 1월 5일 화요일");
  const secondPage = groupReservationsByDate(groups.flatMap(group => group.rows).slice(3), now);
  assert.equal(secondPage[0].label, groups[1].label);
  assert.deepEqual(secondPage[0].rows.map(row => row.id), [5]);
});

test("서울 자정 이후 전체 기간과 이번 주는 어제 이전을 제외하고 날짜 범위의 양 끝은 포함한다", () => {
  const seoulMonday = Date.parse("2026-12-20T15:05:00Z");
  const bookings = ["2026-12-20T23:59:00", "2026-12-21T00:00:00", "2026-12-27T23:59:00", "2026-12-28T00:00:00"].map((reservationTime, id) => ({ id, reservationTime, status: "CONFIRMED" }));
  const visible = (criteria, status = "ALL") => filterReservations(bookings, criteria, status, seoulMonday).visible.map(row => row.id);
  assert.deepEqual(visible({ period: "전체 기간" }), [1, 2, 3]);
  assert.deepEqual(visible({ period: "이번 주" }), [1, 2]);
  const range = { period: "기간 선택", startDate: "2026-12-20", endDate: "2026-12-21" };
  assert.deepEqual(visible(range), [1, 0]);
  assert.deepEqual(visible(range, "CONFIRMED"), [1]);
});

test("연도 경계에서도 서울 기준 오늘과 내일로 표시하고 다른 해에는 연도를 포함한다", () => {
  const yearEnd = Date.parse("2026-12-31T16:00:00Z");
  const groups = groupReservationsByDate([
    { reservationTime: "2026-12-31T18:00:00" },
    { reservationTime: "2027-01-01T18:00:00" },
    { reservationTime: "2027-01-02T18:00:00" }
  ], yearEnd);
  assert.deepEqual(groups.map(group => [group.label, group.tag]), [
    ["2026년 12월 31일 목요일", ""], ["1월 1일 금요일", "오늘"], ["1월 2일 토요일", "내일"]
  ]);
});
