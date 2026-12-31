// 반복이 지운 계좌를 가리킬 때 수정 폼 — 열자마자 그 칸의 오류 자리에 "삭제된 계좌예요. 다시 골라주세요." 를 보인다.
//
// 종전엔 폼이 지운 계좌를 조용히 비워 "선택…" 만 보였다 — 왜 비었는지 몰랐다. 그 계좌는 서버 목록(/assets)에 없다.
// 지운 계좌 id 는 처음부터 싣지 않는다 — 목록을 받기 전에 저장해도 서버가 404 로 거절하지 않게.
import { mutateAsyncOf } from "@/shared/lib/mutate-async.test-util";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Asset } from "@/entities/asset";
import type { ExpenseCategory } from "@/entities/expense";
import type { RecurringTransaction } from "@/entities/recurring-transaction";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const sent = vi.hoisted(() => ({
  create: null as Record<string, unknown> | null,
  update: null as Record<string, unknown> | null,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      o ? `${k}${JSON.stringify(o)}` : k,
    i18n: { language: "ko" },
  }),
  Trans: ({ children }: { children?: unknown }) => children ?? null,
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@/features/expense", () => ({
  useExpenseCategories: () => ({ data: [category], isLoading: false }),
}));
vi.mock("@/features/asset", () => ({
  useAssets: () => ({
    data: { assets: [bank, savings, card] },
    isLoading: false,
  }),
}));
vi.mock("@/features/recurring-transaction", () => ({
  useCreateRecurringTransaction: () => ({
    mutateAsync: mutateAsyncOf((data: Record<string, unknown>) => {
      sent.create = data;
    }),
    isPending: false,
  }),
  useUpdateRecurringTransaction: () => ({
    mutateAsync: mutateAsyncOf((arg: { data: Record<string, unknown> }) => {
      sent.update = arg.data;
    }),
    isPending: false,
  }),
}));

const category: ExpenseCategory = {
  rowId: 11,
  categoryName: "식비",
  icon: null,
  color: "#2c70bf",
  expenseType: "EXPENSE",
  sortOrder: 0,
  parentRowId: null,
  hasChildren: false,
  createAt: "2026-01-01T00:00:00",
  modifyAt: "2026-01-01T00:00:00",
};

const bank: Asset = {
  rowId: 3,
  userRowId: 1,
  assetName: "주거래",
  assetType: "BANK_ACCOUNT",
  balance: 0,
  cashBalance: 0,
  holdingBalance: 0,
  currency: "KRW",
  exchangeRate: 1,
  color: null,
  institution: "국민",
  memo: null,
  sortOrder: 0,
  isIncludedInTotal: "Y",
  isAmountHidden: "N",
  cardCatalog: null,
  createAt: "2026-01-01T00:00:00",
  modifyAt: "2026-01-01T00:00:00",
};
const savings: Asset = {
  ...bank,
  rowId: 4,
  assetName: "청약",
  assetType: "SAVINGS",
};
const card: Asset = {
  ...bank,
  rowId: 5,
  assetName: "체크",
  assetType: "CHECK_CARD",
};

const { RecurringAddDialog } = await import("./RecurringAddDialog");

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
  window.history.replaceState(null, "");
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  sent.create = null;
  sent.update = null;
  const proto = window.HTMLElement.prototype as unknown as Record<
    string,
    unknown
  >;
  proto.hasPointerCapture = () => false;
  proto.setPointerCapture = () => {};
  proto.releasePointerCapture = () => {};
  proto.scrollIntoView = () => {};
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  document.body.removeAttribute("style");
  await new Promise((r) => setTimeout(r, 50));
});

const byText = <T extends Element>(selector: string, text: string) =>
  [...document.body.querySelectorAll<T>(selector)].find(
    (el) => el.textContent?.trim() === text,
  );

/** 주 버튼 — 켜 둔 채 누를 때 검증한다 */
function save(label = "add") {
  const btn = byText<HTMLButtonElement>("button", label);
  if (!btn) throw new Error("저장 버튼을 찾지 못했다");
  act(() => btn.dispatchEvent(new MouseEvent("click", { bubbles: true })));
}

const rowBtn = (key: string) =>
  [...document.body.querySelectorAll<HTMLElement>("button")].find((b) =>
    b.textContent?.startsWith(key),
  )!;
const click = (el: Element) =>
  act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 0));
  });
const surface = () =>
  [
    ...document.querySelectorAll("[role=dialog]:not([data-state=closed])"),
  ].slice(-1)[0]!;
const choose = async (rowKey: string, text: string) => {
  await click(rowBtn(rowKey));
  const b = [...surface().querySelectorAll<HTMLElement>("button")].find((x) =>
    x.textContent?.includes(text),
  );
  await click(b!);
};
/** 그 칸의 오류 자리(aria-describedby) 글 — 없으면 "" */
const rowOf = (key: string) => {
  const id = rowBtn(key).getAttribute("aria-describedby");
  return (id && document.getElementById(id)?.textContent) || "";
};

const base: RecurringTransaction = {
  rowId: 57,
  userRowId: 18,
  categoryRowId: 11,
  categoryName: "식비",
  assetRowId: 163,
  assetName: "지운 통장",
  toAssetRowId: null,
  toAssetName: null,
  fee: null,
  interestAmount: null,
  sourceExpenseRowId: null,
  expenseType: "EXPENSE",
  amount: 7_000,
  description: null,
  merchant: "관리비",
  paymentMethod: null,
  frequency: "MONTHLY",
  intervalValue: 1,
  dayOfWeek: null,
  dayOfMonth: 25,
  executionTime: "09:00:00",
  startDate: "2026-01-25",
  endDate: null,
  maxOccurrences: null,
  executedCount: 0,
  nextExecutionDate: "2026-11-25",
  lastExecutedAt: null,
  isActive: "N",
  autoLog: true,
  notifyDayBefore: false,
  createAt: "2026-01-01T00:00:00",
  modifyAt: "2026-01-01T00:00:00",
  assetDeleted: true,
  toAssetDeleted: false,
};

const transfer: RecurringTransaction = {
  ...base,
  categoryRowId: null,
  categoryName: null,
  merchant: null,
  expenseType: "TRANSFER",
  assetRowId: 3,
  assetName: "주거래",
  assetDeleted: false,
  toAssetRowId: 165,
  toAssetName: "지운 적금",
  toAssetDeleted: true,
};

describe("지운 계좌를 가리키는 반복의 수정 폼", () => {
  it("지출 — 열자마자 계좌 칸에 안내가 뜨고, 저장해도 지운 계좌 id 를 싣지 않는다", () => {
    act(() =>
      root.render(<RecurringAddDialog recurring={base} onClose={() => {}} />),
    );
    expect(rowOf("accountCard")).toContain("errAssetDeleted");
    save("save");
    expect(sent.update).not.toBeNull();
    expect(sent.update!.assetRowId).toBeUndefined();
  });

  it("지출 — 다른 계좌를 고르면 안내가 사라지고 고른 계좌가 실린다", async () => {
    act(() =>
      root.render(<RecurringAddDialog recurring={base} onClose={() => {}} />),
    );
    await choose("accountCard", "주거래");
    expect(rowOf("accountCard")).not.toContain("errAssetDeleted");
    save("save");
    expect(sent.update!.assetRowId).toBe(3);
  });

  it("이체 — 지운 받는 계좌 칸에만 안내가 뜨고, 다시 고르기 전엔 저장되지 않는다", () => {
    act(() =>
      root.render(
        <RecurringAddDialog recurring={transfer} onClose={() => {}} />,
      ),
    );
    expect(rowOf("preset.toAccount")).toContain("errAssetDeleted");
    expect(rowOf("addTx.fromAccount")).not.toContain("errAssetDeleted");
    save("save");
    expect(sent.update).toBeNull();
  });

  it("이체 — 받는 계좌를 다시 고르면 안내가 내려가고 저장된다", async () => {
    act(() =>
      root.render(
        <RecurringAddDialog recurring={transfer} onClose={() => {}} />,
      ),
    );
    await choose("preset.toAccount", "청약");
    expect(rowOf("preset.toAccount")).not.toContain("errAssetDeleted");
    save("save");
    expect(sent.update!.toAssetRowId).toBe(4);
  });

  it("지우지 않은 계좌면 안내가 없다", () => {
    act(() =>
      root.render(
        <RecurringAddDialog
          recurring={{ ...base, assetRowId: 3, assetDeleted: false }}
          onClose={() => {}}
        />,
      ),
    );
    expect(document.body.textContent).not.toContain("errAssetDeleted");
  });
});
