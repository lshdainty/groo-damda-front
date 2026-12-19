// 자산 상세의 외화 예수금(2-C) — 진짜 번역(ko · en)으로 본다.
//  · "달러 예수금" 줄: $ 금액(센트) · 약 원화(서버 krwValue) · 환율. 평가손익 · [매수] [매도] 없음
//  · 금액 블록: 예수금 · 달러 예수금 · 평가금액(= holdingBalance − fxCashBalance) 으로 나눠 보인다
//  · 거래 기록: 달러 결제는 $ 금액 + 그 아래 원화
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { i18n } from "@/shared/i18n/config";
import type { Asset, AssetTrade } from "@/entities/asset";
import { stripInvisibleBreaks } from "@/shared/lib/copy-clean";
import type { AssetDetailModel } from "./use-asset-detail";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const st = vi.hoisted(() => ({ trades: [] as unknown[] }));
vi.mock("@/features/asset", () => ({
  holdingsOf: () => [],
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

const { FxCashSection } = await import("./FxCashSection");
const { AssetAmount } = await import("./AssetAmount");
const { TradeHistory } = await import("./HoldingsSection");

const asset = {
  rowId: 9,
  assetName: "나무 계좌",
  assetType: "INVESTMENT",
  isAmountHidden: "N",
  currency: "KRW",
  exchangeRate: 1,
  balance: 2_010_483,
  cashBalance: 200_000,
  holdingBalance: 1_810_483,
  fxCashBalance: 1_710_483,
  balanceInKrw: 2_010_483,
  fxCash: [
    {
      rowId: 50,
      currency: "USD",
      amount: 1234.56,
      exchangeRate: 1385.5,
      krwValue: 1_710_483,
      sortOrder: 0,
    },
  ],
} as unknown as Asset;
const model = {
  isCard: false,
  isInv: true,
  isCheckLinked: false,
  heroAmount: 2_010_483,
  investVal: null,
  investPriceFailed: false,
  investCash: 200_000,
  investCashKrw: 200_000,
  investHolding: 1_810_483,
  investFx: 1_710_483,
  investStock: 100_000,
} as unknown as AssetDetailModel;
const fxTrade = {
  rowId: 1,
  assetRowId: 9,
  tradeType: "BUY",
  holdingType: "STOCK",
  holdingKey: "AAPL",
  nameKr: "애플",
  nameEn: "Apple",
  linked: true,
  quantity: "10.00000000",
  amount: 1_710_483,
  fee: 1_704,
  tradeDate: "2026-12-03T10:00:00",
  settlementCurrency: "USD",
  fxAmount: 1234.56,
  fxFee: 1.23,
  fxRate: 1385.5,
} as unknown as AssetTrade;

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  st.trades = [fxTrade];
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
afterAll(async () => {
  await i18n.changeLanguage("ko");
});

const render = async (lang: "ko" | "en") => {
  await act(async () => {
    await i18n.changeLanguage(lang);
  });
  act(() =>
    root.render(
      <>
        <AssetAmount asset={asset} model={model} />
        <FxCashSection asset={asset} />
        <TradeHistory asset={asset} />
      </>,
    ),
  );
  return stripInvisibleBreaks(container.textContent ?? "");
};
const fxRow = () =>
  stripInvisibleBreaks(
    container.querySelector("[data-slot=asset-detail-fx-cash]")?.textContent ??
      "",
  );

describe("외화 예수금 줄 — ko", () => {
  it("달러 예수금 · $ 센트 · 약 원화 · 환율, 매수 · 매도 없음", async () => {
    await render("ko");
    const row = fxRow();
    expect(row).toContain("외화 예수금");
    expect(row).toContain("달러 예수금");
    expect(row).toContain("$1,234.56");
    expect(row).toContain("약 1,710,483원");
    expect(row).toContain("환율 1,385.5원");
    expect(
      container.querySelectorAll("[data-slot=asset-detail-fx-cash] button"),
    ).toHaveLength(0);
  });

  it("금액 블록이 예수금 · 달러 예수금 · 평가금액(외화 몫을 뺀 100,000원)으로 나뉜다", async () => {
    const text = await render("ko");
    const amount = stripInvisibleBreaks(
      container.querySelector("[data-slot=asset-detail-amount]")?.textContent ??
        "",
    );
    expect(amount).toContain("예수금");
    expect(amount).toContain("달러 예수금");
    expect(amount).toContain("100,000원");
    expect(amount).not.toContain("1,810,483");
    expect(text).toContain("2,010,483");
  });

  it("거래 기록 — 달러 결제는 $ 금액 + 그 아래 원화", async () => {
    await render("ko");
    const trades = stripInvisibleBreaks(
      container.querySelector("[data-slot=asset-detail-trades]")?.textContent ??
        "",
    );
    expect(trades).toContain("$1,234.56");
    expect(trades).toContain("1,710,483원");
  });
});

describe("외화 예수금 줄 — en", () => {
  it("USD cash · $ cents · ≈ ₩ · rate", async () => {
    await render("en");
    const row = fxRow();
    expect(row).toContain("Foreign cash");
    expect(row).toContain("USD cash");
    expect(row).toContain("$1,234.56");
    expect(row).toContain("≈ ₩1,710,483");
    expect(row).toContain("Rate ₩1,385.5 per USD");
  });

  it("amount block splits cash · USD cash · holdings", async () => {
    await render("en");
    const amount = stripInvisibleBreaks(
      container.querySelector("[data-slot=asset-detail-amount]")?.textContent ??
        "",
    );
    expect(amount).toContain("USD cash");
    expect(amount).toContain("₩100,000");
    const trades = stripInvisibleBreaks(
      container.querySelector("[data-slot=asset-detail-trades]")?.textContent ??
        "",
    );
    expect(trades).toContain("$1,234.56");
    expect(trades).toContain("₩1,710,483");
  });
});
