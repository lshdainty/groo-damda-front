// 투자 자산 폼의 외화 예수금(2-C) — 금 · 코인처럼 전용 추가 단추와 묶음. 원화 투자 자산이고 USD 줄이 없을 때만 단추가 선다.
// 저장은 `fxCash` 키로 따로(금액 · 환율은 문자열), 투자 저장은 늘 싣는다(`[]` = 전부 삭제). holdings 에는 넣지 않는다(AST_043).
// 흡수 기준: 주식을 다 지워도 원화 예수금은 칸을 안 고쳤으면 키째 빠진다(PR #691 cashBalance 흐름) — 외화 몫이 예수금으로 부풀 길이 없다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Asset } from "@/entities/asset";
import {
  bodyText,
  buttons,
  click,
  fieldControl,
  installDomStubs,
  lastButton,
  setInput,
} from "./asset-form/test-helpers";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      o && "amount" in o
        ? `${k}:${String(o.amount)}`
        : o && "total" in o
          ? `${k}:${String(o.total)}`
          : k,
    i18n: { language: "ko" },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@/features/asset", () => ({
  useAssets: () => ({ data: { assets: [] }, isLoading: false }),
}));
vi.mock("@/features/card-catalog", () => ({
  useCardCatalogs: () => ({ data: undefined, isFetching: false }),
}));
vi.mock("@/features/stock/model/useStockMaster", () => ({
  useStockSearch: () => ({ data: [], isFetching: false }),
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
  useMyFeatures: () => ({ data: { features: [], connectedBrokers: [] } }),
}));
vi.mock("@/features/user", () => ({
  useDefaultCurrencyState: () => ({
    currency: "KRW",
    ready: true,
    ensure: async () => true,
  }),
}));

const { AssetEditDialog } = await import("./AssetEditDialog");

const base = {
  rowId: 11,
  userRowId: 1,
  assetName: "주식계좌",
  assetType: "INVESTMENT",
  // 총액 = 예수금 200,000 + 보유 평가 1,810,483(그중 외화 1,710,483)
  balance: 2_010_483,
  cashBalance: 200_000,
  holdingBalance: 1_810_483,
  fxCashBalance: 1_710_483,
  currency: "KRW",
  exchangeRate: 1,
  institution: null,
  memo: null,
  color: null,
  sortOrder: 0,
  isIncludedInTotal: "Y",
  isAmountHidden: "N",
  cardCatalog: null,
  holdings: [
    {
      rowId: 1,
      holdingType: "GOLD",
      linked: false,
      holdingName: "금 현물",
      holdingValue: 100_000,
    },
  ],
  // DB 에서 다시 읽은 모양 — 숫자, 금액 8자리 · 환율 6자리 꼴(JSON 을 풀면 1234.56 · 1385.5)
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
  createAt: "2026-01-01T00:00:00",
  modifyAt: "2026-01-01T00:00:00",
} as unknown as Asset;
const withoutFx = { ...base, fxCash: [], fxCashBalance: 0 } as Asset;

let container: HTMLDivElement;
let root: Root;
let created: Record<string, unknown> | null = null;
let updated: Record<string, unknown> | null = null;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  installDomStubs();
  created = null;
  updated = null;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
const draw = (item: Asset | null) =>
  act(() =>
    root.render(
      <AssetEditDialog
        item={item}
        kind={item ? null : "투자"}
        onClose={() => {}}
        onCreate={(v) => {
          created = v as unknown as Record<string, unknown>;
        }}
        onUpdate={(v) => {
          updated = v as unknown as Record<string, unknown>;
        }}
      />,
    ),
  );
const addFxBtn = () => buttons("holdings.addFxCash")[0];
const fxRows = () => [
  ...document.body.querySelectorAll<HTMLElement>("[data-slot=fx-cash-row]"),
];
const fxAmount = () => fieldControl("fxCash.amount");
const fxRate = () => fieldControl("form.exchangeRate");

describe("외화 예수금 — 추가 단추", () => {
  it("원화 투자 자산이고 USD 줄이 없으면 금 · 코인 옆에 단추가 선다", () => {
    draw(withoutFx);
    expect(addFxBtn()).toBeDefined();
    expect(fxRows()).toHaveLength(0);
    click(addFxBtn());
    expect(fxRows()).toHaveLength(1);
    // 통화당 한 줄 — 더하고 나면 단추가 걷힌다
    expect(addFxBtn()).toBeUndefined();
  });

  it("USD 줄이 이미 있으면 단추가 없다", () => {
    draw(base);
    expect(addFxBtn()).toBeUndefined();
    expect(fxRows()).toHaveLength(1);
  });

  it("외화(USD) 투자 자산에는 단추가 없다", () => {
    draw({ ...withoutFx, currency: "USD", exchangeRate: 1380 } as Asset);
    expect(addFxBtn()).toBeUndefined();
  });
});

describe("외화 예수금 — 칸 · 미리보기 · 합계", () => {
  it("응답 숫자로 연다 — 금액은 센트까지, 환율은 끝 0 뗀 글(정수 부분 쉼표), 아래 '약 …원'", () => {
    draw(base);
    expect(fxAmount()!.value).toBe("1,234.56");
    expect(fxRate()!.value).toBe("1,385.5");
    expect(bodyText()).toMatch(/fx\.approxKrw:1,710,483/);
    expect(bodyText()).toContain("fxCash.lineUSD");
  });

  it("합계 요약에 외화 원화 평가가 든다(보유 100,000 + 외화 1,710,483)", () => {
    draw(base);
    expect(bodyText()).toContain("holdings.editSummary:1,810,483");
    // 마이너스도 정상이다 — 칸을 고치면 미리보기 · 합계가 따라간다(100,000 − 13,650)
    // 칸에 친 '-' 는 칸 앞 부호 단추로 간다(input.md 「음수를 받는 금액」) — 칸에는 절댓값만
    setInput(fxAmount()!, "-10.5");
    expect(fxAmount()!.value).toBe("10.5");
    expect(
      fxAmount()!
        .closest("[data-slot=text-input]")!
        .querySelector("[data-slot=text-input-sign]")!
        .getAttribute("aria-pressed"),
    ).toBe("true");
    setInput(fxRate()!, "1300");
    expect(bodyText()).toMatch(/fx\.approxKrw:\u2212?13,650/);
    expect(bodyText()).toContain("holdings.editSummary:86,350");
  });

  it("센트 아래 입력은 받지 않는다(2자리에서 자른다)", () => {
    draw(base);
    setInput(fxAmount()!, "12.345");
    expect(fxAmount()!.value).toBe("12.34");
  });
});

describe("외화 예수금 — 저장 본문", () => {
  it("고치면 fxCash 를 문자열로 싣고 rowId 를 지킨다 · holdings 에는 넣지 않는다", () => {
    draw(base);
    setInput(fxAmount()!, "-10.50");
    setInput(fxRate()!, "1385.25");
    click(lastButton("save"));
    expect(updated).not.toBeNull();
    expect(updated!.fxCash).toEqual([
      {
        rowId: 50,
        currency: "USD",
        amount: "-10.5",
        exchangeRate: "1385.25",
        sortOrder: 0,
      },
    ]);
    const holdings = updated!.holdings as { holdingType: string }[];
    expect(holdings.every((h) => h.holdingType !== "CASH_FX")).toBe(true);
  });

  it("안 고쳐도 수정 때는 늘 싣는다(편집 화면이 주인) — 서버 8자리 값은 다듬어 보낸다", () => {
    draw(base);
    click(lastButton("save"));
    expect(updated!.fxCash).toEqual([
      {
        rowId: 50,
        currency: "USD",
        amount: "1234.56",
        exchangeRate: "1385.5",
        sortOrder: 0,
      },
    ]);
  });

  it("줄을 지우면 fxCash: [] 로 전부 삭제", () => {
    draw(base);
    click(
      document.body.querySelector<HTMLElement>(
        "[data-slot=fx-cash-row] button[aria-label]",
      ),
    );
    expect(fxRows()).toHaveLength(0);
    click(lastButton("save"));
    expect(updated!.fxCash).toEqual([]);
  });

  it("새 줄 — 금액 · 환율이 비면 저장하지 않고 칸 오류를 세운다", () => {
    draw(withoutFx);
    click(addFxBtn());
    click(lastButton("save"));
    expect(updated).toBeNull();
    expect(bodyText()).toContain("fxCash.amountRequired");
    expect(bodyText()).toContain("form.exchangeRateRequired");
    setInput(fxAmount()!, "300");
    setInput(fxRate()!, "1380");
    click(lastButton("save"));
    expect(updated!.fxCash).toEqual([
      {
        rowId: undefined,
        currency: "USD",
        amount: "300",
        exchangeRate: "1380",
        sortOrder: 0,
      },
    ]);
  });

  it("새 투자 자산도 fxCash 를 싣는다", () => {
    draw(null);
    setInput(fieldControl("editDialog.nameLabel")!, "새 증권");
    click(addFxBtn());
    setInput(fxAmount()!, "100");
    setInput(fxRate()!, "1400");
    click(lastButton("addAction"));
    expect(created!.fxCash).toEqual([
      {
        rowId: undefined,
        currency: "USD",
        amount: "100",
        exchangeRate: "1400",
        sortOrder: 0,
      },
    ]);
  });
});

describe("흡수 기준 — 보유를 다 지워도 외화 몫은 원화 예수금으로 가지 않는다", () => {
  it("금을 지우고 저장: holdings [] · 예수금 키 없음(유지) · 외화 줄은 그대로", () => {
    draw(base);
    // 예수금 칸은 cashBalance(200,000)로 열린다 — balance(총액)나 holdingBalance(외화 몫 포함)가 아니다
    expect(fieldControl("editDialog.balanceLabelInvestCash")!.value).toBe(
      "200,000",
    );
    click(
      document.body.querySelector<HTMLElement>(
        "[data-slot=holding-row] button[aria-label]",
      ),
    );
    click(lastButton("save"));
    expect(updated!.holdings).toEqual([]);
    expect("cashBalance" in updated!).toBe(false);
    expect("balance" in updated!).toBe(false);
    expect((updated!.fxCash as unknown[]).length).toBe(1);
  });
});

describe("바뀐 값(dirty) 판정에 든다", () => {
  it("새 자산에서 외화 줄만 더해도 ← 가 '작성한 내용이 사라져요' 를 묻는다", () => {
    draw(null);
    click(addFxBtn());
    click(
      document.querySelector<HTMLElement>(
        "[data-slot=bottom-sheet-back],[data-slot=dialog-back]",
      ),
    );
    const leave = [
      ...document.body.querySelectorAll<HTMLElement>("button"),
    ].find((b) => ["나가기", "Leave"].includes(b.textContent?.trim() ?? ""));
    expect(leave).toBeDefined();
  });
});

describe("통화를 외화로 바꿨는데 외화 줄이 남았다", () => {
  it("서버가 막는 조합(AST_038) — 줄을 몰래 지우지 않고 말하고 저장하지 않는다", () => {
    draw({ ...base, currency: "USD", exchangeRate: 1380 } as Asset);
    expect(bodyText()).toContain("fxCash.foreignAsset");
    click(lastButton("save"));
    expect(updated).toBeNull();
  });
});
