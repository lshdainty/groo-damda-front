// 카테고리 · 계좌 목록을 받는 중이거나 못 받았을 때 저장된 값이 "고르지 않음" 으로 보이지 않는다 — 거래 수정 폼과 같은 "…".
// 화면 읽기에는 까닭("불러오는 중" · "불러오지 못했어요")을 준다. 저장된 값은 그대로 나간다.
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

const lists = vi.hoisted(() => {
  const s = { how: "ok" as "ok" | "loading" | "failed" };
  return {
    s,
    query: (data: unknown) => ({
      data: s.how === "ok" ? data : undefined,
      isLoading: s.how === "loading",
      isPending: s.how === "loading",
      isFetching: s.how === "loading",
      isError: s.how === "failed",
      refetch: async () => ({ data: s.how === "ok" ? data : undefined }),
    }),
  };
});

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
  useExpenseCategories: () => lists.query([category]),
}));
vi.mock("@/features/asset", () => ({
  useAssets: () => lists.query({ assets: [bank, savings] }),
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

const base: RecurringTransaction = {
  rowId: 57,
  userRowId: 18,
  categoryRowId: 11,
  categoryName: "식비",
  assetRowId: 3,
  assetName: "주거래",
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
  assetDeleted: false,
  toAssetDeleted: false,
};

const read = (key: string) => rowBtn(key).getAttribute("aria-label");
const seen = (key: string) =>
  rowBtn(key)
    .closest("[data-slot=list-item]")!
    .querySelector("[data-slot=list-suffix] [aria-hidden]")?.textContent;
const open = (recurring?: RecurringTransaction) =>
  act(() =>
    root.render(
      <RecurringAddDialog recurring={recurring} onClose={() => {}} />,
    ),
  );

describe("목록을 받지 못한 동안의 반복 거래 수정 폼", () => {
  afterEach(() => {
    lists.s.how = "ok";
  });

  it.each([
    ["loading", "common.loading"],
    ["failed", "common.loadFailed"],
  ] as const)(
    "%s — '…' 로 보이고 까닭을 읽으며, 지우기 버튼을 두지 않는다",
    (how, spoken) => {
      lists.s.how = how;
      open(base);
      for (const key of ["category", "accountCard"]) {
        expect(seen(key)).toBe("…");
        expect(read(key)).toBe(`${key}, ${spoken}`);
      }
      expect(document.querySelector("[data-slot=picker-row-clear]")).toBeNull();
      act(() => root.unmount());
      root = createRoot(container);
      open({
        ...base,
        expenseType: "TRANSFER",
        categoryRowId: null,
        toAssetRowId: 4,
      });
      for (const key of ["addTx.fromAccount", "preset.toAccount"]) {
        expect(seen(key)).toBe("…");
        expect(read(key)).toBe(`${key}, ${spoken}`);
      }
    },
  );

  it("못 받은 채 저장해도 저장된 카테고리 · 계좌를 그대로 보낸다", () => {
    lists.s.how = "failed";
    open(base);
    save("save");
    expect(sent.update).toMatchObject({ categoryRowId: 11, assetRowId: 3 });
  });

  it("고르지 않은 값은 그대로 고르라고 한다", () => {
    lists.s.how = "failed";
    open();
    expect(read("category")).toContain("pickValue");
    expect(read("accountCard")).toContain("noValue");
  });
});
