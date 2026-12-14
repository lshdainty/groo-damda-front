// 금 추가 — KRX 금시장 상품(금 99.99_1Kg · 미니금 99.99_100g)을 골라 연동 금 줄을 세운다.
//
// - 금 시세 연결(증권 구독 + 나무 연결)이면 상품을 고르면 연동 금 줄 — 저장은 GOLD · linked · KRX_GOLD · 상품 코드 · 수량(g)만(이름 · 평가액 null).
// - 평가액 미리보기는 시세(g 당 원화) × 수량(g).
// - 연결이 없으면 상품을 골라도 직접 입력 금 줄(이름 = 상품 이름, 코드 없음 — 수동 금에 코드는 서버 400).
// - "직접 입력" 줄은 지금까지의 빈 수동 금 줄.
// - 이미 담은 연동 금 상품은 목록에서 빠진다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Asset, AssetHolding } from "@/entities/asset";
import {
  click,
  fieldControl,
  installDomStubs,
  lastButton,
  setInput,
} from "./asset-form/test-helpers";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const st = vi.hoisted(() => ({
  features: { features: [] as string[], connectedBrokers: [] as string[] },
  products: [] as unknown[],
  productsFailed: false,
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
  useStockSearch: () => ({ data: [], isFetching: false, refetch: vi.fn() }),
}));
vi.mock("@/features/stock/model/useGoldProducts", () => ({
  useGoldProducts: () =>
    st.productsFailed
      ? {
          data: undefined,
          isError: true,
          isLoading: false,
          isFetching: false,
          refetch: vi.fn(),
        }
      : {
          data: st.products,
          isError: false,
          isLoading: false,
          isFetching: false,
          refetch: vi.fn(),
        },
}));
vi.mock("@/features/stock/model/useLivePrices", () => ({
  useLivePrices: () => ({
    quoteOf: () => ({ price: 152_340, currency: "KRW" }),
    unitKrw: (s: string) => (s === "M04020000" ? 152_340 : null),
    prevUnitKrw: () => null,
    currencyOf: () => "KRW",
    failed: false,
    failedShows: null,
    retrying: false,
    retry: vi.fn(),
  }),
}));
vi.mock("@/features/subscription/model/useSubscription", () => ({
  useMyFeatures: () => ({ data: st.features }),
}));
vi.mock("@/features/user", () => ({
  useDefaultCurrencyState: () => ({
    currency: "KRW",
    ready: true,
    ensure: async () => true,
  }),
}));

const { AssetEditDialog } = await import("./AssetEditDialog");

const kg = {
  rowId: 1,
  marketCode: "KRX_GOLD",
  symbol: "M04020000",
  standardCode: null,
  nameKr: "금 99.99_1Kg",
  nameEn: "Gold 99.99_1Kg",
  securityType: "COMMODITY",
  currency: "KRW",
  countryCode: "KR",
};
const mini = {
  ...kg,
  rowId: 2,
  symbol: "M04020100",
  nameKr: "미니금 99.99_100g",
  nameEn: "Mini Gold 99.99_100g",
};

const investWith = (holdings: AssetHolding[]): Asset =>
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
    // 기관이 없으면 금 · 코인 단추가 다 선다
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
  }) as unknown as Asset;

let container: HTMLDivElement;
let root: Root;
let updated: Record<string, unknown> | null = null;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  installDomStubs();
  st.features = {
    features: ["SECURITIES"],
    connectedBrokers: ["TOSS", "NAMU"],
  };
  st.products = [kg, mini];
  st.productsFailed = false;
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
const added = () =>
  ((updated?.holdings ?? []) as Array<Record<string, unknown>>).filter(
    (h) => h.rowId == null,
  );
const options = () => [
  ...document.body.querySelectorAll<HTMLElement>("[role=option]"),
];
const openGold = () => {
  click(lastButton("holdings.addGold"));
  return options();
};

describe("금 추가 — 금 시세 연결(나무)이 있으면 연동 금 줄", () => {
  it("두 상품과 맨 아래 직접 입력 — 상품은 마스터 이름 · 코드 · 시장", () => {
    draw(investWith([]));
    const rows = openGold();
    expect(rows).toHaveLength(3);
    expect(rows[0]!.textContent).toContain("금 99.99_1Kg");
    expect(rows[0]!.textContent).toContain("M04020000");
    expect(rows[0]!.textContent).toContain("holdings.goldMarket");
    expect(rows[1]!.textContent).toContain("미니금 99.99_100g");
    expect(rows[2]!.textContent).toContain("holdings.addGoldManual");
  });

  it("고르면 연동 금 줄 — 평가액은 g 당 시세 × g, 저장은 코드 · 수량만", () => {
    draw(investWith([]));
    const rows = openGold();
    act(() => rows[0]!.click());
    setInput(fieldControl("holdings.quantity")!, "3.75");
    // 152,340 × 3.75 = 571,275
    expect(fieldControl("holdings.value")!.value).toBe("571,275");
    save();
    expect(added()).toHaveLength(1);
    expect(added()[0]).toMatchObject({
      holdingType: "GOLD",
      linked: true,
      marketCode: "KRX_GOLD",
      tossSymbol: "M04020000",
      quantity: "3.75",
      holdingName: null,
      holdingValue: null,
    });
  });

  it("이미 담은 연동 금 상품은 목록에서 빠진다", () => {
    draw(
      investWith([
        {
          rowId: 7,
          holdingType: "GOLD",
          linked: true,
          marketCode: "KRX_GOLD",
          tossSymbol: "M04020000",
          quantity: "10",
          holdingValue: null,
          nameKr: "금 99.99_1Kg",
          nameEn: "Gold 99.99_1Kg",
        },
      ]),
    );
    const rows = openGold();
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain("미니금 99.99_100g");
  });

  it("상품을 받지 못해도 직접 입력 줄은 남는다", () => {
    st.productsFailed = true;
    draw(investWith([]));
    const rows = openGold();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.textContent).toContain("holdings.addGoldManual");
  });
});

describe("금 추가 — 금 시세 연결이 없으면 직접 입력 금 줄", () => {
  it("토스만 연결 — 상품을 골라도 수동 금(이름 = 상품 이름, 코드 키 없음)", () => {
    st.features = { features: ["SECURITIES"], connectedBrokers: ["TOSS"] };
    draw(investWith([]));
    const rows = openGold();
    act(() => rows[1]!.click());
    save();
    const row = added()[0]!;
    expect(row).toMatchObject({
      holdingType: "GOLD",
      linked: false,
      holdingName: "미니금 99.99_100g",
    });
    expect("tossSymbol" in row).toBe(false);
    expect("marketCode" in row).toBe(false);
  });

  it("직접 입력 — 빈 수동 금 줄(이름을 적어야 저장된다)", () => {
    st.features = { features: [], connectedBrokers: [] };
    draw(investWith([]));
    const rows = openGold();
    act(() => rows[rows.length - 1]!.click());
    const name = document.body.querySelector<HTMLInputElement>(
      'input[aria-label="holdings.nameLabel"]',
    )!;
    expect(name.value).toBe("");
    setInput(name, "금반지");
    save();
    expect(added()[0]).toMatchObject({
      holdingType: "GOLD",
      linked: false,
      holdingName: "금반지",
    });
  });
});
