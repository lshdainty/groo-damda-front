// 음수를 받는 금액(groo-design input.md 「음수를 받는 금액」) — 자산 폼의 세 칸이 보내는 부호.
//
// - 투자 원화 예수금(cashBalance) · 빚 아닌 계좌 잔액(입출금 · 예금 · 적금 · 현금, 외화 계좌 포함) · 외화 예수금 금액(fxCash[].amount)
//   칸 앞에 부호 단추(+/−)가 선다. 칸에는 절댓값만 보이고 부호는 단추가 든다 — 기록용 앱이라 마이너스가 정상이다.
// - 저장된 음수를 열면 단추가 − 이고, 숫자를 고쳐도 음수로 저장된다(QA B — 예전엔 계좌 잔액이 편집 한 번에 양수가 됐다).
// - 0 은 부호 없이 0 으로 보낸다. 대출 · 마이너스 통장 · 카드는 종류가 부호를 정해 단추가 없다(QA #19).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Asset } from "@/entities/asset";
import type { AssetKind } from "../lib/asset-kind";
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
vi.mock("@/features/subscription/model/useSubscription", () => ({
  useMyFeatures: () => ({ data: undefined }),
}));
vi.mock("@/features/user", () => ({
  useDefaultCurrencyState: () => ({
    currency: "KRW",
    ready: true,
    ensure: async () => true,
  }),
}));

const { AssetEditDialog } = await import("./AssetEditDialog");

const asset = (extra: Partial<Asset>): Asset =>
  ({
    rowId: 21,
    userRowId: 1,
    assetName: "내 자산",
    assetType: "BANK_ACCOUNT",
    balance: 0,
    cashBalance: 0,
    holdingBalance: 0,
    currency: "KRW",
    exchangeRate: 1,
    institution: null,
    memo: null,
    color: null,
    sortOrder: 0,
    isIncludedInTotal: "Y",
    isAmountHidden: "N",
    cardCatalog: null,
    createAt: "2026-01-01T00:00:00",
    modifyAt: "2026-01-01T00:00:00",
    ...extra,
  }) as unknown as Asset;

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

const draw = (item: Asset | null, kind?: AssetKind) =>
  act(() =>
    root.render(
      <AssetEditDialog
        item={item}
        kind={kind}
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
const save = (label = "save") => click(lastButton(label));
const signOf = (control: HTMLInputElement) =>
  control
    .closest("[data-slot=text-input]")!
    .querySelector<HTMLButtonElement>("[data-slot=text-input-sign]");
const pressed = (control: HTMLInputElement) =>
  signOf(control)?.getAttribute("aria-pressed");

describe("투자 원화 예수금", () => {
  const cash = () => fieldControl("editDialog.balanceLabelInvestCash")!;

  it("저장된 음수는 − 단추와 절댓값으로 열린다 — 칸 글 앞에 '-' 를 쓰지 않는다", () => {
    draw(asset({ assetType: "INVESTMENT", cashBalance: -50_000 }));
    expect(cash().value).toBe("50,000");
    expect(pressed(cash())).toBe("true");
    expect(signOf(cash())!.getAttribute("aria-label")).toBe("음수");
  });

  it("숫자를 고쳐도 부호가 남는다 — 음수로 저장", () => {
    draw(asset({ assetType: "INVESTMENT", cashBalance: -50_000 }));
    setInput(cash(), "60,000");
    save();
    expect(updated!.cashBalance).toBe(-60_000);
  });

  it("단추를 + 로 바꾸면 양수, 칸에 '-' 를 치면 다시 음수", () => {
    draw(asset({ assetType: "INVESTMENT", cashBalance: -50_000 }));
    click(signOf(cash()));
    expect(pressed(cash())).toBe("false");
    save();
    expect(updated!.cashBalance).toBe(50_000);
    setInput(cash(), "-40000");
    expect(cash().value).toBe("40,000");
    expect(pressed(cash())).toBe("true");
    save();
    expect(updated!.cashBalance).toBe(-40_000);
  });

  it("안 고치면 키째 뺀다(유지)", () => {
    draw(asset({ assetType: "INVESTMENT", cashBalance: -50_000 }));
    save();
    expect("cashBalance" in updated!).toBe(false);
  });

  it("값을 비워도 부호는 그대로, 0 은 부호 없이 0 으로 보낸다", () => {
    draw(asset({ assetType: "INVESTMENT", cashBalance: -50_000 }));
    setInput(cash(), "");
    expect(pressed(cash())).toBe("true");
    setInput(cash(), "0");
    expect(pressed(cash())).toBe("true");
    save();
    expect(Object.is(updated!.cashBalance, 0)).toBe(true);
  });
});

describe("계좌 잔액 — 빚 아닌 종류는 사용자가 부호를 정한다", () => {
  const balance = () => fieldControl("editDialog.balanceLabelAccount")!;

  it.each([
    ["현금", "CASH"],
    ["적금(예금 · 적금은 SAVINGS)", "SAVINGS"],
  ] as const)(
    "기존 음수 잔액(%s)을 편집해도 음수로 남는다 — 예전엔 양수로 뒤집혔다",
    (_n, assetType) => {
      draw(asset({ assetType, balance: -30_000 }));
      expect(balance().value).toBe("30,000");
      expect(pressed(balance())).toBe("true");
      setInput(balance(), "35,000");
      save();
      expect(updated!.balance).toBe(-35_000);
    },
  );

  it("외화 계좌도 같다 — 칸은 절댓값, 저장은 음수", () => {
    draw(
      asset({
        assetType: "CASH",
        balance: -120,
        currency: "USD",
        exchangeRate: 1380,
      }),
    );
    expect(balance().value).toBe("120");
    expect(pressed(balance())).toBe("true");
    save();
    expect(updated!.balance).toBe(-120);
  });

  it("입출금 잔액을 −로 바꾸면 음수로 저장한다", () => {
    draw(asset({ assetType: "BANK_ACCOUNT", balance: 10_000 }));
    expect(pressed(balance())).toBe("false");
    click(signOf(balance()));
    save();
    expect(updated!.balance).toBe(-10_000);
  });

  it("새 예금 — 칸에 '-1,234' 를 붙여 넣으면 음수로 만든다", () => {
    draw(null, "예금");
    setInput(fieldControl("editDialog.nameLabel")!, "새 예금");
    setInput(balance(), "-1,234");
    expect(balance().value).toBe("1,234");
    expect(pressed(balance())).toBe("true");
    save("addAction");
    expect(created!.balance).toBe(-1_234);
  });

  it("− 인 채 0 이면 부호 없이 0", () => {
    draw(asset({ assetType: "CASH", balance: -30_000 }));
    setInput(balance(), "0");
    save();
    expect(Object.is(updated!.balance, 0)).toBe(true);
  });

  it("대출 · 마이너스 통장은 단추가 없다 — 종류가 음수로 정한다(QA #19)", () => {
    draw(asset({ assetType: "LOAN", balance: -3_000_000 }));
    const loan = fieldControl("editDialog.balanceLabelLoan")!;
    expect(signOf(loan)).toBeNull();
    save();
    expect(updated!.balance).toBe(-3_000_000);

    act(() => root.unmount());
    root = createRoot(container);
    // 음수 입출금은 마이너스 통장으로 열린다(account-sub) — "사용 중인 금액" 을 양수로 받는다
    draw(asset({ assetType: "BANK_ACCOUNT", balance: -50_000 }));
    const used = fieldControl("editDialog.balanceLabelOverdraft")!;
    expect(signOf(used)).toBeNull();
    expect(used.value).toBe("50,000");
    save();
    expect(updated!.balance).toBe(-50_000);
  });
});

describe("외화 예수금 금액", () => {
  const withFx = (amount: number) =>
    asset({
      assetType: "INVESTMENT",
      fxCash: [{ rowId: 7, currency: "USD", amount, exchangeRate: 1380 }],
    } as Partial<Asset>);
  const fxAmount = () => fieldControl("fxCash.amount")!;

  it("저장된 음수는 − 단추와 절댓값 — 숫자를 고쳐도 음수로 보낸다", () => {
    draw(withFx(-12.5));
    expect(fxAmount().value).toBe("12.50");
    expect(pressed(fxAmount())).toBe("true");
    setInput(fxAmount(), "1,234.56");
    save();
    expect((updated!.fxCash as Array<Record<string, unknown>>)[0]!.amount).toBe(
      "-1234.56",
    );
  });

  it("단추로 + 로 바꾸면 양수, '−' 를 붙여 넣으면 음수", () => {
    draw(withFx(-12.5));
    click(signOf(fxAmount()));
    save();
    expect((updated!.fxCash as Array<Record<string, unknown>>)[0]!.amount).toBe(
      "12.5",
    );
    setInput(fxAmount(), "−7.25");
    expect(fxAmount().value).toBe("7.25");
    expect(pressed(fxAmount())).toBe("true");
    save();
    expect((updated!.fxCash as Array<Record<string, unknown>>)[0]!.amount).toBe(
      "-7.25",
    );
  });

  it('− 인 채 0 이면 부호 없이 "0"', () => {
    draw(withFx(-12.5));
    setInput(fxAmount(), "0");
    expect(pressed(fxAmount())).toBe("true");
    save();
    expect((updated!.fxCash as Array<Record<string, unknown>>)[0]!.amount).toBe(
      "0",
    );
  });
});
