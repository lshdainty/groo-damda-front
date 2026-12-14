/**
 * 증권 화면의 값 묶음 — 폰 · 데스크톱 · 두 증권사가 같은 셈을 쓴다(I-13 A.3).
 *
 * 화면이 타일 배열 안에서 셈하던 것을 꺼냈다. 그리기는 화면이 하고, 여기는 숫자만 만든다.
 * 금액은 숫자로 들고 글로 만드는 일(원 · 달러 · 가리기)은 화면이 한다.
 *
 * 입력은 공통 보유 응답(`/v1/securities/holdings`) 하나다 — 통화별 요약 · 원화 환산 합계는 서버가 낸다.
 * 예전엔 토스 보유(원화 합 · 비율 수익률)와 나무 보유(통화마다 따로 받아 화면이 합침)를 각자 셈했다.
 * **수익률은 % 문자열이다**(토스 원문은 비율이었고 화면이 그것을 %로 읽어 100배 작게 보였다 — 서버가 ×100 해 준다).
 */
import type {
  Holding,
  HoldingSummary,
  HoldingsOverview,
} from "@/features/stock/api/securitiesApi";
import { num } from "@/features/stock/lib/format";

/** 증감 방향 — ds Delta 의 방향. 좋고 나쁨이 아니라 오르내림이다 */
export type Direction = "up" | "down" | "flat";
export const directionOf = (n: number): Direction =>
  n > 0 ? "up" : n < 0 ? "down" : "flat";

/** 소수 둘째 자리에서 0 으로 반올림되면 변화 없음으로 본다(0.004% 에 화살표를 달지 않는다) */
export const directionOfPct = (pct: number): Direction =>
  directionOf(Math.round(pct * 100) / 100);

// ---- 내 투자 요약 -----------------------------------------------------------

/** 빈 문자열 · 없는 칸 → null */
const numOrNull = (v: string | null | undefined): number | null => {
  if (v == null || v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** 한 통화(또는 원화 환산 합계)의 요약 — 그 통화 기준이라 환율이 없어도 정확하다 */
export interface CurrencyTotal {
  currency: string;
  evalAmount: number;
  /** 매입금액 — 증권사가 주지 않으면 null(줄을 그리지 않는다) */
  purchaseAmount: number | null;
  profitLoss: number;
  /** 수익률(%) */
  profitRatePct: number;
  /** 일간 손익 — 증권사가 주지 않으면 null(나무) */
  dailyProfitLoss: number | null;
  dailyProfitRatePct: number | null;
  count: number;
}

const totalOf = (s: HoldingSummary): CurrencyTotal => {
  const evalAmount = num(s.evalAmount);
  const profitLoss = num(s.profitLoss);
  const cost = evalAmount - profitLoss;
  return {
    currency: s.currency,
    evalAmount,
    purchaseAmount: numOrNull(s.purchaseAmount),
    profitLoss,
    // 서버가 수익률을 못 냈으면(매입 0 등) 손익 ÷ 매입으로 — 그것도 안 되면 0
    profitRatePct:
      numOrNull(s.profitRate) ?? (cost > 0 ? (profitLoss / cost) * 100 : 0),
    dailyProfitLoss: numOrNull(s.dailyProfitLoss),
    dailyProfitRatePct: numOrNull(s.dailyProfitRate),
    count: s.count,
  };
};

/** 내 투자 요약 — 통화가 섞이면 원화 환산 합계가 지표, 아니면 그 통화의 합계(I-13 8) */
export interface InvestSummary {
  /** 두 통화(원화 · 외화)가 다 있다 */
  mixed: boolean;
  /** 원화 환산 합계 — 서버가 환율로 낸다. 외화 환율을 못 구하면 null(부분합을 합계라 부르지 않는다) */
  totalKrw: CurrencyTotal | null;
  krw: CurrencyTotal | null;
  usd: CurrencyTotal | null;
  count: number;
  krwCount: number;
  usdCount: number;
}

export function investSummary(o: HoldingsOverview | undefined): InvestSummary {
  const byCur = (c: string) => {
    const s = o?.byCurrency.find((x) => x.currency === c);
    return s && s.count > 0 ? totalOf(s) : null;
  };
  const krw = byCur("KRW");
  const usd = byCur("USD");
  return {
    mixed: (o?.byCurrency.filter((s) => s.count > 0).length ?? 0) > 1,
    totalKrw: o?.totalKrw ? totalOf(o.totalKrw) : null,
    krw,
    usd,
    count: o?.items.length ?? 0,
    krwCount: krw?.count ?? 0,
    usdCount: usd?.count ?? 0,
  };
}

// ---- 보유 줄 -----------------------------------------------------------------

/** 보유 한 줄 — 종목 통화 그대로의 금액과 원화 환산(비중 · 정렬용) */
export interface HoldingLine {
  key: string;
  symbol: string;
  /** 금현물(GOLD)은 수량이 g 이고 상세 화면이 없다(서버가 시세만 준다) */
  holdingType: "STOCK" | "GOLD";
  name: string;
  qty: number;
  /** 종목 통화 기준 평가금액 */
  value: number;
  currency: string;
  pnl: number;
  /** 수익률(%) */
  returnPct: number;
  /** 원화 환산 평가금액 — 환율이 없는 외화면 null */
  krwValue: number | null;
}

const krwOfAmount = (
  amount: number,
  currency: string,
  fx: number | null,
): number | null =>
  currency === "KRW" ? amount : fx != null && fx > 0 ? amount * fx : null;

/** 보유 한 종목의 수익률(%) — 서버 % 문자열, 없으면 손익 ÷ 매입 */
export const returnPctOf = (h: Holding): number => {
  const pct = numOrNull(h.profitRate);
  if (pct != null) return pct;
  const value = num(h.evalAmount);
  const pnl = num(h.profitLoss);
  const cost = value - pnl;
  return cost > 0 ? (pnl / cost) * 100 : 0;
};

/**
 * 보유 줄. **정렬은 원화 환산 평가금액 큰 순**(Q5-A) — 달러 금액을 원 금액과 그대로 견주지 않는다.
 * 환율이 없으면 환산할 수 없으니 원화 → 외화 순으로 묶고 각 묶음 안에서만 큰 순으로 센다.
 *
 * @param fxRate USD→KRW 환율(그 증권사의 것). 못 구했으면 null
 */
export function holdingLines(
  items: Holding[],
  fxRate: number | null,
): HoldingLine[] {
  const lines = items.map<HoldingLine>((h) => {
    const value = num(h.evalAmount);
    const currency = h.currency.toUpperCase();
    return {
      key: `${currency}:${h.symbol}`,
      symbol: h.symbol,
      holdingType: h.holdingType === "GOLD" ? "GOLD" : "STOCK",
      name: h.name || h.symbol,
      qty: num(h.quantity),
      value,
      currency,
      pnl: num(h.profitLoss),
      returnPct: returnPctOf(h),
      krwValue: krwOfAmount(value, currency, fxRate),
    };
  });
  return sortHoldingLines(lines);
}

export function sortHoldingLines(lines: HoldingLine[]): HoldingLine[] {
  const mixedUnknown = lines.some((l) => l.krwValue == null);
  if (!mixedUnknown)
    return [...lines].sort((a, b) => b.krwValue! - a.krwValue!);
  const byValue = (a: HoldingLine, b: HoldingLine) => b.value - a.value;
  return [
    ...lines.filter((l) => l.currency === "KRW").sort(byValue),
    ...lines.filter((l) => l.currency !== "KRW").sort(byValue),
  ];
}

// ---- 포트폴리오 구성 ---------------------------------------------------------

export interface CompositionItem {
  key: string;
  name: string;
  /** 원화 환산 비중(%) */
  pct: number;
  krwValue: number;
}

export interface Composition {
  items: CompositionItem[];
  /** 환율이 없어 비중을 낼 수 없다 — 도넛 대신 안내 */
  fxMissing: boolean;
}

/** 구성 비중 — 척도가 하나로 안 잡히면(외화인데 환율 없음) 비중을 내지 않는다 */
export function composition(lines: HoldingLine[]): Composition {
  if (lines.some((l) => l.krwValue == null))
    return { items: [], fxMissing: true };
  const total = lines.reduce((s, l) => s + (l.krwValue ?? 0), 0);
  const items = [...lines]
    .sort((a, b) => b.krwValue! - a.krwValue!)
    .map<CompositionItem>((l) => ({
      key: l.key,
      name: l.name,
      krwValue: l.krwValue!,
      pct: total > 0 ? (l.krwValue! / total) * 100 : 0,
    }));
  return { items, fxMissing: false };
}
