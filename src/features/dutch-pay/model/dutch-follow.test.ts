// 거래 금액을 고친 뒤 "더치페이도 바꿀까요?" — 물을 대상 · 이미 낸 사람 셈 · 상태 열고 닫기
import { describe, expect, it } from "vitest";
import type { DutchPay, DutchPayParticipant } from "@/entities/dutch-pay";
import {
  closeDutchFollow,
  dutchFollowTargets,
  openDutchFollow,
  paidOthersCount,
} from "./dutch-follow";

const person = (over: Partial<DutchPayParticipant>): DutchPayParticipant => ({
  rowId: 1,
  userRowId: null,
  participantName: "A",
  amount: 10000,
  isPayer: false,
  isPaid: false,
  paidAt: null,
  ...over,
});

// 지어낸 값
const dutch = (over: Partial<DutchPay>): DutchPay => ({
  rowId: 1,
  userRowId: 1,
  sourceExpenseRowId: 50,
  title: "저녁",
  description: null,
  totalAmount: 30000,
  currency: "KRW",
  splitMethod: "EQUAL",
  dutchPayDate: "2026-12-01",
  isSettled: false,
  participants: [],
  createAt: "",
  modifyAt: "",
  ...over,
});

describe("dutchFollowTargets", () => {
  it("이 거래로 만든 것 중 총액이 새 금액과 다른 것만", () => {
    const list = [
      dutch({ rowId: 1, totalAmount: 30000 }),
      dutch({ rowId: 2, totalAmount: 45000 }),
      dutch({ rowId: 3, sourceExpenseRowId: 51 }),
      dutch({ rowId: 4, sourceExpenseRowId: null }),
    ];
    expect(dutchFollowTargets(list, 50, 45000).map((d) => d.rowId)).toEqual([
      1,
    ]);
  });

  it("정산이 끝난 건은 빼고, 끝난 것뿐이면 묻지 않는다(빈 목록)", () => {
    const list = [
      dutch({ rowId: 1, isSettled: true }),
      dutch({ rowId: 2 }),
      dutch({ rowId: 3, isSettled: true }),
    ];
    expect(dutchFollowTargets(list, 50, 45000).map((d) => d.rowId)).toEqual([
      2,
    ]);
    expect(dutchFollowTargets([dutch({ isSettled: true })], 50, 45000)).toEqual(
      [],
    );
  });

  it("모두 이미 새 금액이면 묻지 않는다(빈 목록)", () => {
    expect(
      dutchFollowTargets([dutch({ totalAmount: 45000 })], 50, 45000),
    ).toEqual([]);
  });
});

describe("paidOthersCount", () => {
  it("결제자는 빼고 낸 사람만, 여러 더치페이는 더한다", () => {
    const a = dutch({
      participants: [
        person({ isPayer: true, isPaid: true }),
        person({ isPaid: true }),
        person({ isPaid: false }),
      ],
    });
    const b = dutch({ participants: [person({ isPaid: true })] });
    expect(paidOthersCount([a])).toBe(1);
    expect(paidOthersCount([a, b])).toBe(2);
  });
});

describe("openDutchFollow / closeDutchFollow", () => {
  it("열고 닫아도 던지지 않는다", () => {
    openDutchFollow({
      expenseRowId: 50,
      expenseType: "EXPENSE",
      to: 45000,
      targets: [dutch({})],
    });
    closeDutchFollow();
  });
});
