import { describe, expect, it } from "vitest";

import { exchangeName, marketCodeOf, marketName } from "./market-name";

// 로케일 표(stocks:market.*)의 ko 글 — 실제 CSV 와 같은 값(앱과 같은 표)
const KO: Record<string, string> = {
  KOSPI: "코스피",
  KOSDAQ: "코스닥",
  KONEX: "코넥스",
  US: "미국",
  NASDAQ: "나스닥",
  NYSE: "뉴욕",
  NYSE_AMERICAN: "NYSE 아메리칸",
  CBOE: "CBOE",
  OTC: "장외",
  TXSE: "텍사스",
  SHS: "상해",
  SZS: "심천",
  TSE: "도쿄",
  HKS: "홍콩",
  HNX: "하노이",
  HSX: "호치민",
};
const t = (key: string, opts?: { defaultValue: string }) =>
  KO[key.replace("market.", "")] ?? opts?.defaultValue ?? key;

describe("marketName — 거래소 코드가 아니라 사용자 말(앱과 같은 표)", () => {
  it("미국 시장 · 거래소(종목 마스터)", () => {
    expect(
      ["US", "NASDAQ", "NYSE", "NYSE_AMERICAN", "CBOE", "OTC", "TXSE"].map(
        (c) => marketName(t, c),
      ),
    ).toEqual([
      "미국",
      "나스닥",
      "뉴욕",
      "NYSE 아메리칸",
      "CBOE",
      "장외",
      "텍사스",
    ]);
  });
  it("시장 이름 글(토스 종목 정보 StockInfo.market)도 같은 말 — AMEX 는 NYSE 아메리칸", () => {
    expect(marketName(t, "NASDAQ")).toBe("나스닥");
    expect(marketName(t, "NYSE")).toBe("뉴욕");
    expect(marketName(t, "AMEX")).toBe("NYSE 아메리칸");
    expect(marketName(t, "KOSPI")).toBe("코스피");
    expect(marketName(t, "KOSDAQ")).toBe("코스닥");
  });
  it("그 밖의 시장 — 코넥스 · 상해 · 심천 · 도쿄 · 홍콩 · 하노이 · 호치민", () => {
    expect(
      ["KONEX", "SHS", "SZS", "TSE", "HKS", "HNX", "HSX"].map((c) =>
        marketName(t, c),
      ),
    ).toEqual(["코넥스", "상해", "심천", "도쿄", "홍콩", "하노이", "호치민"]);
  });
  it("모르는 코드만 원문 · 값이 없으면 빈 글", () => {
    expect(marketName(t, "ZZZ")).toBe("ZZZ");
    expect(marketName(t, null)).toBe("");
    expect(marketName(t, undefined)).toBe("");
  });
  it("토스 별칭 AMEX 만 거래소 코드로 접힌다", () => {
    expect(marketCodeOf("AMEX")).toBe("NYSE_AMERICAN");
    expect(marketCodeOf("NASDAQ")).toBe("NASDAQ");
    expect(marketCodeOf("NYSE")).toBe("NYSE");
    expect(marketCodeOf("KOSPI")).toBe("KOSPI");
  });
});

describe("exchangeName — 종목 마스터 종목은 거래소를 먼저, 없으면 시장", () => {
  it("미국은 시장(US)이 아니라 거래소", () => {
    expect(exchangeName(t, { exchangeCode: "NASDAQ", marketCode: "US" })).toBe(
      "나스닥",
    );
    expect(
      exchangeName(t, { exchangeCode: "NYSE_AMERICAN", marketCode: "US" }),
    ).toBe("NYSE 아메리칸");
  });
  it("거래소를 아직 못 채웠거나(null) 옛 서버(없음)면 시장", () => {
    expect(exchangeName(t, { exchangeCode: null, marketCode: "US" })).toBe(
      "미국",
    );
    expect(exchangeName(t, { marketCode: "KOSPI" })).toBe("코스피");
  });
  it("국내 등은 거래소 = 시장", () => {
    expect(
      exchangeName(t, { exchangeCode: "KOSPI", marketCode: "KOSPI" }),
    ).toBe("코스피");
  });
  it("둘 다 없으면 빈 글", () => {
    expect(exchangeName(t, { exchangeCode: null, marketCode: null })).toBe("");
  });
});
