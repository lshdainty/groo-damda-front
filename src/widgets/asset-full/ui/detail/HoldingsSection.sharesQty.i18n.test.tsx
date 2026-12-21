// 자산 상세 거래 기록 · 수동 보유 줄의 주식 수량 — 진짜 번역(ko · en)으로 본다(디자인시스템 판정 2026-12-15).
// 영어 "20sh" · "5sh" 는 줄임말이다(스펙은 줄임말을 쓰지 않고, sh 는 단위 기호 min · hr · K 에도 들지 않는다) — "20 shares" · "1 share".
// 한국어는 그대로 "20주" · "1주" · 금 "3.75g". 영어 금은 "3.75 g" — g 는 측정 단위 기호라 숫자와 띄운다("5 min" · "2 hr" 과 같은 갈래,
// 붙이는 것은 ₩ · $ · % 뿐 — 디자인시스템 판정 2026-12-15). 연동 금 줄("3.75 g · live at …")과 같은 꼴.
// 영어 수와 낱말 단위 사이는 U+00A0(끊기지 않는 띄어쓰기) — "20 shares" 가 "20" / "shares" 로 갈리지 않는다. 코인은 "0.5 units" ·
// "1 unit"(ko "0.5개") — 예전 en "0.5units"(단위 글을 숫자에 바로 붙였다)를 막는다(디자인시스템 판정 2026-12-15).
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
import type { Asset, AssetHolding, AssetTrade } from "@/entities/asset";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const st = vi.hoisted(() => ({
  trades: [] as unknown[],
  holdings: [] as unknown[],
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

const trade = (
  rowId: number,
  quantity: string,
  holdingType: AssetTrade["holdingType"] = "STOCK",
): AssetTrade =>
  ({
    rowId,
    assetRowId: 9,
    tradeType: "BUY",
    holdingType,
    holdingKey: "AAPL",
    nameKr: "애플",
    nameEn: "Apple",
    linked: true,
    quantity,
    amount: 1_000_000,
    fee: 0,
    tradeDate: `2026-12-0${rowId}T10:00:00`,
  }) as unknown as AssetTrade;

const manualStock: AssetHolding = {
  rowId: 3,
  holdingType: "STOCK",
  linked: false,
  holdingName: "비상장 주식",
  quantity: "1",
  holdingValue: 10_000,
  nameKr: null,
  nameEn: null,
};
const manualGold: AssetHolding = {
  rowId: 4,
  holdingType: "GOLD",
  linked: false,
  holdingName: "골드바",
  quantity: "3.75",
  holdingValue: 500_000,
  nameKr: null,
  nameEn: null,
};

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  // 1주 · 여러 주 · 소수 주 · 금(g)을 섞는다
  st.trades = [
    trade(1, "20.00000000"),
    trade(2, "1.00000000"),
    trade(3, "0.50000000"),
    trade(4, "3.75000000", "GOLD"),
    trade(5, "0.50000000", "CRYPTO"),
    trade(6, "1.00000000", "CRYPTO"),
  ];
  st.holdings = [manualStock, manualGold];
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
        <HoldingsSection asset={asset} />
        <TradeHistory asset={asset} />
      </>,
    ),
  );
};
const tradesText = () =>
  container.querySelector("[data-slot=asset-detail-trades]")?.textContent ?? "";
const holdingDetails = () =>
  [...container.querySelectorAll("[data-slot=list-detail]")].map(
    (e) => e.textContent ?? "",
  );

describe("거래 기록 수량 — en 은 낱말을 다 쓰고 수에 맞춘다", () => {
  it('"20 shares" · "1 share" · "0.5 shares", 금은 "3.75 g" — "sh" 없음, 수와 단위 사이는 U+00A0', async () => {
    await render("en");
    const text = tradesText();
    expect(text).toContain("20\u00a0shares");
    expect(text).toContain("1\u00a0share");
    expect(text).not.toContain("1\u00a0shares");
    expect(text).toContain("0.5\u00a0shares");
    expect(text).toContain("3.75\u00a0g");
    expect(text).not.toMatch(/\dg\b/);
    expect(text).not.toMatch(/\dsh\b/);
    // 수와 낱말 단위 사이에 일반 띄어쓰기(줄바꿈 자리)가 없다
    expect(text).not.toMatch(/\d (shares?|units?|g)\b/);
  });

  it('코인은 "0.5 units" · "1 unit" — 숫자에 붙은 "0.5units" 가 없다', async () => {
    await render("en");
    const text = tradesText();
    expect(text).toContain("0.5\u00a0units");
    expect(text).toContain("1\u00a0unit");
    expect(text).not.toContain("1\u00a0units");
    expect(text).not.toMatch(/\dunits?\b/);
  });

  it('수동 보유 줄도 "1 share · Manual entry" · 금 "3.75 g · Manual entry"', async () => {
    await render("en");
    expect(holdingDetails()).toContain("1\u00a0share\u00a0· Manual entry");
    expect(holdingDetails()).toContain("3.75\u00a0g\u00a0· Manual entry");
  });
});

describe("거래 기록 수량 — ko 는 그대로", () => {
  it('"20주" · "1주" · "0.5주", 금은 "3.75g"', async () => {
    await render("ko");
    const text = tradesText();
    expect(text).toContain("20주");
    expect(text).toContain("1주");
    expect(text).toContain("0.5주");
    expect(text).toContain("3.75g");
    expect(text).toContain("0.5개");
    expect(text).toContain("1개");
    // 메타 줄 구분(앞 낱말 + NBSP + · + 공백)의 NBSP 말고는 ko 수량에 NBSP 가 없다
    expect(text.split("\u00a0· ").join(" · ")).not.toContain("\u00a0");
    expect(holdingDetails()).toContain("1주\u00a0· 직접 입력");
    expect(holdingDetails()).toContain("3.75g\u00a0· 직접 입력");
  });
});
