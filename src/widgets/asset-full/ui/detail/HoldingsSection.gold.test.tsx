// 연동 금 보유 줄 — 시세(g 당 원화) × 수량(g)으로 평가하고, 설명은 주식 줄과 같은 짜임("3.75g · 현재가 g당 152,340원 연동").
// 시세를 못 받으면 연동 주식처럼 금액 "—" · "시세 연동 대기".
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Asset, AssetHolding } from "@/entities/asset";
import { stripInvisibleBreaks } from "@/shared/lib/copy-clean";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      o ? `${k}(${Object.values(o).join("|")})` : k,
    i18n: { language: "ko" },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@/features/asset", () => ({
  holdingsOf: () => [],
  useAssetTrades: () => ({ data: [], isLoading: false, isError: false }),
  useDeleteTrade: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

const { HoldingRow } = await import("./HoldingsSection");

const asset = {
  rowId: 9,
  assetName: "나무 계좌",
  assetType: "INVESTMENT",
  isAmountHidden: "N",
  currency: "KRW",
} as unknown as Asset;

const gold: AssetHolding = {
  rowId: 1,
  holdingType: "GOLD",
  linked: true,
  marketCode: "KRX_GOLD",
  tossSymbol: "M04020000",
  quantity: "3.75000000",
  holdingValue: null,
  nameKr: "금 99.99_1Kg",
  nameEn: "Gold 99.99_1Kg",
};

let container: HTMLUListElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("ul");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("연동 금 보유 줄", () => {
  it("평가액 = g 당 시세 × g, 설명은 g 단위 · g 당 시세", () => {
    act(() =>
      root.render(
        <HoldingRow
          asset={asset}
          holding={gold}
          price={{ price: 152_340, currency: "KRW" }}
          unitKrw={152_340}
          prevUnitKrw={null}
          live
          onOpen={() => {}}
        />,
      ),
    );
    const text = stripInvisibleBreaks(container.textContent ?? "");
    expect(text).toContain("금 99.99_1Kg");
    // 152,340 × 3.75 = 571,275
    expect(text).toContain("571,275");
    expect(text).toContain("holdings.linkedGoldSub(3.75|");
    expect(text).not.toContain("holdings.linkedSub");
  });

  it("시세를 못 받았으면 연동 주식과 같이 — 금액 —, 시세 연동 대기", () => {
    act(() =>
      root.render(
        <HoldingRow
          asset={asset}
          holding={gold}
          price={null}
          unitKrw={null}
          prevUnitKrw={null}
          live
          priceFailed
          onOpen={() => {}}
        />,
      ),
    );
    const text = container.textContent ?? "";
    expect(text).toContain("—");
    expect(text).toContain("holdings.linkedGoldPending(3.75)");
  });
});
