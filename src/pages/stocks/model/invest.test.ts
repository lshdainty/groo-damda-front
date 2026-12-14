import { describe, expect, it } from "vitest";
import type {
  Holding,
  HoldingSummary,
  HoldingsOverview,
} from "@/features/stock/api/securitiesApi";
import {
  composition,
  directionOfPct,
  holdingLines,
  investSummary,
  returnPctOf,
} from "./invest";

const item = (
  symbol: string,
  evalAmount: string,
  currency: string,
  profitRate: string | null = "10",
): Holding => ({
  symbol,
  marketCode: null,
  name: symbol,
  holdingType: "STOCK",
  currency,
  quantity: "2",
  sellableQuantity: null,
  avgPrice: "1",
  currentPrice: "1",
  purchaseAmount: "1",
  evalAmount,
  profitLoss: "5",
  profitRate,
  dailyProfitLoss: null,
  dailyProfitRate: null,
  commission: null,
  tax: null,
});

const sum = (
  currency: string,
  evalAmount: string,
  over: Partial<HoldingSummary> = {},
): HoldingSummary => ({
  currency,
  purchaseAmount: "100",
  evalAmount,
  profitLoss: "50",
  profitRate: "50",
  dailyProfitLoss: "-3",
  dailyProfitRate: "-2.5",
  count: 1,
  ...over,
});

const overview = (
  byCurrency: HoldingSummary[],
  totalKrw: HoldingSummary | null,
  items: Holding[] = [],
): HoldingsOverview => ({
  broker: "TOSS",
  accountId: "1",
  items,
  byCurrency,
  totalKrw,
  asOf: null,
});

describe("investSummary — 서버가 낸 통화별 요약 · 원화 환산 합계를 그대로", () => {
  it("한 통화면 그 통화의 합계 — 수익률은 % 문자열 그대로(비율로 다시 나누지 않는다)", () => {
    const s = investSummary(
      overview([sum("KRW", "150")], sum("KRW", "150"), [
        item("A", "150", "KRW"),
      ]),
    );
    expect(s.mixed).toBe(false);
    expect(s.krw).toEqual({
      currency: "KRW",
      evalAmount: 150,
      purchaseAmount: 100,
      profitLoss: 50,
      profitRatePct: 50,
      dailyProfitLoss: -3,
      dailyProfitRatePct: -2.5,
      count: 1,
    });
    expect(s.count).toBe(1);
  });
  it("섞이면 mixed · 통화별 수 · 서버 환산 합계", () => {
    const s = investSummary(
      overview(
        [sum("KRW", "2000"), sum("USD", "3")],
        sum("KRW", "5000", { count: 2 }),
      ),
    );
    expect(s.mixed).toBe(true);
    expect(s.totalKrw?.evalAmount).toBe(5000);
    expect([s.krwCount, s.usdCount]).toEqual([1, 1]);
  });
  it("서버가 일간 손익을 주지 않으면(나무) null — 줄을 그리지 않는다", () => {
    const s = investSummary(
      overview(
        [sum("KRW", "1", { dailyProfitLoss: null, dailyProfitRate: null })],
        null,
      ),
    );
    expect(s.krw?.dailyProfitLoss).toBeNull();
    expect(s.totalKrw).toBeNull();
  });
  it("보유를 못 받았으면 비어 있다", () => {
    expect(investSummary(undefined)).toMatchObject({
      mixed: false,
      krw: null,
      usd: null,
      totalKrw: null,
      count: 0,
    });
  });
});

describe("returnPctOf — 보유 수익률(%)", () => {
  it("서버 % 문자열 그대로 — 토스 비율 0.1077 을 %로 읽던 결함이 없다(서버가 10.77 로 준다)", () => {
    expect(returnPctOf(item("A", "1", "KRW", "10.77"))).toBe(10.77);
  });
  it("수익률이 없으면 손익 ÷ 매입", () => {
    // 평가 15 · 손익 5 → 매입 10 → 50%
    expect(returnPctOf(item("A", "15", "KRW", null))).toBe(50);
  });
});

describe("holdingLines — Q5-A 원화 환산 정렬", () => {
  it("달러 6,185.55 가 환율로 환산돼 원화 800만 위로 선다", () => {
    const lines = holdingLines(
      [item("K", "8000000", "KRW"), item("U", "6185.55", "USD")],
      1385.2,
    );
    expect(lines.map((l) => l.symbol)).toEqual(["U", "K"]);
    expect(lines[0]!.value).toBe(6185.55); // 표기는 종목 통화 그대로
    expect(lines[0]!.returnPct).toBe(10);
  });
  it("환율이 없으면 원화 묶음 다음에 외화 묶음", () => {
    const lines = holdingLines(
      [item("U", "6185.55", "USD"), item("K", "1", "KRW")],
      null,
    );
    expect(lines.map((l) => l.symbol)).toEqual(["K", "U"]);
  });
  it("금현물 보유는 holdingType GOLD 를 잇는다 — 화면이 g 단위 · 누르지 않는 줄로 그린다(상세 없음, 서버 409)", () => {
    const lines = holdingLines(
      [
        item("K", "1000", "KRW"),
        { ...item("M04020000", "500", "KRW"), holdingType: "GOLD" },
      ],
      null,
    );
    expect(
      Object.fromEntries(lines.map((l) => [l.symbol, l.holdingType])),
    ).toEqual({ K: "STOCK", M04020000: "GOLD" });
  });
});

describe("composition", () => {
  it("비중은 원화 환산 값으로, 합 100", () => {
    const c = composition(
      holdingLines(
        [item("K", "1000000", "KRW"), item("U", "1000", "USD")],
        1000,
      ),
    );
    expect(c.fxMissing).toBe(false);
    expect(c.items.map((i) => Math.round(i.pct))).toEqual([50, 50]);
  });
  it("환율 없는 외화가 있으면 비중을 내지 않는다", () => {
    const c = composition(holdingLines([item("U", "1000", "USD")], null));
    expect(c).toEqual({ items: [], fxMissing: true });
  });
});

describe("directionOfPct", () => {
  it("0.004% 는 변화 없음", () => {
    expect(directionOfPct(0.004)).toBe("flat");
    expect(directionOfPct(0.01)).toBe("up");
    expect(directionOfPct(-0.2)).toBe("down");
  });
});
