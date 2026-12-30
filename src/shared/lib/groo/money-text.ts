import { dsMoney } from "@/shared/ds/i18n";
import { MINUS, minusOf, plusOf } from "@/shared/lib/groo/format";
import {
  HIDE_AMOUNTS_MASK,
  useHideAmounts,
} from "@/shared/lib/groo/hide-amounts-core";
import type { HideCardKey } from "@/shared/lib/groo/hide-amounts-cards";

/*
 * 금액 글 — ds 부품에 글로 넘긴다(쉼표 뒤 줄바꿈 · 원까지). 가리면 점(HIDE_AMOUNTS_MASK).
 */

/** 원까지, 빼기는 U+2212 */
export const won = (n: number) => (n < 0 ? MINUS : "") + dsMoney(Math.abs(n));
/** 크기만 든 지출 값 — 0 은 부호 없이, 음수(선결제)는 "+" */
export const wonOut = (n: number) => minusOf(n) + dsMoney(Math.abs(n));
/** 크기만 든 수입 값 — 0 은 부호 없이 */
export const wonIn = (n: number) => plusOf(n) + dsMoney(Math.abs(n));

/** 금액 글 가리개 — 부르면 글(가렸으면 점), `hidden` 은 지금 가렸는지(막대의 접근성 값처럼 글이 아닌 자리에서 금액을 뺄 때) */
export type Masker = ((text: string) => string) & { readonly hidden: boolean };

/** 가렸는지로 가리개를 만든다 */
export function masker(hidden: boolean): Masker {
  return Object.assign((text: string) => (hidden ? HIDE_AMOUNTS_MASK : text), {
    hidden,
  });
}

/** 카드가 가려졌으면 점(HIDE_AMOUNTS_MASK), 아니면 만든 글 */
export function useMasked(
  card: HideCardKey,
  kind?: "income" | "expense" | "net",
): Masker {
  return masker(useHideAmounts(card, kind));
}
