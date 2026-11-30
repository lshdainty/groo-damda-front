/**
 * 하루 요금 상한 — 글자로 받고 글자로 보낸다(약속 §0: `"0.30"`). 비교는 센트 단위 정수로만 한다(float 없음).
 *
 * 백엔드 규칙(`requireCostInRange`): 0 초과 ~ `dailyCostMax`, 소수 둘째 자리까지. 머리말 모양 `\d{1,3}(\.\d{1,2})?`.
 */
export const COST_MIN = "0.01";
/** 기본값 — 약속 §2 "resetDailyCostLimit: true 면 기본값(0.30)". 상태에 따로 오지 않는다 */
export const COST_DEFAULT = "0.30";

const SHAPE = /^(\d{1,3})(?:\.(\d{0,2}))?$/;

/** "0.3" → 30, "1." → 100, "1.234" → null. 정수 센트(문자열 조립이라 오차가 없다) */
export function toCents(text: string): number | null {
  const m = SHAPE.exec(text.trim());
  if (!m) return null;
  const frac = (m[2] ?? "").padEnd(2, "0");
  return Number(m[1]) * 100 + Number(frac);
}

/** 센트 → "0.30" */
export function fromCents(cents: number): string {
  const whole = Math.floor(cents / 100);
  const frac = String(cents % 100).padStart(2, "0");
  return `${whole}.${frac}`;
}

/** 화면 글 "$0.30" — 서버 글자를 둘째 자리로 맞춰 앞에 $ */
export function dollars(text: string): string {
  const c = toCents(text);
  return `$${c == null ? text : fromCents(c)}`;
}

export type CostProblem = "format" | "range";

/** 맞으면 `{ value: "0.30" }`(보낼 글자), 틀리면 `{ problem }` */
export function checkCost(
  text: string,
  max: string,
): { value: string } | { problem: CostProblem } {
  const c = toCents(text);
  if (c == null) return { problem: "format" };
  const maxCents = toCents(max) ?? 100;
  if (c < (toCents(COST_MIN) ?? 1) || c > maxCents) return { problem: "range" };
  return { value: fromCents(c) };
}
