// 금 추가 — KRX 금시장 상품(금 99.99_1Kg · 미니금 99.99_100g)을 골라 연동 금 줄을 세운다.
//
// - 금 시세 연결(증권 구독 + 나무 연결)이면 상품을 고르면 연동 금 줄 — 저장은 GOLD · linked · KRX_GOLD · 상품 코드 · 수량(g)만(이름 · 평가액 null).
// - 평가액 미리보기는 시세(g 당 원화) × 수량(g).
// - 연결이 없으면 상품을 골라도 직접 입력 금 줄(이름 = 상품 이름, 코드 없음 — 수동 금에 코드는 서버 400).
// - "직접 입력" 줄은 지금까지의 빈 수동 금 줄.
// - 이미 담은 연동 금 상품은 목록에서 빠진다.
// - 연동 금 줄의 처음 수량은 1(연동 주식 · 앱 #694 와 같다) — 빈칸이면 0 으로 저장됐다.
// - 증권사 자산에서도 금 추가가 선다(KRX 금시장은 증권사 계좌에서 산다) — 코인 추가는 열지 않고, 검색 "직접 추가" 줄은 계속 주식.
// - 보유가 없을 때 안내 — 금거래소는 금 시세 연결이 있으면 시세 × g 안내, 없으면 직접 입력 안내.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { waitUntil } from "@/shared/lib/wait-until.test-utils";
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
  /** 종목 검색 질의가 받은 검색어 — 디바운스(300ms) 뒤 보낸 검색어가 닿았는지 본다 */
  stockCalls: [] as string[],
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
  useStockSearch: (q: string) => {
    st.stockCalls.push(q);
    return { data: [], isFetching: false, refetch: vi.fn() };
  },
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

const investWith = (
  holdings: AssetHolding[],
  institution: string | null = null,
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
    // 기관이 없으면 금 · 코인 단추가 다 선다
    institution,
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
  st.stockCalls = [];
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
const hasButton = (text: string) =>
  [...document.body.querySelectorAll("button")].some(
    (b) => b.textContent?.trim() === text,
  );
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

  it("연동 금 줄의 처음 수량은 1 — 손대지 않고 저장해도 0 이 아니다", () => {
    draw(investWith([]));
    const rows = openGold();
    act(() => rows[1]!.click());
    expect(fieldControl("holdings.quantity")!.value).toBe("1");
    save();
    expect(added()[0]).toMatchObject({
      holdingType: "GOLD",
      linked: true,
      tossSymbol: "M04020100",
      quantity: "1",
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

describe("기관마다 추가 단추 · 빈 보유 안내", () => {
  it("증권사 — 종목 추가 · 금 추가가 서고 코인 추가는 없다", () => {
    draw(investWith([], "삼성증권"));
    expect(hasButton("holdings.addStock")).toBe(true);
    expect(hasButton("holdings.addGold")).toBe(true);
    expect(hasButton("holdings.addCrypto")).toBe(false);
    expect(document.body.textContent).toContain("holdings.editEmptyHelp");
    expect(document.body.textContent).not.toContain(
      "holdings.editEmptyHelpGold",
    );
  });

  it("증권사 — 금 상품을 고르면 연동 금 줄로 저장된다", () => {
    draw(investWith([], "삼성증권"));
    const rows = openGold();
    act(() => rows[0]!.click());
    save();
    expect(added()[0]).toMatchObject({
      holdingType: "GOLD",
      linked: true,
      marketCode: "KRX_GOLD",
      tossSymbol: "M04020000",
      quantity: "1",
    });
  });

  it("증권사 — 종목 검색의 직접 추가 줄은 계속 주식이다(금 단추와 섞지 않는다)", async () => {
    draw(investWith([], "삼성증권"));
    click(lastButton("holdings.addStock"));
    setInput(
      document.querySelector<HTMLInputElement>(
        "[role=combobox][aria-autocomplete]",
      )!,
      "비상장",
    );
    // 서버 검색(300ms 뒤)이 나간 뒤 — 정해 둔 400ms 대신 보낸 검색어가 질의에 닿을 때까지
    await waitUntil(() => st.stockCalls[st.stockCalls.length - 1] === "비상장");
    expect(st.stockCalls[st.stockCalls.length - 1]).toBe("비상장");
    const manual = options().find((o) =>
      (o.textContent ?? "").includes("holdings.addManual"),
    );
    act(() => manual!.click());
    save();
    expect(added()[0]).toMatchObject({
      holdingType: "STOCK",
      linked: false,
      holdingName: "비상장",
    });
  });

  it("금거래소 + 금 시세 연결 — 금 추가만 서고 안내는 시세 × g", () => {
    draw(investWith([], "KRX 금시장"));
    expect(hasButton("holdings.addGold")).toBe(true);
    expect(hasButton("holdings.addStock")).toBe(false);
    expect(hasButton("holdings.addCrypto")).toBe(false);
    expect(document.body.textContent).toContain("holdings.editEmptyHelpGold");
  });

  it("금거래소 + 금 시세 연결 없음 — 안내는 평가액 직접 입력", () => {
    st.features = { features: ["SECURITIES"], connectedBrokers: ["TOSS"] };
    draw(investWith([], "KRX 금시장"));
    expect(document.body.textContent).toContain("holdings.editEmptyHelpManual");
    expect(document.body.textContent).not.toContain(
      "holdings.editEmptyHelpGold",
    );
  });

  it("코인 거래소 — 코인 추가만 서고 안내는 평가액 직접 입력(금 연결이 있어도)", () => {
    draw(investWith([], "업비트"));
    expect(hasButton("holdings.addCrypto")).toBe(true);
    expect(hasButton("holdings.addGold")).toBe(false);
    expect(hasButton("holdings.addStock")).toBe(false);
    expect(document.body.textContent).toContain("holdings.editEmptyHelpManual");
  });
});
