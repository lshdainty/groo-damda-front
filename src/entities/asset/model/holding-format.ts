/**
 * 보유종목 유형 표시 공용 규칙 — 편집 다이얼로그와 자산 상세가 같은 라벨·단위를 쓰게 한다.
 * (앱 `holding_format.dart` 미러)
 */
import { joinSign } from "@/shared/ds/i18n";
import type { HoldingType } from "./types";

/**
 * 유형별 수량 단위 i18n 키 — 주식 주 / 금 g / 코인 개. 입력 칸 뒤 단위(ko "주" · en "shares")로 쓴다.
 * 수량과 함께 보일 때는 {@link holdingQtyText} — 영어 주식 · 코인은 수에 맞춰 "1 share" · "20 shares" · "0.5 units" 로 띄어 쓴다.
 */
export const HOLDING_UNIT_KEY: Record<HoldingType, string> = {
  STOCK: "holdings.unitShares",
  GOLD: "holdings.unitGram",
  CRYPTO: "holdings.unitCount",
};

/**
 * 수량 + 단위 — 주식 ko "20주" · en "20 shares"(1 이면 "1 share" — i18next 복수형 `holdings.sharesQty_one` · `_other`),
 * 코인 ko "0.5개" · en "0.5 units"(1 이면 "1 unit" — `holdings.unitsQty_one` · `_other`), 금 ko "3.75g" · en "3.75 g"(`holdings.gramsQty` —
 * g 는 측정 단위 기호라 영어는 숫자와 띄운다. 붙이는 것은 통화 · 퍼센트 기호뿐. 연동 금 줄 `holdings.linkedGoldSub` 와 같은 꼴).
 * 영어 낱말 단위는 숫자와 띄우되 그 띄어쓰기는 U+00A0(끊기지 않는 띄어쓰기) — 값 하나가 두 줄로 갈리지 않는다(글 값에 들어 있다).
 * 영어 "20sh" 같은 줄임말을 쓰지 않는다(Writing — 줄임말 금지). `t` 는 `asset` 이름공간.
 */
export function holdingQtyText(
  t: (key: string, options?: { count?: number; n: string }) => string,
  q: string | number | null | undefined,
  type: HoldingType = "STOCK",
): string {
  const n = formatQty(q, type);
  if (type === "STOCK")
    return t("holdings.sharesQty", { count: qtyNumber(q) ?? 0, n });
  if (type === "CRYPTO")
    return t("holdings.unitsQty", { count: qtyNumber(q) ?? 0, n });
  return t("holdings.gramsQty", { n });
}

/** 유형 섹션 제목 i18n 키. 표시 순서도 이 배열을 따른다. */
export const HOLDING_TYPES: { type: HoldingType; labelKey: string }[] = [
  { type: "STOCK", labelKey: "holdings.typeStock" },
  { type: "GOLD", labelKey: "holdings.typeGold" },
  { type: "CRYPTO", labelKey: "holdings.typeCrypto" },
];

/**
 * 연동 금(금현물)의 시장 — KRX 금시장. 종목 마스터는 이 시장을 지정해야만 금 상품(금 99.99_1Kg · 미니금 99.99_100g)을 준다.
 * 연동 금 줄은 이 시장 + 상품 코드로 저장하고, 시세(g 당 원화) × 수량(g)으로 평가한다. 금은 시세만 있고 상세 · 호가 · 차트는 없다(서버 409).
 */
export const GOLD_MARKET_CODE = "KRX_GOLD";

/** 수량 입력 정규화 — 숫자와 소수점 1개만 남긴다(입력 중 '3.' 같은 중간 상태 허용). */
export function sanitizeQty(raw: string): string {
  const cleaned = raw.replace(/[^\d.]/g, "");
  const [head, ...rest] = cleaned.split(".");
  return rest.length > 0 ? `${head}.${rest.join("")}` : (head ?? "");
}

/**
 * 수량 문자열 → 숫자. 비었거나 '3.' 같은 중간 상태면 null.
 *
 * **표시·미리보기 전용** — JS number 는 십진 소수를 정확히 담지 못한다.
 * 서버로 보내는 값은 절대 이걸 거치지 말고 {@link normalizeQty} 로 문자열을 유지한다.
 */
export function qtyNumber(q?: string | number | null): number | null {
  const s = qtyText(q);
  if (!s) return null;
  const v = Number.parseFloat(s);
  return Number.isFinite(v) ? v : null;
}

/**
 * 수량류 값을 문자열로 맞춘다 — 서버가 숫자로 내려보내도 화면이 죽지 않게.
 *
 * 계약은 문자열이다(십진 자릿수 보존). 다만 표시 함수가 서버 응답을 그대로 받는 자리라,
 * 계약이 어긋난 순간 다이얼로그 전체가 흰 화면이 된다 — 여기서 흡수한다.
 */
function qtyText(q?: string | number | null): string {
  if (q == null) return "";
  return typeof q === "number" ? String(q) : q;
}

/**
 * 수량 문자열 → 서버 전송용 정규 문자열(자릿수 무손실). 유효한 십진수가 아니면 null.
 *
 * 숫자로 한 번도 변환하지 않는다 — 사용자가 친 자릿수를 그대로 BigDecimal 로 넘긴다.
 * `sanitizeQty` 가 남긴 입력 중 상태('3.' · '.5' · '.')만 정리한다.
 */
export function normalizeQty(q?: string | number | null): string | null {
  let s = qtyText(q).trim();
  if (!s) return null;
  if (s.endsWith(".")) s = s.slice(0, -1);
  if (s.startsWith(".")) s = `0${s}`;
  return /^\d+(\.\d+)?$/.test(s) ? s : null;
}

/** 유형별 수량 표시 소수 자릿수 — 코인은 잘게 쪼개 사니 8자리까지 보여준다(0.00012345 BTC). */
const QTY_MAX_DECIMALS: Record<HoldingType, number> = {
  STOCK: 3,
  GOLD: 3,
  CRYPTO: 8,
};

/**
 * 보유 수량 표시 — 천단위 콤마 + 유형별 소수 자릿수(뒤 0 은 생략).
 *
 * 문자열을 그대로 다듬는다(숫자 파싱 없음) — `toLocaleString` 은 기본 3자리에서 끊어
 * `0.00012345 BTC` 를 `0` 으로 보여주고, number 로 바꾸는 순간 자릿수도 흔들린다.
 */
export function formatQty(
  q?: string | number | null,
  type: HoldingType = "STOCK",
): string {
  const s = qtyText(q).trim();
  if (!s) return "0";
  const neg = s.startsWith("-");
  const [intRaw = "0", fracRaw = ""] = (neg ? s.slice(1) : s).split(".");
  const int = (intRaw || "0").replace(/^0+(?=\d)/, "");
  const frac = fracRaw.slice(0, QTY_MAX_DECIMALS[type]).replace(/0+$/, "");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg ? "−" : ""}${grouped}${frac ? `.${frac}` : ""}`;
}

/*
 * 외화 예수금(2-C) · 달러 결제 — 금액은 숫자가 아니라 **문자열로** 다룬다.
 *
 * 서버는 BigDecimal 을 JSON 숫자로 준다(금액 소수 8자리 꼴 `1234.56000000`, 환율 6자리 꼴 `1385.500000`).
 * JSON 을 푼 뒤엔 number 지만 곧바로 글로 돌려 다듬고, 원화 환산은 BigInt 로 센다 — `1234.56 × 1385.5` 를
 * double 로 곱하면 끝자리가 흔들려 서버의 HALF_UP 1회 반올림과 1원씩 어긋난다.
 */

/** 이번에 여는 외화 예수금 통화(사용자 결정 2026-12-03 — USD 하나). 늘릴 때는 이 목록만 고친다(서버 FxCashRules.SUPPORTED 짝). */
export const FX_CASH_CURRENCIES = ["USD"] as const;
export type FxCashCurrency = (typeof FX_CASH_CURRENCIES)[number];

/** 외화 예수금 줄 이름 i18n 키 — 통화마다 하나("달러 예수금"). */
export const FX_CASH_LABEL_KEY: Record<FxCashCurrency, string> = {
  USD: "fxCash.lineUSD",
};

/** 환율 소수 자릿수 상한(서버 decimal(18,6)) */
export const FX_RATE_DECIMALS = 6;

/** 통화 기본 소수 자릿수 — 원 · 엔 · 동 0, 그 밖 2(서버 `Currency.getDefaultFractionDigits` · `formatOriginalAmount` 와 같은 규칙). */
export function fxDecimalsOf(code: string | null | undefined): number {
  return code === "KRW" || code === "JPY" || code === "VND" ? 0 : 2;
}

/**
 * 소수 입력 정리 — 숫자 · 소수점 하나만 남기고 소수는 `maxDecimals` 자리에서 자른다. 부호는 받지 않는다 —
 * 음수가 정상인 외화 금액은 칸 앞 부호 단추가 부호를 든다(groo-design input.md 「음수를 받는 금액」).
 * 쓰는 중 상태('12.' · '.5')는 그대로 둔다 — 서버로 보낼 때 {@link normalizeSignedAmount} 가 다듬는다.
 */
export function sanitizeAmountText(raw: string, maxDecimals: number): string {
  const cleaned = raw.trim().replace(/[^\d.]/g, "");
  const [head = "", ...rest] = cleaned.split(".");
  return rest.length > 0 && maxDecimals > 0
    ? `${head}.${rest.join("").slice(0, maxDecimals)}`
    : head;
}

/** 금액류 값을 글로 — 서버가 숫자로 준 값도 받는다. 지수 표기(1e-7)는 십진 글로 편다. */
function decimalText(q?: string | number | null): string {
  if (q == null) return "";
  if (typeof q === "number") {
    if (!Number.isFinite(q)) return "";
    const s = String(q);
    return /e/i.test(s) ? q.toFixed(20).replace(/\.?0+$/, "") : s;
  }
  return q.replace(/,/g, "").replace(/^−/, "-").trim();
}

/**
 * 부호 있는 금액 → 서버 전송용 정규 문자열(자릿수 무손실). 유효한 십진수가 아니면 null.
 *
 * {@link normalizeQty} 는 수량용이라 음수를 버린다 — 외화 예수금은 마이너스가 정상이라(기록용 앱) 부호를 지킨다.
 * 쓰는 중 상태('12.' · '.5' · '-.5')를 정리하고, 끝 0(서버가 8자리로 준 `1234.56000000`)과 앞 0 을 뗀다. `-0` 은 `0`.
 */
export function normalizeSignedAmount(
  q?: string | number | null,
): string | null {
  let s = decimalText(q);
  if (!s) return null;
  const neg = s.startsWith("-");
  if (neg) s = s.slice(1);
  if (s.endsWith(".")) s = s.slice(0, -1);
  if (s.startsWith(".")) s = `0${s}`;
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const [intRaw = "0", fracRaw = ""] = s.split(".");
  const int = intRaw.replace(/^0+(?=\d)/, "");
  const frac = fracRaw.replace(/0+$/, "");
  const body = frac ? `${int}.${frac}` : int;
  return neg && body !== "0" ? `-${body}` : body;
}

/** 정규 문자열의 소수 자릿수 — `1234.5` → 1. 유효하지 않으면 null. */
export function decimalScale(q?: string | number | null): number | null {
  const s = normalizeSignedAmount(q);
  if (s == null) return null;
  const dot = s.indexOf(".");
  return dot < 0 ? 0 : s.length - dot - 1;
}

/** 부호 — 음수 -1 · 0 은 0 · 양수 1. 유효하지 않으면 null(숫자로 바꾸지 않는다). */
export function decimalSign(q?: string | number | null): -1 | 0 | 1 | null {
  const s = normalizeSignedAmount(q);
  if (s == null) return null;
  if (s === "0") return 0;
  return s.startsWith("-") ? -1 : 1;
}

/** 십진 글 → (정수 BigInt, 소수 자릿수). 유효하지 않으면 null. */
function toScaled(q?: string | number | null): [bigint, number] | null {
  const s = normalizeSignedAmount(q);
  if (s == null) return null;
  const [int = "0", frac = ""] = s.replace("-", "").split(".");
  const v = BigInt(`${int}${frac}`);
  return [s.startsWith("-") ? -v : v, frac.length];
}

/** BigInt 나눗셈을 HALF_UP(0.5 는 0 에서 먼 쪽 — 서버 RoundingMode.HALF_UP) 으로 */
function divHalfUp(n: bigint, d: bigint): bigint {
  const neg = n < 0n;
  const a = neg ? -n : n;
  const q = (a + d / 2n) / d;
  return neg ? -q : q;
}

/**
 * 외화 금액 × 환율 → 원화(정수, HALF_UP 1회) — 서버 `FxCashRules.toKrw` 와 같은 식. 하나라도 유효하지 않으면 null.
 * 화면 미리보기("약 …원")용이다. 저장되는 원화는 서버가 정한다.
 */
export function fxToKrw(
  amount?: string | number | null,
  rate?: string | number | null,
): number | null {
  const a = toScaled(amount);
  const r = toScaled(rate);
  if (!a || !r) return null;
  const scale = 10n ** BigInt(a[1] + r[1]);
  return Number(divHalfUp(a[0] * r[0], scale));
}

const groupInt = (int: string) => int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/**
 * 외화 금액 표시 — `$1,234.56` · `−$10.50`. 소수는 통화 자릿수에 맞춰 **늘 보인다**(`formatOriginalAmount` 와 같은 규칙,
 * 2026-10-25 사용자 결정). 숫자로 바꾸지 않고 글을 그대로 다듬는다 — 서버가 8자리로 준 금액도 자릿수가 흔들리지 않는다.
 * 통화 자릿수보다 긴 값은 HALF_UP 으로 맞춘다. `sign: "always"` 면 양수에 `+`(증감 표시).
 */
export function formatFxAmount(
  amount: string | number | null | undefined,
  code: string,
  opts?: { sign?: "auto" | "always"; symbol?: string },
): string {
  const scaled = toScaled(amount) ?? ([0n, 0] as [bigint, number]);
  const digits = fxDecimalsOf(code);
  // 통화 자릿수로 맞춘다(넘치면 HALF_UP, 모자라면 0 을 채운다)
  const [v, scale] = scaled;
  const fixed =
    scale > digits
      ? divHalfUp(v, 10n ** BigInt(scale - digits))
      : v * 10n ** BigInt(digits - scale);
  const neg = fixed < 0n;
  const abs = (neg ? -fixed : fixed).toString().padStart(digits + 1, "0");
  const int = abs.slice(0, abs.length - digits) || "0";
  const frac = digits > 0 ? abs.slice(abs.length - digits) : "";
  const sym = opts?.symbol ?? (code === "USD" ? "$" : `${code} `);
  const sign = neg ? "−" : opts?.sign === "always" && fixed > 0n ? "+" : "";
  // 부호와 통화 기호($ — 두 언어 모두 앞에 온다) 사이는 끊을 자리가 아니다 — 부호 뒤에 U+2060
  return `${joinSign(sign)}${sym}${groupInt(int)}${frac ? `.${frac}` : ""}`;
}

/** 환율 표시 — 끝 0 을 떼고 정수부에 쉼표(`1385.500000` → `1,385.5`). */
export function formatFxRate(rate?: string | number | null): string {
  const s = normalizeSignedAmount(rate);
  if (s == null) return "—";
  const [int = "0", frac = ""] = s.split(".");
  return `${groupInt(int)}${frac ? `.${frac}` : ""}`;
}

/**
 * 입력 칸에 채울 외화 금액 — 쉼표 없이 끝 0 을 뗀 글(`123.40000000` → `123.4`, `0.00000000` → `0`, 없으면 빈 글).
 * 앱 편집 칸의 처음 값(`decimalStringFromJson` 이 뗀 글 그대로)과 같다 — 통화 자릿수로 늘리지 않는다(`50` → `50`).
 * 늘 센트 두 자리를 보이는 것은 표시용 {@link formatFxAmount}(`$1,234.50`)의 몫이다.
 * 칸의 상태는 쉼표 없는 글이라(쉼표는 보일 때 {@link groupDecimalInput} 이 찍는다) 음수면 `-` 가 붙고, 칸은 그것을 부호 단추로 보인다.
 */
export function fxAmountInputText(
  amount: string | number | null | undefined,
): string {
  return normalizeSignedAmount(amount) ?? "";
}

/*
 * 숫자 칸의 쓰는 동안 쉼표(groo-design input.md 「숫자 · 금액」 "쓰는 동안 천 단위 쉼표를 넣습니다") — 보유 수량 · 외화 금액 · 환율.
 * 상태(저장 본문)는 쉼표 없는 글 그대로 들고(`sanitizeQty` · `sanitizeAmountText` 가 쉼표를 지운다), 칸에 보일 때만 정수 부분에 쉼표를 찍는다.
 * 쉼표가 끼면 글자 위치가 밀리므로 캐럿을 "캐럿 앞의 뜻 있는 글자(숫자 · 점 · 부호) 개수" 로 되돌린다 — 금액 칸(AmountInput)과 같은 방식.
 */

/** 칸에 보일 글 — 정수 부분에만 쉼표. 쓰는 중 상태('-' · '12.' · '.5')와 소수 부분은 그대로(`-1234.5` → `-1,234.5`). */
export function groupDecimalInput(text: string): string {
  const m = /^(-?)(\d*)(\.?\d*)$/.exec(text);
  if (!m) return text;
  const [, sign = "", int = "", rest = ""] = m;
  return `${sign}${groupInt(int)}${rest}`;
}

/** 캐럿 앞의 뜻 있는 글자 수 — 쉼표 · 그 밖 글자는 세지 않는다. 칸의 onChange 에서 친 글과 캐럿 자리로 잰다 */
export function decimalCaretCount(raw: string, caret: number): number {
  return raw.slice(0, caret).replace(/[^\d.\-−]/g, "").length;
}

/** 보일 글에서 뜻 있는 글자 `count` 개를 지난 자리 — 쉼표를 찍은 뒤 캐럿을 되돌릴 곳 */
export function decimalCaretIndex(shown: string, count: number): number {
  let seen = 0;
  let pos = 0;
  while (pos < shown.length && seen < count) {
    if (/[\d.-]/.test(shown[pos]!)) seen += 1;
    pos += 1;
  }
  return pos;
}

/** 입력 칸에 채울 환율 — 끝 0 을 뗀 글(`1385.500000` → `1385.5`). */
export function fxRateInputText(rate?: string | number | null): string {
  return normalizeSignedAmount(rate) ?? "";
}
