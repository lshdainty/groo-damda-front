// 카테고리 관리 — 표면이 닫힌 뒤 초점(alert-dialog.md 175 · bottom-sheet.md "닫힌 뒤").
// 화면은 초점을 따로 돌려주지 않는다 — ds 겹침 표면 한 길(overlay-utils 의 둘레)이 맡는다. 그래서 스텁도 진짜 ds 표면
// (ResponsiveDialog)으로 감싸 그 길을 그대로 탄다(폼 속만 스텁).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ResponsiveDialog, ResponsiveDialogContent } from "@/shared/ds/dialog";
import { waitUntil } from "@/shared/lib/wait-until.test-utils";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      o ? `${k}${JSON.stringify(o)}` : k,
    i18n: { language: "ko" },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

const state: {
  categories: unknown[] | undefined;
  isLoading: boolean;
  recurrings: { categoryRowId: number | null }[] | undefined;
  deleteMutate: ReturnType<typeof vi.fn>;
  refetch: ReturnType<typeof vi.fn>;
} = {
  categories: [],
  isLoading: false,
  recurrings: [],
  deleteMutate: vi.fn().mockResolvedValue(undefined),
  refetch: vi.fn(),
};
const snack: Array<{
  message: string;
  tone?: string;
  action?: { onClick: () => void };
}> = [];
vi.mock("@/shared/ds/snackbar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/ds/snackbar")>()),
  useSnackbar: () => ({
    show: (o: { message: string }) => snack.push(o),
    dismiss: () => {},
  }),
}));
const mutation = () => ({
  mutate: () => {},
  mutateAsync: () => Promise.resolve(),
  reset: () => {},
  isPending: false,
  isError: false,
  error: null,
});
vi.mock("@/features/expense", () => ({
  useExpenseCategories: () => ({
    data: state.categories,
    isLoading: state.isLoading,
    refetch: state.refetch,
  }),
  useCreateExpenseCategory: mutation,
  useUpdateExpenseCategory: mutation,
  useDeleteExpenseCategory: () => ({
    mutateAsync: state.deleteMutate,
    reset: () => {},
    isPending: false,
  }),
  useReorderExpenseCategories: mutation,
  useExpenseBudgets: () => ({ data: [] }),
  useRangeSummary: () => ({ data: undefined }),
}));
vi.mock("@/features/recurring-transaction", () => ({
  useRecurringTransactions: () => ({ data: state.recurrings }),
}));
vi.mock("@/features/expense/ui/CategoryMoveTxDialog", () => ({
  CategoryMoveTxDialog: (p: {
    source: { rowId: number };
    onClose: () => void;
  }) => (
    <ResponsiveDialog open onOpenChange={(o) => !o && p.onClose()}>
      <ResponsiveDialogContent title="move">
        <button data-act="close-move" onClick={p.onClose} />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  ),
}));
vi.mock("./CategoryEditDialog", () => ({
  CategoryEditDialog: (p: {
    cat: { rowId: number } | null;
    onClose: () => void;
    onMoveTx?: (c: never) => void;
    onDelete?: (c: never) => void;
  }) => (
    <ResponsiveDialog open onOpenChange={(o) => !o && p.onClose()}>
      <ResponsiveDialogContent title="edit">
        <div data-stub="edit">
          <button data-act="close-edit" onClick={p.onClose} />
          <button
            data-act="move"
            onClick={() => p.onMoveTx?.(p.cat as never)}
          />
          <button
            data-act="delete"
            onClick={() => p.onDelete?.(p.cat as never)}
          />
        </div>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  ),
}));

const { CategoryManager } = await import("./CategoryManager");

const cat = (
  rowId: number,
  name: string,
  parentRowId: number | null = null,
  extra: Record<string, unknown> = {},
) => ({
  rowId,
  categoryName: name,
  expenseType: "EXPENSE",
  parentRowId,
  sortOrder: rowId,
  color: "#2c70bf",
  icon: "tag",
  hasChildren: false,
  ...extra,
});
// 식비(하위 있음) > 점심 · 교통 · 카페
const sample = () => [
  cat(1, "식비", null, { hasChildren: true }),
  cat(3, "점심", 1),
  cat(2, "교통"),
  cat(5, "카페"),
];

let container: HTMLDivElement;
let root: Root;
const render = () => act(() => root.render(<CategoryManager mobile />));
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
  window.history.replaceState(null, "");
  window.matchMedia = ((query: string) => ({
    matches: query.includes("never-wide"),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  state.categories = sample();
  state.isLoading = false;
  state.recurrings = [];
  // 서버가 지우면 다시 받은 목록에서 그 줄이 빠진다
  state.deleteMutate = vi.fn().mockImplementation(async (id: number) => {
    state.categories = (state.categories as { rowId: number }[]).filter(
      (c) => c.rowId !== id,
    );
    render();
  });
  snack.length = 0;
  state.refetch = vi.fn();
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

// 누른 뒤 무엇을 기다릴지는 부르는 쪽이 정한다(표면이 서기 · 다 내려가고 초점이 돌아오기)
const click = async (el: Element) => {
  await act(async () => {
    (el as HTMLElement).focus();
    el.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true }),
    );
    await new Promise((r) => setTimeout(r, 0));
  });
};
const rowBtn = (text: string) =>
  Array.from(
    container.querySelectorAll<HTMLElement>("[data-category-row]"),
  ).find((b) => b.textContent?.includes(text))!;
const stubAct = (name: string) =>
  document.querySelector<HTMLElement>(`[data-act=${name}]`)!;
const alertButton = (text: string) =>
  Array.from(
    document.querySelectorAll<HTMLElement>("[role=alertdialog] button"),
  ).find((b) => b.textContent === text)!;
const focusedRow = () =>
  (document.activeElement as HTMLElement | null)?.closest<HTMLElement>(
    "[data-category-row]",
  )?.dataset.categoryRow ?? null;
const listHead = () => container.querySelector('[data-slot="list-header"]');
const surface = (sel: string) => document.querySelector(sel) !== null;
/** 겹침 표면이 하나도 안 남았다 — 닫힘(Presence)이 끝나 ds 가 초점을 돌려줄 때다 */
const allClosed = () =>
  document.querySelector("[role=dialog], [role=alertdialog]") === null;
/** 표면이 다 내려가고 초점이 [cond] 에 설 때까지 — 잠깐 거쳐 가는 초점이 아니라 닫힘이 끝난 뒤의 초점을 본다 */
const settle = (cond: () => boolean) => waitUntil(() => allClosed() && cond());

describe("표면이 닫힌 뒤 초점 — ds 한 길", () => {
  it("수정 시트를 닫으면 연 줄로", async () => {
    render();
    await click(rowBtn("교통"));
    await waitUntil(() => surface("[data-stub=edit]"));
    expect(document.querySelector("[data-stub=edit]")).not.toBeNull();
    await click(stubAct("close-edit"));
    await settle(() => focusedRow() === "2");
    expect(allClosed()).toBe(true);
    expect(focusedRow()).toBe("2");
  });

  it("⋮ → 거래 옮기기 시트를 닫으면 그 카테고리 줄로", async () => {
    render();
    await click(rowBtn("교통"));
    await waitUntil(() => surface("[data-stub=edit]"));
    await click(stubAct("move"));
    await waitUntil(() => surface("[data-act=close-move]"));
    await click(stubAct("close-move"));
    await settle(() => focusedRow() === "2");
    expect(allClosed()).toBe(true);
    expect(focusedRow()).toBe("2");
  });

  it("⋮ → 삭제를 취소하면 그 줄로", async () => {
    render();
    await click(rowBtn("교통"));
    await waitUntil(() => surface("[data-stub=edit]"));
    await click(stubAct("delete"));
    await waitUntil(() => surface("[role=alertdialog]"));
    expect(document.querySelector("[role=alertdialog]")).not.toBeNull();
    await click(alertButton("cancel"));
    await settle(() => focusedRow() === "2");
    expect(allClosed()).toBe(true);
    expect(state.deleteMutate).not.toHaveBeenCalled();
    expect(focusedRow()).toBe("2");
  });

  it("⋮ → 삭제하면 목록 머리로 — 이웃 줄로 가지 않는다", async () => {
    render();
    await click(rowBtn("교통"));
    await waitUntil(() => surface("[data-stub=edit]"));
    await click(stubAct("delete"));
    await waitUntil(() => surface("[role=alertdialog]"));
    await click(alertButton("delete"));
    await settle(
      () =>
        container.querySelector('[data-category-row="2"]') === null &&
        document.activeElement === listHead(),
    );
    expect(allClosed()).toBe(true);
    expect(state.deleteMutate).toHaveBeenCalledWith(2);
    expect(container.querySelector('[data-category-row="2"]')).toBeNull();
    expect(focusedRow()).toBeNull();
    expect(document.activeElement).toBe(listHead());
  });
});
