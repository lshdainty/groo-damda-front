// 투자 자산 폼 — 보유가 있어도 예수금 칸(2026-12-03 사용자 결정). 예전엔 보유가 생기면 예수금 칸이 사라져
// 종목을 사고 남은 현금을 고칠 길이 없었다. 지금: 보유 종목 → 예수금(고칠 수 있음) → 평가금액 합계(읽기 전용).
// 저장은 예수금만 cashBalance 로 — balance(예수금 + 보유 총액 뜻)는 싣지 않는다(두 번 세지 않게).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Asset } from "@/entities/asset";
import {
  bodyText,
  fieldControl,
  installDomStubs,
  lastButton,
  click,
  setInput,
} from "./asset-form/test-helpers";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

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
  useMyFeatures: () => ({
    data: { features: ["SECURITIES"], connectedBrokers: ["NAMU"] },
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

const invest = {
  rowId: 11,
  userRowId: 1,
  assetName: "주식계좌",
  assetType: "INVESTMENT",
  // 총액(예수금 250,000 + 보유 210,000) — 예수금 칸은 이 값이 아니라 cashBalance 로 열린다
  balance: 460_000,
  cashBalance: 250_000,
  holdingBalance: 210_000,
  currency: "KRW",
  exchangeRate: 1,
  institution: "키움증권",
  memo: null,
  color: null,
  sortOrder: 0,
  isIncludedInTotal: "Y",
  isAmountHidden: "N",
  cardCatalog: null,
  holdings: [
    {
      rowId: 1,
      holdingType: "STOCK",
      linked: true,
      tossSymbol: "005930",
      quantity: "3",
      holdingName: null,
      nameKr: "숲빛전자",
      nameEn: "Forest Electronics",
    },
  ],
  createAt: "2026-01-01T00:00:00",
  modifyAt: "2026-01-01T00:00:00",
} as unknown as Asset;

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
const cashInput = () => fieldControl("editDialog.balanceLabelInvestCash");
const totalInput = () => fieldControl("editDialog.holdingsTotalLabel");

describe("투자 자산 폼 — 보유가 있어도 예수금 칸", () => {
  it("보유가 있으면 예수금 칸(cashBalance 로 열림) 아래에 평가금액 합계(읽기 전용)", () => {
    draw(invest);
    const cash = cashInput();
    const total = totalInput();
    expect(cash).not.toBeNull();
    expect(cash!.value).toBe("250,000");
    expect(cash!.readOnly).toBe(false);
    expect(total).not.toBeNull();
    expect(total!.readOnly).toBe(true);
    expect(total!.value).toBe("210,000");
    // 예수금이 먼저, 평가금액 합계가 그 아래
    expect(
      cash!.compareDocumentPosition(total!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(bodyText()).toContain("editDialog.investCashHelp");
  });

  it("예수금을 고쳐 저장하면 cashBalance 만 싣는다 — balance 는 안 싣는다", () => {
    draw(invest);
    setInput(cashInput()!, "300000");
    click(lastButton("save"));
    expect(updated).not.toBeNull();
    expect(updated!.cashBalance).toBe(300_000);
    expect("balance" in updated!).toBe(false);
  });

  it("예수금을 안 고쳤으면 키째 뺀다(유지) — 음수 예수금이 절댓값 칸으로 뒤집혀 저장되지 않게", () => {
    draw(invest);
    click(lastButton("save"));
    expect(updated).not.toBeNull();
    expect("cashBalance" in updated!).toBe(false);
    expect("balance" in updated!).toBe(false);
  });

  it("새 투자 자산은 예수금을 cashBalance 로 싣는다", () => {
    draw(null);
    setInput(fieldControl("editDialog.nameLabel")!, "새 증권");
    setInput(cashInput()!, "50000");
    click(lastButton("addAction"));
    expect(created).not.toBeNull();
    expect(created!.cashBalance).toBe(50_000);
    expect("balance" in created!).toBe(false);
  });

  it("보유 줄 이름은 응답의 마스터 이름(언어 따름) + 코드", () => {
    draw(invest);
    const text = bodyText();
    expect(text).toContain("숲빛전자");
    expect(text).toContain("005930\u00a0· holdings.editLinkedSub");
  });
});
