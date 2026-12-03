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
  names: Pick<AssetTrade, "nameKr" | "nameEn">,
): AssetTrade => ({
  ...names,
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
    expect(rowDetails()[0]).toMatch(/^005930 · /);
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
