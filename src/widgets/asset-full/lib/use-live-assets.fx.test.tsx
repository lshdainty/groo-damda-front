// 라이브 시세가 켜져도 외화 예수금(2-C) 몫이 남는다 — 서버 holdingBalance 는 종목 평가 + 외화 원화 평가(fxCashBalance)인데,
// 라이브 평가가 그 자리를 종목 시세 합으로만 덮으면 시세가 켜진 사용자의 목록 · 합계 · 순자산에서 달러 예수금이 사라진다.
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Asset } from "@/entities/asset";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("@/features/subscription/model/useSubscription", () => ({
  useMyFeatures: () => ({
    data: { features: ["SECURITIES"], connectedBrokers: ["NAMU"] },
  }),
}));
vi.mock("@/features/stock/model/useLivePrices", () => ({
  useLivePrices: () => ({
    quoteOf: () => undefined,
    // 1주 원화 환산가 — 종목 평가 = 300,000 × 2 = 600,000
    unitKrw: () => 300_000,
    prevUnitKrw: () => 290_000,
    currencyOf: () => "USD",
    failed: false,
    failedShows: null,
    retrying: false,
    retry: vi.fn(),
  }),
}));

const { useLiveAssets } = await import("./use-live-assets");

const asset = {
  rowId: 3,
  assetType: "INVESTMENT",
  currency: "KRW",
  exchangeRate: 1,
  isIncludedInTotal: "Y",
  balance: 2_310_483,
  cashBalance: 200_000,
  // DB 기준 종목 평가 400,000 + 외화 1,710,483
  holdingBalance: 2_110_483,
  fxCashBalance: 1_710_483,
  balanceInKrw: 2_310_483,
  holdings: [
    {
      rowId: 1,
      holdingType: "STOCK",
      linked: true,
      tossSymbol: "AAPL",
      quantity: "2",
    },
  ],
  fxCash: [
    {
      rowId: 50,
      currency: "USD",
      amount: 1234.56,
      exchangeRate: 1385.5,
      krwValue: 1_710_483,
    },
  ],
} as unknown as Asset;

let out: ReturnType<typeof useLiveAssets> | null = null;
const take = (v: ReturnType<typeof useLiveAssets>) => {
  out = v;
};
function Probe({ assets }: { assets: Asset[] }) {
  const v = useLiveAssets(assets);
  useEffect(() => take(v));
  return null;
}

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  out = null;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("라이브 평가 — 외화 예수금 몫을 버리지 않는다", () => {
  it("보유 평가 = 종목 라이브 600,000 + 외화 1,710,483, 원화 합계 = 예수금 + 그 값", () => {
    act(() => root.render(<Probe assets={[asset]} />));
    const live = out!.list[0]!;
    expect(live.holdingBalance).toBe(600_000 + 1_710_483);
    expect(live.balanceInKrw).toBe(200_000 + 600_000 + 1_710_483);
    // 자산 화면 순자산 보정(asset-model liveDelta = 라이브 − DB holdingBalance)은 종목 시세 차이(+200,000)만 남는다
    expect(out!.valMap.get(3)! - asset.holdingBalance).toBe(200_000);
  });

  it("등락률은 종목 시세에서만 — 외화 몫은 등락에 안 든다", () => {
    act(() => root.render(<Probe assets={[asset]} />));
    const v = out!.investValMap.get(3)!;
    expect(v.changeAmt).toBe(20_000);
  });
});
