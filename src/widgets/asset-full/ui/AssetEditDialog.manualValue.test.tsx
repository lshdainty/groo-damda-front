// 편집 저장이 수동 보유 평가액을 지우던 함정(QA) — holdingValue 가 null 인 수동 줄(전량 매도 취소로 되살린 줄 · 매매로 처음 생긴 줄)을
// 폼이 0 으로 채워 저장했다. 서버는 수동 줄에 값이 꼭 있어야 해 0 을 그대로 받아, 편집만 해도 평가액이 원가만큼 빠졌다.
// 잠그는 것: ① 칸의 처음 값은 서버가 평가하는 값(holdingValue ?? totalCost) ② 칸을 안 건드리고 저장해도 원가가 실린다
// ③ 적어 둔 값 · 연동 줄은 그대로.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Asset, AssetHolding } from "@/entities/asset";
import {
  click,
  fieldControl,
  installDomStubs,
  lastButton,
} from "./asset-form/test-helpers";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const st = vi.hoisted(() => ({
  live: false,
  results: [] as unknown[],
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@/features/asset", () => ({
  useAssets: () => ({ data: { assets: [] }, isLoading: false }),
}));
vi.mock("@/features/card-catalog", () => ({
  useCardCatalogs: () => ({ data: undefined, isFetching: false }),
}));
vi.mock("@/features/stock/model/useStockMaster", () => ({
  useStockSearch: () => ({
    data: st.results,
    isFetching: false,
    refetch: vi.fn(),
  }),
}));
vi.mock("@/features/stock/model/useLivePrices", () => ({
  useLivePrices: () => ({
    quoteOf: () => undefined,
    unitKrw: () => 70_000,
    prevUnitKrw: () => null,
    currencyOf: () => "KRW",
    failed: false,
    failedShows: null,
    retrying: false,
    retry: vi.fn(),
  }),
}));
vi.mock("@/features/subscription/model/useSubscription", () => ({
  useMyFeatures: () => ({
    data: st.live
      ? { features: ["SECURITIES"], connectedBrokers: ["NAMU"] }
      : { features: [], connectedBrokers: [] },
  }),
}));
vi.mock("@/features/user", () => ({
  useDefaultCurrencyState: () => ({
    currency: "KRW",
    ready: true,
    ensure: async () => true,
  }),
}));

const { AssetEditDialog } = await import("./AssetEditDialog");

/** 전량 매도를 취소해 되살린 줄 — holdingValue null, 원가만 있다 */
const revived: AssetHolding = {
  rowId: 1,
  holdingType: "STOCK",
  linked: false,
  holdingName: "비상장 주식",
  quantity: "5",
  holdingValue: null,
  totalCost: 500_000,
};
/** 값을 적어 둔 수동 줄 — 원가와 달라도 적은 값이 그대로 간다 */
const typed: AssetHolding = {
  rowId: 2,
  holdingType: "GOLD",
  linked: false,
  holdingName: "금 현물",
  quantity: "3.75",
  holdingValue: 120_000,
  totalCost: 100_000,
};
const linked: AssetHolding = {
  rowId: 3,
  holdingType: "STOCK",
  linked: true,
  marketCode: "KOSPI",
  tossSymbol: "005930",
  quantity: "3",
  holdingValue: null,
  totalCost: 150_000,
};

const investWith = (
  holdings: AssetHolding[],
  extra: Partial<Asset> = {},
): Asset =>
  ({
    rowId: 11,
    userRowId: 1,
    assetName: "내 계좌",
    assetType: "INVESTMENT",
    balance: 0,
    cashBalance: 0,
    holdingBalance: 0,
    currency: "KRW",
    exchangeRate: 1,
    // 기관이 없으면 유형을 보유로 짐작한다 — 금만 든 자산(QA D8)
    institution: null,
    memo: null,
    color: null,
    sortOrder: 0,
    isIncludedInTotal: "Y",
    isAmountHidden: "N",
    cardCatalog: null,
    holdings,
    createAt: "2026-01-01T00:00:00",
    modifyAt: "2026-01-01T00:00:00",
    ...extra,
  }) as unknown as Asset;

let container: HTMLDivElement;
let root: Root;
let updated: Record<string, unknown> | null = null;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  installDomStubs();
  st.live = false;
  st.results = [];
  updated = null;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const draw = (item: Asset) =>
  act(() =>
    root.render(
      <AssetEditDialog
        item={item}
        onClose={() => {}}
        onCreate={() => {}}
        onUpdate={(v) => {
          updated = v as unknown as Record<string, unknown>;
        }}
      />,
    ),
  );
const save = () => click(lastButton("save"));
const sentHoldings = () =>
  (updated?.holdings ?? []) as Array<Record<string, unknown>>;
const sentRow = (rowId: number) =>
  sentHoldings().find((h) => h.rowId === rowId);
describe("수동 보유 평가액 — 편집 저장", () => {
  it("null 수동 줄의 평가액 칸은 원가로 열린다", () => {
    draw(investWith([revived]));
    expect(fieldControl("holdings.value")!.value).toBe("500,000");
  });

  it("칸을 안 건드리고 저장해도 원가가 실린다 — 0 으로 지우지 않는다", () => {
    draw(investWith([revived, typed, linked]));
    save();
    expect(sentRow(1)).toMatchObject({ linked: false, holdingValue: 500_000 });
    expect(sentRow(2)).toMatchObject({ linked: false, holdingValue: 120_000 });
    // 연동 줄은 평가액을 보내지 않는다(서버가 시세 × 수량)
    expect(sentRow(3)).toMatchObject({ linked: true, holdingValue: null });
  });

  it("원가도 없는 null 수동 줄은 0 — 서버가 받는 값(수동 줄은 값이 꼭 있어야 한다)", () => {
    draw(investWith([{ ...revived, totalCost: null }]));
    save();
    expect(sentRow(1)).toMatchObject({ holdingValue: 0 });
  });
});
