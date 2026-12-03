// 수동 보유 줄의 평가액(QA) — 전량 매도를 취소해 되살린 줄 · 매매로 처음 생긴 수동 줄은 holdingValue 가 null 이다.
// 서버는 그 줄을 원가(holdingValue ?? totalCost)로 평가하는데 화면이 "0원" 을 찍어 줄 합계와 머리 평가액이 갈라졌다.
// 잠그는 것: ① null 수동 줄은 원가로 보인다 ② 줄 합계 = 투자 평가 합계(useInvestValuation) — 연동 줄이 섞여도
// ③ 수동만 든 자산은 줄 합계 = 서버 holdingBalance(머리 평가액은 그 값을 읽는다).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Asset, AssetHolding } from "@/entities/asset";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@/features/asset", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/asset")>()),
  useAssetTrades: () => ({ data: [], isLoading: false, isError: false }),
  useDeleteTrade: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/features/subscription/model/useSubscription", () => ({
  useMyFeatures: () => ({
    data: { features: ["SECURITIES"], connectedBrokers: ["NAMU"] },
  }),
}));
vi.mock("@/features/stock/model/useLivePrices", () => ({
  useLivePrices: () => ({
    quoteOf: () => ({ price: 70_000, currency: "KRW" }),
    unitKrw: () => 70_000,
    prevUnitKrw: () => null,
    currencyOf: () => "KRW",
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

const { HoldingsSection } = await import("./HoldingsSection");
const { useInvestValuation } = await import("@/features/asset");

/** 전량 매도 취소로 되살아난 줄 — holdingValue null, 원가만 있다 */
const revived: AssetHolding = {
  rowId: 1,
  holdingType: "STOCK",
  linked: false,
  holdingName: "비상장 주식",
  quantity: "5",
  holdingValue: null,
  totalCost: 500_000,
};
/** 값을 적어 둔 수동 줄 — 원가와 달라도 적은 값 */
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
  tossSymbol: "005930",
  quantity: "3",
  nameKr: "숲길전자",
  totalCost: 150_000,
};

const assetWith = (holdings: AssetHolding[], extra: Partial<Asset> = {}) =>
  ({
    rowId: 9,
    assetName: "나무 계좌",
    assetType: "INVESTMENT",
    isAmountHidden: "N",
    currency: "KRW",
    holdings,
    ...extra,
  }) as unknown as Asset;

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

/** 투자 평가 합계(머리 평가액이 읽는 값)를 글로 꺼내 둔다 */
function Valuation({ asset }: { asset: Asset }) {
  const value = useInvestValuation([asset]).get(asset.rowId)?.value;
  return <span data-testid="valuation">{value ?? ""}</span>;
}
const valuation = () =>
  Number(
    container.querySelector("[data-testid=valuation]")!.textContent || NaN,
  );
const draw = (asset: Asset) =>
  act(() =>
    root.render(
      <>
        <HoldingsSection asset={asset} />
        <Valuation asset={asset} />
      </>,
    ),
  );
/** 보유 줄마다 보이는 평가액(원) — 줄 뒤 기둥의 금액 글 */
const rowValues = () =>
  [
    ...container.querySelectorAll<HTMLElement>(
      "[data-slot=asset-detail-holdings] [data-slot=list-item] .text-end.text-t5",
    ),
  ].map((el) => Number(el.textContent!.replace(/[^\d]/g, "")));

describe("수동 보유 줄 평가액", () => {
  it("holdingValue 가 null 인 수동 줄은 '0원' 이 아니라 원가로 보인다", () => {
    draw(assetWith([revived, typed], { holdingBalance: 620_000 }));
    const values = rowValues();
    expect(values).toHaveLength(2);
    expect(values).toContain(500_000);
    expect(values).toContain(120_000);
    expect(values).not.toContain(0);
  });

  it("줄 합계 = 투자 평가 합계 — 연동(70,000 × 3)과 null 수동 줄이 섞여도", () => {
    draw(assetWith([revived, typed, linked]));
    const sum = rowValues().reduce((s, v) => s + v, 0);
    expect(sum).toBe(210_000 + 500_000 + 120_000);
    expect(valuation()).toBe(sum);
  });

  it("수동만 든 자산 — 줄 합계가 서버 holdingBalance(holdingValue ?? totalCost 합)와 같다", () => {
    // 서버 규칙: 수동 줄 평가 = holdingValue ?? totalCost → 500,000 + 120,000
    const asset = assetWith([revived, typed], { holdingBalance: 620_000 });
    draw(asset);
    const sum = rowValues().reduce((s, v) => s + v, 0);
    expect(sum).toBe(asset.holdingBalance);
  });
});
