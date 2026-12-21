// 자산 상세 보유 종목 · 거래 기록의 종목 이름(2026-12-03) — 서버 보유 응답의 nameKr · nameEn 을 화면 언어에 맞춰 고른다.
// 거래 기록도 거래 응답의 nameKr · nameEn 으로 — 예전엔 줄마다 /stocks?q= 를 따로 불러 한글 이름만 썼다(영어 화면에도 한글).
// 보유 줄은 이름이 코드와 다르면 설명 맨 앞에 코드.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Asset, AssetHolding, AssetTrade } from "@/entities/asset";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const st = vi.hoisted(() => ({
  lang: "ko",
  holdings: [] as unknown[],
  trades: [] as unknown[],
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string) => k,
    i18n: { language: st.lang },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@/features/asset", () => ({
  holdingsOf: () => st.holdings,
  useAssetTrades: () => ({ data: st.trades, isLoading: false, isError: false }),
  useDeleteTrade: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/features/subscription/model/useSubscription", () => ({
  useMyFeatures: () => ({ data: { features: [], connectedBrokers: [] } }),
}));
vi.mock("@/features/stock/model/useLivePrices", () => ({
  useLivePrices: () => ({
    quoteOf: () => undefined,
    unitKrw: () => null,
    prevUnitKrw: () => null,
    currencyOf: () => undefined,
    failed: false,
    failedShows: null,
    retrying: false,
    retry: vi.fn(),
  }),
}));
vi.mock("@/shared/ds/snackbar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/ds/snackbar")>()),
  useSnackbar: () => ({ show: vi.fn(), dismiss: vi.fn() }),
}));

const { HoldingsSection, TradeHistory } = await import("./HoldingsSection");

const asset = {
  rowId: 9,
  assetName: "나무 계좌",
  assetType: "INVESTMENT",
  isAmountHidden: "N",
  currency: "KRW",
} as unknown as Asset;

const linked: AssetHolding = {
  rowId: 1,
  holdingType: "STOCK",
  linked: true,
  tossSymbol: "005930",
  quantity: "3",
  holdingName: null,
  nameKr: "숲빛전자",
  nameEn: "Forest Electronics",
};
const manual: AssetHolding = {
  rowId: 2,
  holdingType: "GOLD",
  linked: false,
  holdingName: "금 현물",
  holdingValue: 1_000,
  nameKr: null,
  nameEn: null,
};
const trade = (
  rowId: number,
  holdingKey: string,
  names: Partial<
    Pick<
      AssetTrade,
      "nameKr" | "nameEn" | "holdingAlias" | "tossSymbol" | "linked"
    >
  >,
): AssetTrade => ({
  rowId,
  assetRowId: 9,
  tradeType: "BUY",
  holdingType: "STOCK",
  holdingKey,
  linked: true,
  quantity: "1.00000000",
  amount: 1_000,
  fee: 0,
  tradeDate: "2026-12-01T10:00:00",
  ...names,
});

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  st.lang = "ko";
  st.holdings = [linked, manual];
  st.trades = [];
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const rowTitles = () =>
  [...container.querySelectorAll("[data-slot=list-title]")].map(
    (e) => e.textContent,
  );
const rowDetails = () =>
  [...container.querySelectorAll("[data-slot=list-detail]")].map(
    (e) => e.textContent ?? "",
  );

describe("보유 종목 줄 — 이름 고르기", () => {
  it("ko: 한글 마스터 이름, 설명 맨 앞에 코드 — 미연동은 적은 이름, 코드 없음", () => {
    act(() => root.render(<HoldingsSection asset={asset} />));
    expect(rowTitles()).toEqual(["숲빛전자", "금 현물"]);
    expect(rowDetails()[0]).toMatch(/^005930\u00a0· /);
    expect(rowDetails()[1]).not.toContain("005930");
  });

  it("en: 영문 마스터 이름", () => {
    st.lang = "en";
    act(() => root.render(<HoldingsSection asset={asset} />));
    expect(rowTitles()[0]).toBe("Forest Electronics");
  });
});

describe("거래 기록 — 서버가 실어 준 이름을 언어에 맞춰", () => {
  it("연동 거래는 nameKr · nameEn 에서 고른다 — 다 판 종목도 같은 길(마스터 조회 없음)", () => {
    st.lang = "en";
    st.trades = [
      trade(1, "AAPL", { nameKr: "애플", nameEn: "Apple" }),
      trade(2, "TSLA", { nameKr: "테슬라", nameEn: null }),
    ];
    act(() => root.render(<TradeHistory asset={asset} />));
    const text = container.textContent ?? "";
    expect(text).toContain("Apple");
    expect(text).not.toContain("애플");
    // 영문이 없으면 한글로
    expect(text).toContain("테슬라");
  });

  it("이름이 없으면(옛 서버) 종목 코드", () => {
    st.trades = [trade(3, "NVDA", {})];
    act(() => root.render(<TradeHistory asset={asset} />));
    expect(container.textContent).toContain("NVDA");
  });
});

describe("코드 · 별칭(결정 D) — 보유 줄 · 거래 기록", () => {
  // 종목 검색으로 고른 수동 줄 — 코드 있음 · 별칭 있음
  const codedManual: AssetHolding = {
    rowId: 3,
    holdingType: "STOCK",
    linked: false,
    marketCode: "US",
    tossSymbol: "AAPL",
    holdingName: "애플",
    holdingAlias: "내 애플",
    holdingValue: 100_000,
    nameKr: "애플",
    nameEn: "Apple Inc.",
  };
  const detailOf = (title: string) =>
    rowDetails()[rowTitles().indexOf(title)] ?? "";

  it.each(["ko", "en"])(
    "%s: 수동 줄도 별칭이 제목, 설명 맨 앞에 코드",
    (lang) => {
      st.lang = lang;
      st.holdings = [codedManual, manual];
      act(() => root.render(<HoldingsSection asset={asset} />));
      expect(rowTitles()).toEqual(["내 애플", "금 현물"]);
      expect(detailOf("내 애플")).toMatch(/^AAPL\u00a0· holdings\.manualSub/);
    },
  );

  it("별칭이 없으면 언어별 마스터 이름 — ko 애플 · en Apple Inc.", () => {
    st.holdings = [{ ...codedManual, holdingAlias: null }];
    act(() => root.render(<HoldingsSection asset={asset} />));
    expect(rowTitles()).toEqual(["애플"]);
    st.lang = "en";
    act(() => root.render(<HoldingsSection asset={asset} />));
    expect(rowTitles()).toEqual(["Apple Inc."]);
  });

  it('거래 줄 — 이름과 다른 코드가 설명 맨 앞(QA A, 앱 "AAPL · Dec 3")', () => {
    st.lang = "en";
    st.trades = [
      // 연동
      trade(1, "AAPL", { nameKr: "애플", nameEn: "Apple" }),
      // 수동 · 코드 · 별칭
      trade(2, "애플", {
        linked: false,
        tossSymbol: "TSLA",
        nameKr: "테슬라",
        nameEn: "Tesla",
        holdingAlias: "내 테슬라",
      }),
      // 수동 · 코드 없음
      trade(3, "비상장", { linked: false }),
      // 연동 · 이름 없음(옛 서버) — 이름이 곧 코드라 보조 없음
      trade(4, "NVDA", {}),
    ];
    act(() => root.render(<TradeHistory asset={asset} />));
    const titles = rowTitles();
    const details = rowDetails();
    expect(titles[0]).toContain("Apple");
    expect(details[0]).toMatch(/^AAPL\u00a0· /);
    expect(titles[1]).toContain("내 테슬라");
    expect(details[1]).toMatch(/^TSLA\u00a0· /);
    expect(titles[2]).toContain("비상장");
    expect(details[2]).not.toContain("\u00a0· ");
    expect(titles[3]).toContain("NVDA");
    expect(details[3]).not.toContain("NVDA");
  });

  it("거래 줄 날짜는 날짜 규칙 — 서버 키(yyyy-MM-dd)를 그대로 보이지 않는다", () => {
    st.trades = [trade(1, "AAPL", { nameKr: "애플" })];
    act(() => root.render(<TradeHistory asset={asset} />));
    expect(rowDetails()[0]).not.toContain("2026-12-01");
  });
});

// 보유 줄의 [매수] [매도] — 짝 버튼(ResponsivePair, 앱 PResponsivePair 와 같은 부품). 큰 글자 · 번역으로 한 줄에 안 들어가면
// 세로로 쌓고 주 버튼(매도)이 위다(button.md "긴 라벨"). 한 줄일 때는 지금처럼 [매수] [매도] 순서.
describe("보유 줄 매수 · 매도 — 짝 버튼", () => {
  it("줄마다 짝 버튼 하나 — 보조 [매수] · 주 [매도] 순서, 둘 다 글자만큼", () => {
    act(() => root.render(<HoldingsSection asset={asset} />));
    const pairs = container.querySelectorAll("[data-slot=responsive-pair]");
    expect(pairs).toHaveLength(2);
    for (const pair of pairs) {
      const buttons = [...pair.children];
      expect(buttons.map((b) => b.textContent)).toEqual([
        "trade.entryBuy",
        "trade.entrySell",
      ]);
      for (const b of buttons)
        expect(b.getAttribute("data-fit")).toBe("content");
    }
  });
});
