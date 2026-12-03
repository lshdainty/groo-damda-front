// 반복 거래 금액의 부호 · 색 — 0 은 부호 없이 "0원" 이고, 0 원 수입은 fg-brand 가 아니라 fg-neutral 이다
// ("+" 와 fg-brand 는 짝 — DESIGN.desk.md 「금액 색」).
import { describe, expect, it } from "vitest";
import type { RecurringTransaction } from "@/entities/recurring-transaction";
import { MINUS } from "@/shared/lib/groo/format";
import { recurringAmountTone } from "./recurring-format";

const rec = (o: Partial<RecurringTransaction>) =>
  ({ expenseType: "EXPENSE", amount: 1000, ...o }) as RecurringTransaction;

describe("recurringAmountTone", () => {
  it("지출 − · fg-neutral, 수입 + · fg-brand, 이체는 부호 없이 fg-neutral", () => {
    expect(recurringAmountTone(rec({}))).toEqual({
      sign: MINUS,
      className: "text-fg-neutral",
    });
    expect(recurringAmountTone(rec({ expenseType: "INCOME" }))).toEqual({
      sign: "+",
      className: "text-fg-brand",
    });
    expect(recurringAmountTone(rec({ expenseType: "TRANSFER" }))).toEqual({
      sign: "",
      className: "text-fg-neutral",
    });
  });

  it("금액 0 은 지출 · 수입 모두 부호 없이 fg-neutral", () => {
    expect(recurringAmountTone(rec({ amount: 0 }))).toEqual({
      sign: "",
      className: "text-fg-neutral",
    });
    expect(
      recurringAmountTone(rec({ amount: 0, expenseType: "INCOME" })),
    ).toEqual({ sign: "", className: "text-fg-neutral" });
  });
});
