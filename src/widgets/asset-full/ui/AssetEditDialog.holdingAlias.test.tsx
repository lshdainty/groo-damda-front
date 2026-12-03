// 수동 보유의 종목코드 · 별칭(2026-12-03 결정 D) — 저장 본문과 이름 칸.
//
// - 비구독(시세 게이트 밖)이 종목 검색으로 고른 줄은 수동 줄이지만 코드(marketCode · tossSymbol)를 들고 간다. 유형은 늘 STOCK(QA D8).
// - 코드 있는 수동 줄의 이름 칸은 별칭을 고친다 — holdingName 은 매매 짝 키라 그대로 둔다. 비우면 "" (해제).
// - 별칭 · 코드는 Patch(키 없음 = 유지) — 안 고친 줄 · 코드 없는 옛 줄은 키째 뺀다.
// - 투자 예수금 음수(QA B) — 칸이 "-50,000" 으로 보이고, 숫자를 고쳐도 부호가 남는다.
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

const apple = {
  symbol: "AAPL",
  marketCode: "NAS",
  nameKr: "애플",
  nameEn: "Apple Inc.",
};

const gold: AssetHolding = {
  rowId: 1,
  holdingType: "GOLD",
  linked: false,
  holdingName: "금 현물",
  holdingValue: 500_000,
  quantity: "3.75",
};
const codedManual: AssetHolding = {
  rowId: 2,
  holdingType: "STOCK",
  linked: false,
  marketCode: "NAS",
  tossSymbol: "AAPL",
  holdingName: "애플",
  holdingAlias: "내 애플",
  holdingValue: 100_000,
  nameKr: "애플",
  nameEn: "Apple Inc.",
};
const plainManual: AssetHolding = {
  rowId: 3,
  holdingType: "STOCK",
  linked: false,
  holdingName: "비상장 주식",
  holdingValue: 10_000,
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
  st.results = [apple];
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
const inputsByLabel = (label: string) => [
  ...document.body.querySelectorAll<HTMLInputElement>(
    `input[aria-label="${label}"]`,
  ),
];
const options = () => [
  ...document.body.querySelectorAll<HTMLElement>("[role=option]"),
];
/** 종목 추가 → 검색어 → 고를 수 있는 줄들 */
function searchStock(q: string) {
  click(lastButton("holdings.addStock"));
  const search = document.body.querySelector<HTMLInputElement>(
    "input[role=combobox]",
  );
  if (!search) throw new Error("검색칸을 찾지 못했다");
  setInput(search, q);
  return options();
}

describe("종목 검색으로 고른 수동 줄(비구독)", () => {
  it("금만 든 자산에서 골라도 STOCK — 코드 · 시장코드를 싣고, 항목명은 보이던 이름(QA D8)", () => {
    draw(investWith([gold]));
    const found = searchStock("애플");
    act(() => found[0]!.click());
    save();
    const added = sentHoldings().find((h) => h.rowId == null)!;
    expect(added).toMatchObject({
      holdingType: "STOCK",
      linked: false,
      marketCode: "NAS",
      tossSymbol: "AAPL",
      holdingName: "애플",
    });
    // 새 줄은 별칭이 없다 — 키도 없다
    expect("holdingAlias" in added).toBe(false);
  });

  it("이미 담은 코드 든 수동 줄의 종목은 목록에서 빠진다 — 같은 수동 줄이 또 생기지 않게", () => {
    draw(investWith([codedManual]));
    const found = searchStock("애플");
    // 남는 건 "직접 추가" 줄 하나
    expect(found).toHaveLength(1);
    expect(found[0]!.textContent).toContain("holdings.addManual");
  });

  it("구독 뒤(시세 게이트 안)에는 같은 종목을 골라 연동 줄을 세울 수 있다 — 저장하면 서버가 합친다(승격)", () => {
    st.live = true;
    draw(investWith([codedManual]));
    const found = searchStock("애플");
    expect(found).toHaveLength(2);
    act(() => found[0]!.click());
    save();
    expect(sentHoldings()).toHaveLength(2);
    expect(sentRow(2)).toMatchObject({ linked: false, tossSymbol: "AAPL" });
    expect(sentHoldings().find((h) => h.rowId == null)).toMatchObject({
      linked: true,
      tossSymbol: "AAPL",
      marketCode: "NAS",
    });
  });
});

describe("코드 있는 수동 줄 — 이름 칸은 별칭", () => {
  it("칸은 별칭 · 자리 글은 마스터 이름 · 뒤 글은 코드", () => {
    draw(investWith([codedManual]));
    const [alias] = inputsByLabel("holdings.aliasLabel");
    expect(alias).toBeDefined();
    expect(alias!.value).toBe("내 애플");
    expect(alias!.placeholder).toBe("애플");
    expect(alias!.maxLength).toBe(100);
    expect(document.body.textContent).toContain("AAPL");
  });

  it("안 고치면 별칭 키가 없다(유지) — 코드는 그대로 싣는다", () => {
    draw(investWith([codedManual]));
    save();
    const row = sentRow(2)!;
    expect(row).toMatchObject({
      linked: false,
      marketCode: "NAS",
      tossSymbol: "AAPL",
      holdingName: "애플",
    });
    expect("holdingAlias" in row).toBe(false);
  });

  it("고치면 holdingAlias 로 — holdingName(매매 짝 키)은 그대로", () => {
    draw(investWith([codedManual]));
    setInput(inputsByLabel("holdings.aliasLabel")[0]!, "  장기 애플 ");
    save();
    expect(sentRow(2)).toMatchObject({
      holdingAlias: "장기 애플",
      holdingName: "애플",
    });
  });

  it('비우면 "" — 별칭 해제', () => {
    draw(investWith([codedManual]));
    setInput(inputsByLabel("holdings.aliasLabel")[0]!, "");
    save();
    expect(sentRow(2)).toMatchObject({ holdingAlias: "", holdingName: "애플" });
  });

  it("별칭이 없던 줄에 붙인다", () => {
    draw(investWith([{ ...codedManual, holdingAlias: null }]));
    const [alias] = inputsByLabel("holdings.aliasLabel");
    expect(alias!.value).toBe("");
    setInput(alias!, "내 애플");
    save();
    expect(sentRow(2)!.holdingAlias).toBe("내 애플");
  });
});

describe("코드 없는 옛 줄(직접 입력 · 금) — 지금처럼", () => {
  it("이름 칸은 holdingName 을 고치고, 코드 · 별칭 키가 없다", () => {
    draw(investWith([plainManual, gold]));
    expect(inputsByLabel("holdings.aliasLabel")).toHaveLength(0);
    setInput(inputsByLabel("holdings.nameLabel")[0]!, "장외 주식");
    save();
    for (const rowId of [3, 1]) {
      const row = sentRow(rowId)!;
      expect("tossSymbol" in row).toBe(false);
      expect("marketCode" in row).toBe(false);
      expect("holdingAlias" in row).toBe(false);
    }
    expect(sentRow(3)!.holdingName).toBe("장외 주식");
    expect(sentRow(1)!.holdingType).toBe("GOLD");
  });

  it("연동 줄은 지금처럼 코드를 싣고 별칭 키는 없다", () => {
    st.live = true;
    draw(
      investWith([
        {
          rowId: 4,
          holdingType: "STOCK",
          linked: true,
          marketCode: "KOSPI",
          tossSymbol: "005930",
          quantity: "3",
          holdingAlias: "삼전",
          nameKr: "숲빛전자",
        },
      ]),
    );
    save();
    const row = sentRow(4)!;
    expect(row).toMatchObject({
      linked: true,
      tossSymbol: "005930",
      marketCode: "KOSPI",
    });
    expect("holdingAlias" in row).toBe(false);
  });
});

describe("투자 예수금 음수(QA B)", () => {
  const minus = () => investWith([gold], { cashBalance: -50_000 });
  const cash = () => fieldControl("editDialog.balanceLabelInvestCash")!;

  it('칸이 "-50,000" 으로 보인다 — 부호를 떼지 않는다', () => {
    draw(minus());
    expect(cash().value).toBe("-50,000");
  });

  it("숫자를 고쳐도 부호가 남는다 — 음수로 저장", () => {
    draw(minus());
    setInput(cash(), "-60,000");
    expect(cash().value).toBe("-60,000");
    save();
    expect(updated!.cashBalance).toBe(-60_000);
  });

  it("안 고치면 키째 뺀다(유지)", () => {
    draw(minus());
    save();
    expect("cashBalance" in updated!).toBe(false);
  });

  it("다 비우고 다시 치면 양수 — 부호 키는 받지 않는다(앱 금액 칸과 같다)", () => {
    draw(minus());
    setInput(cash(), "");
    setInput(cash(), "70000");
    expect(cash().value).toBe("70,000");
    save();
    expect(updated!.cashBalance).toBe(70_000);
  });

  it("양수 예수금은 부호 없이 — 다른 자산 유형의 절댓값 칸은 그대로", () => {
    draw(investWith([gold], { cashBalance: 50_000 }));
    expect(cash().value).toBe("50,000");
    setInput(cash(), "-40000");
    expect(cash().value).toBe("40,000");
    save();
    expect(updated!.cashBalance).toBe(40_000);
  });
});

describe("숫자 칸 — 쓰는 동안 쉼표(input.md 「숫자 · 금액」)", () => {
  const withFx = () =>
    investWith([{ ...gold, quantity: "1234.5" }], {
      fxCash: [{ rowId: 7, currency: "USD", amount: 0, exchangeRate: 1380 }],
    });
  const fxAmount = () => fieldControl("fxCash.amount")!;
  const fxRate = () => fieldControl("form.exchangeRate")!;
  const qty = () => fieldControl("holdings.quantity")!;
  /** 캐럿을 `caret` 에 둔 채 글을 친다 — 브라우저가 onChange 에 넘기는 모양 그대로 */
  async function typeAt(el: HTMLInputElement, value: string, caret: number) {
    el.focus();
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value",
    )?.set;
    await act(async () => {
      setter?.call(el, value);
      el.setSelectionRange(caret, caret);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  it("보유 수량 · 외화 금액(음수) · 환율이 쉼표로 보인다 — 소수는 그대로", () => {
    draw(withFx());
    expect(qty().value).toBe("1,234.5");
    setInput(fxAmount(), "-1234.56");
    expect(fxAmount().value).toBe("-1,234.56");
    setInput(fxRate(), "1385.5");
    expect(fxRate().value).toBe("1,385.5");
    setInput(qty(), "0.05");
    expect(qty().value).toBe("0.05");
  });

  it("쉼표 찍힌 칸을 고쳐도 저장 본문에는 쉼표가 없다", () => {
    draw(withFx());
    setInput(fxAmount(), "-1,234.56");
    setInput(fxRate(), "1,385.5");
    setInput(qty(), "12,345.678");
    save();
    expect(updated!.fxCash).toEqual([
      {
        rowId: 7,
        currency: "USD",
        amount: "-1234.56",
        exchangeRate: "1385.5",
        sortOrder: 0,
      },
    ]);
    expect(sentRow(1)!.quantity).toBe("12345.678");
  });

  it("가운데에 쳐서 쉼표가 새로 끼어도 캐럿은 친 글자 뒤에 남는다", async () => {
    draw(withFx());
    // "1,234.5" 의 "1,23" 뒤(4)에 9 → 칸 글 "1,2394.5", 캐럿 5 → "12,394.5" 의 "12,39" 뒤(5)
    await typeAt(qty(), "1,2394.5", 5);
    expect(qty().value).toBe("12,394.5");
    expect(qty().selectionStart).toBe(5);
    // 부호 있는 금액: "-1234" 의 "-12" 뒤(3)에 친 칸 → "-1,234" 에서 "-1,2" 뒤(4)
    await typeAt(fxAmount(), "-1234", 3);
    expect(fxAmount().value).toBe("-1,234");
    expect(fxAmount().selectionStart).toBe(4);
  });
});
