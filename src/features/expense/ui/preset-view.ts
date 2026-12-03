import { dsMoney } from "@/shared/ds/i18n";
import { amountToneClass, kindSign } from "@/shared/lib/groo/format";
import type { ExpenseTemplate } from "@/entities/expense-template";

/** 고정 금액이 켜져 있고 값이 있는가 — 서버 `resolveAmount`(고정 켬 ⇔ 금액 > 0)와 같은 뜻 */
export const presetHasAmount = (p: ExpenseTemplate) =>
  p.lockAmount === "Y" && p.amount != null;

/** 프리셋 금액의 종류 — 부호 · 색은 이것으로 고른다 */
const presetKind = (p: ExpenseTemplate) =>
  p.expenseType === "TRANSFER"
    ? "transfer"
    : p.expenseType === "EXPENSE"
      ? "expense"
      : "income";

/** 금액 글 — 지출 "−" · 수입 "+" · 이체는 부호 없음. 원까지(dsMoney) */
export function presetAmountText(p: ExpenseTemplate): string | null {
  if (!presetHasAmount(p)) return null;
  return `${kindSign(presetKind(p), p.amount as number)}${dsMoney(p.amount as number)}`;
}

/** 금액 글 색 — 수입만 fg-brand, 지출 · 이체 · 0 원은 fg-neutral(list.md Suffix) */
export const presetAmountColor = (p: ExpenseTemplate) =>
  amountToneClass(presetKind(p), p.amount ?? 0);
