// 지난달 예산 가져오기가 일부 실패한 띠가 떠 있는 사이 사용자가 넣거나 바꾼 예산은 [다시 시도] 가 덮지 않는다 — 전에는 서버가
// 같은 카테고리 · 달이면 값을 바꾸므로 직접 넣은 금액이 묻지 않고 지난달 값이 됐다. 실제 요청 · 스낵바로 본다
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";
import type { ExpenseBudget } from "@/entities/expense";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
}));

const { apiClient } = await import("@/shared/api");
const { expenseBudgetApi } = await import("@/features/expense");
const { SnackbarProvider } = await import("@/shared/ds/snackbar");
const { BudgetManager } = await import("./BudgetManager");

const now = new Date();
const year = now.getFullYear();
const month = now.getMonth() + 1;
const FOOD = 1;
const CAFE = 2;

const originalAdapter = apiClient.defaults.adapter;
let root: Root;
let container: HTMLDivElement;
/** 가짜 서버의 이번 달 예산 */
let rows: ExpenseBudget[];
let nextId: number;
/** 이 카테고리의 쓰기는 거절한다 */
let refuse: Set<number | null>;
/** 저장은 되고 응답만 끊긴다 */
let cutReply: boolean;
/** 이번 달 예산을 받지 못한다 */
let refuseList: boolean;
/** 이 번호의 삭제는 거절한다 */
let refuseDelete: Set<number>;
let writes: string[];
let hold: Promise<void> | null;

const budget = (rowId: number, categoryRowId: number | null, amount: number) =>
  ({
    rowId,
    categoryRowId,
    categoryName: `c${categoryRowId}`,
    budgetAmount: amount,
    budgetYear: year,
    budgetMonth: month,
  }) as ExpenseBudget;
const amounts = () =>
  Object.fromEntries(rows.map((r) => [`${r.categoryRowId}`, r.budgetAmount]));

const respond = (
  config: InternalAxiosRequestConfig,
  data: unknown,
  status = 200,
) =>
  ({
    data: { success: status === 200, code: "X", message: "", data },
    status,
    statusText: "",
    headers: { "content-type": "application/json" },
    config,
  }) as AxiosResponse;
const fail = (config: InternalAxiosRequestConfig, status?: number) =>
  new AxiosError(
    "",
    "ERR_NETWORK",
    config,
    {},
    status ? respond(config, null, status) : undefined,
  );

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  rows = [];
  nextId = 100;
  refuse = new Set();
  cutReply = false;
  refuseList = false;
  refuseDelete = new Set();
  writes = [];
  hold = null;
  apiClient.defaults.adapter = async (config) => {
    const url = config.url ?? "";
    if (url === "/v1/expense/budgets") {
      if (config.params.month !== month)
        return respond(config, {
          budgets: [budget(11, FOOD, 500), budget(12, CAFE, 300)],
        });
      if (refuseList) throw fail(config, 500);
      return respond(config, { budgets: rows.map((r) => ({ ...r })) });
    }
    if (config.method === "post" || config.method === "put") {
      const body = JSON.parse(config.data as string);
      const id = Number(url.split("/").pop());
      const row =
        config.method === "put"
          ? rows.find((r) => r.rowId === id)
          : rows.find((r) => r.categoryRowId === body.categoryRowId);
      const category = row ? row.categoryRowId : body.categoryRowId;
      writes.push(`${config.method} ${category} ${body.budgetAmount}`);
      await hold;
      if (config.method === "put" && !row) throw fail(config, 404);
      if (refuse.has(category) && !cutReply) throw fail(config, 500);
      const saved = row ?? budget(nextId++, category, 0);
      saved.budgetAmount = body.budgetAmount;
      if (!row) rows.push(saved);
      if (refuse.has(category)) throw fail(config);
      return respond(config, { ...saved });
    }
    if (config.method === "delete") {
      const id = Number(url.split("/").pop());
      if (refuseDelete.has(id)) throw fail(config, 500);
      rows = rows.filter((r) => r.rowId !== id);
      return respond(config, null);
    }
    if (url === "/v1/expense/categories")
      return respond(config, { categories: [] });
    return respond(config, {});
  };
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  apiClient.defaults.adapter = originalAdapter;
});

const settle = (ms = 50) => act(() => new Promise((r) => setTimeout(r, ms)));
const press = async (find: () => Element | null | undefined) => {
  await vi.waitFor(() => expect(find()).toBeTruthy());
  await act(async () => (find() as HTMLElement).click());
  await settle();
};
const strip = () =>
  document.querySelector("[data-slot=snackbar][data-state=open]");
const shown = (key: string) =>
  [...document.querySelectorAll("[data-state=open]")].some((e) =>
    e.textContent?.includes(key),
  );
const action = () =>
  document.querySelector("[data-state=open] [data-slot=snackbar-action]");

/** 가져오기를 누르고 실패 띠까지 */
async function copy() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <SnackbarProvider>
            <BudgetManager mobile />
          </SnackbarProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  );
  await settle();
  const overwrite = rows.length > 0;
  await press(() =>
    [...document.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("copyLastMonth"),
    ),
  );
  if (overwrite)
    await press(() =>
      document.querySelector("[data-slot=alert-dialog-action]"),
    );
  await vi.waitFor(() => expect(shown("copyPartial")).toBe(true));
  refuse.clear();
  cutReply = false;
}
const set = (categoryRowId: number, budgetAmount: number) =>
  expenseBudgetApi.createBudget({
    categoryRowId,
    budgetAmount,
    budgetYear: year,
    budgetMonth: month,
  });
/** 띠를 다시 누르고 요청이 끝날 때까지 */
const retry = async () => {
  writes = [];
  await press(action);
  await settle(300);
};

it("그 뒤 직접 넣은 예산은 덮지 않는다", async () => {
  refuse.add(CAFE);
  await copy();
  await set(CAFE, 777);
  await retry();
  expect(amounts()).toEqual({ [FOOD]: 500, [CAFE]: 777 });
  expect(writes).toEqual([]);
  expect(shown("copiedDone")).toBe(true);
});

it("되돌리기는 가져온 것만 지운다 — 직접 넣은 예산은 남는다", async () => {
  refuse.add(CAFE);
  await copy();
  await set(CAFE, 777);
  await retry();
  await press(action);
  expect(amounts()).toEqual({ [CAFE]: 777 });
});

it("겹쳐 바꾸다 실패한 뒤 직접 바꾼 예산은 덮지 않는다", async () => {
  rows = [budget(50, CAFE, 200)];
  refuse.add(CAFE);
  await copy();
  await expenseBudgetApi.updateBudget(50, { budgetAmount: 777 });
  await retry();
  expect(amounts()).toEqual({ [FOOD]: 500, [CAFE]: 777 });
});

it("겹쳐 바꾸다 실패한 뒤 지운 예산은 다시 만들지도, 실패로 알리지도 않는다", async () => {
  rows = [budget(50, CAFE, 200)];
  refuse.add(CAFE);
  await copy();
  await expenseBudgetApi.deleteBudget(50);
  await retry();
  expect(amounts()).toEqual({ [FOOD]: 500 });
  expect(shown("copyPartial")).toBe(false);
});

it("지웠다가 같은 금액으로 다시 넣은 예산도 새로 넣은 것이다", async () => {
  rows = [budget(50, CAFE, 200)];
  refuse.add(CAFE);
  await copy();
  await expenseBudgetApi.deleteBudget(50);
  await set(CAFE, 200);
  await retry();
  expect(amounts()).toEqual({ [FOOD]: 500, [CAFE]: 200 });
  expect(shown("copyPartial")).toBe(false);
});

it("바뀐 것이 없으면 실패한 것을 다시 가져온다", async () => {
  rows = [budget(50, CAFE, 200)];
  refuse.add(CAFE);
  refuse.add(FOOD);
  await copy();
  await retry();
  expect(amounts()).toEqual({ [FOOD]: 500, [CAFE]: 300 });
  expect(writes.sort()).toEqual([`post ${FOOD} 500`, `put ${CAFE} 300`]);
  expect(shown("copiedDone")).toBe(true);
});

it("일부만 바뀌었으면 나머지만 다시 가져온다", async () => {
  refuse.add(CAFE);
  refuse.add(FOOD);
  await copy();
  await set(CAFE, 777);
  await retry();
  expect(amounts()).toEqual({ [FOOD]: 500, [CAFE]: 777 });
  expect(writes).toEqual([`post ${FOOD} 500`]);
});

it("하나도 가져오지 못했으면 가져왔다고 알리지 않는다", async () => {
  refuse.add(CAFE);
  refuse.add(FOOD);
  await copy();
  await set(CAFE, 777);
  await set(FOOD, 888);
  await retry();
  expect(amounts()).toEqual({ [FOOD]: 888, [CAFE]: 777 });
  expect(strip()?.textContent ?? "").not.toContain("copiedDone");
  expect(shown("copiedDone")).toBe(false);
  expect(shown("copyPartial")).toBe(false);
});

it("직접 넣는 저장이 도는 중이면 끝난 뒤에 본다", async () => {
  refuse.add(CAFE);
  await copy();
  let done!: () => void;
  hold = new Promise((r) => (done = r));
  const saving = set(CAFE, 777);
  await retry();
  done();
  hold = null;
  await saving;
  await settle(300);
  expect(amounts()).toEqual({ [FOOD]: 500, [CAFE]: 777 });
});

it("응답만 끊기고 저장된 예산은 가져온 것으로 본다 — 다시 보내지 않는다", async () => {
  refuse.add(CAFE);
  cutReply = true;
  await copy();
  await retry();
  expect(writes).toEqual([]);
  expect(amounts()).toEqual({ [FOOD]: 500, [CAFE]: 300 });
  expect(shown("copiedDone")).toBe(true);
});

it("지금 예산을 받지 못하면 보내지 않고 실패로 알린다 — 다시 누르면 이어서 한다", async () => {
  refuse.add(CAFE);
  await copy();
  await set(CAFE, 777);
  refuseList = true;
  await retry();
  expect(writes).toEqual([]);
  expect(shown("copyPartial")).toBe(true);
  refuseList = false;
  await retry();
  expect(amounts()).toEqual({ [FOOD]: 500, [CAFE]: 777 });
  expect(shown("copyPartial")).toBe(false);
});

/** 다 가져온 뒤 되돌리기가 모두 실패한 띠까지 — 가져온 것은 번호 100 · 101 */
async function failUndo() {
  refuse.add(CAFE);
  await copy();
  await retry();
  refuseDelete = new Set([100, 101]);
  await press(action);
  await vi.waitFor(() => expect(shown("copyUndoFailed")).toBe(true));
  refuseDelete.clear();
}

it("되돌리기가 실패한 뒤 금액을 바꾼 예산은 [다시 시도] 가 지우지 않는다", async () => {
  await failUndo();
  await set(CAFE, 777);
  await retry();
  expect(amounts()).toEqual({ [CAFE]: 777 });
  expect(shown("copyUndoFailed")).toBe(false);
});

it("되돌리기 [다시 시도] 때 지금 예산을 받지 못하면 지우지 않고 실패로 알린다", async () => {
  await failUndo();
  refuseList = true;
  await retry();
  expect(amounts()).toEqual({ [FOOD]: 500, [CAFE]: 300 });
  expect(shown("copyUndoFailed")).toBe(true);
  refuseList = false;
  await retry();
  expect(amounts()).toEqual({});
});

it("[되돌리기] 를 누르기 전에 금액을 바꾼 예산은 지우지 않는다", async () => {
  refuse.add(CAFE);
  await copy();
  await retry();
  await set(CAFE, 777);
  await retry();
  expect(amounts()).toEqual({ [CAFE]: 777 });
  expect(shown("copyUndoFailed")).toBe(false);
});

it("[되돌리기] 때 지금 예산을 받지 못하면 하나도 지우지 않고 실패로 알린다", async () => {
  refuse.add(CAFE);
  await copy();
  await retry();
  refuseList = true;
  await retry();
  expect(amounts()).toEqual({ [FOOD]: 500, [CAFE]: 300 });
  expect(shown("copyUndoFailed")).toBe(true);
});
