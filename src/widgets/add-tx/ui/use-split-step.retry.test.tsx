// 나누기 풀기가 실패한 띠가 떠 있는 사이 그 거래를 지웠으면 [다시 시도] 는 요청하지 않는다 — 전에는 없는 거래의 나누기를 풀려다
// 404 를 받고 "풀지 못했어요" 를 거짓으로 또 띄웠다. 그 사이 새로 저장한 나누기도 묻지 않고 풀지 않는다.
// 실제 요청 · 확인창 · 스낵바로 본다
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";
import { noteExpensesDeleted, type Expense } from "@/entities/expense";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
}));

const { apiClient } = await import("@/shared/api");
const { SnackbarProvider } = await import("@/shared/ds/snackbar");
const { useSplitStep } = await import("./use-split-step");
const { expenseSplitApi } = await import("@/features/expense-split");

const originalAdapter = apiClient.defaults.adapter;
let root: Root;
let container: HTMLDivElement;
let removals: number;
/** 가짜 서버의 나누기 */
let splits: object[];
let refuseRemove: boolean;
let refuseList: boolean;
let hold: Promise<void> | null;
let saved: number;

const split = (rowId: number, amount = 5000) => ({
  rowId,
  categoryRowId: 3,
  label: "",
  amount,
  sortOrder: rowId,
});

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

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  removals = 0;
  saved = 0;
  splits = [split(1), split(2)];
  refuseRemove = true;
  refuseList = false;
  hold = null;
  apiClient.defaults.adapter = async (config) => {
    if (config.method === "delete") {
      removals++;
      if (refuseRemove)
        throw new AxiosError(
          "",
          "ERR",
          config,
          null,
          respond(config, null, 404),
        );
      splits = [];
      return respond(config, null);
    }
    if (config.method === "put") {
      await hold;
      splits = JSON.parse(config.data as string).splits;
      return respond(config, { splits });
    }
    if (config.url?.endsWith("/splits")) {
      if (refuseList)
        throw new AxiosError(
          "",
          "ERR",
          config,
          null,
          respond(config, null, 500),
        );
      return respond(config, { splits });
    }
    return respond(config, { categories: [] });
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

function Step({ expense }: { expense: Expense }) {
  const parts = useSplitStep({
    enabled: true,
    expense,
    onExit: () => {},
    onSaved: () => saved++,
  });
  return (
    <>
      {parts.body}
      {parts.overlays}
    </>
  );
}

const settle = () => act(() => new Promise((r) => setTimeout(r, 50)));
const press = async (find: () => Element | null | undefined) => {
  await vi.waitFor(() => expect(find()).toBeTruthy());
  await act(async () => (find() as HTMLElement).click());
  await settle();
};
const action = () =>
  document.querySelector("[data-state=open] [data-slot=snackbar-action]");

/** 풀기를 눌러 실패 띠까지 */
async function failRemove(rowId: number) {
  const expense = {
    rowId,
    categoryRowId: 3,
    expenseType: "EXPENSE",
    amount: 10000,
  } as Expense;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <SnackbarProvider>
          <Step expense={expense} />
        </SnackbarProvider>
      </QueryClientProvider>,
    ),
  );
  await settle();
  await press(() =>
    [...document.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("splitStep.removeAll"),
    ),
  );
  await press(() => document.querySelector("[data-slot=alert-dialog-action]"));
  await vi.waitFor(() => expect(action()).not.toBeNull());
  expect(removals).toBe(1);
}
const retry = async () => {
  await press(action);
  await act(() => new Promise((r) => setTimeout(r, 300)));
};

it.each([
  { deleted: false, requests: 2, again: true },
  { deleted: true, requests: 1, again: false },
])(
  "거래를 지웠나 $deleted — 풀기 요청 $requests 번",
  async ({ deleted, requests, again }) => {
    const rowId = deleted ? 7703 : 7704;
    await failRemove(rowId);
    if (deleted) noteExpensesDeleted([rowId]);
    await retry();
    expect(removals).toBe(requests);
    expect(action() !== null).toBe(again);
  },
);

it("그대로인 나누기는 다시 푼다", async () => {
  await failRemove(7710);
  refuseRemove = false;
  await retry();
  expect(splits).toEqual([]);
  expect(saved).toBe(1);
  expect(action()).toBeNull();
});

it.each([
  ["새로 나눈", [split(8, 4000), split(9, 6000)]],
  ["금액만 바꾼", [split(1, 4000), split(2, 6000)]],
])("그 사이 %s 나누기는 풀지 않는다", async (_, next) => {
  await failRemove(7711);
  refuseRemove = false;
  await expenseSplitApi.replaceSplits(7711, next);
  await retry();
  expect(splits).toEqual(next);
  expect(removals).toBe(1);
  // 풀지 않았으니 풀었다고 하지 않고(상세로 돌려보내지 않는다) 실패로도 알리지 않는다
  expect(saved).toBe(0);
  expect(action()).toBeNull();
});

it("새 나누기를 저장하는 중이면 끝난 뒤에 본다", async () => {
  await failRemove(7712);
  refuseRemove = false;
  let done!: () => void;
  hold = new Promise((r) => (done = r));
  const next = [split(8, 4000), split(9, 6000)];
  const saving = expenseSplitApi.replaceSplits(7712, next);
  await retry();
  expect(removals).toBe(1);
  done();
  await saving;
  await settle();
  expect(splits).toEqual(next);
  expect(removals).toBe(1);
});

it("이미 풀렸으면 다시 보내지 않고 끝낸다", async () => {
  await failRemove(7713);
  splits = [];
  await retry();
  expect(removals).toBe(1);
  expect(saved).toBe(1);
  expect(action()).toBeNull();
});

it("지금 나누기를 받지 못하면 풀지 않고 실패로 알린다", async () => {
  await failRemove(7714);
  refuseRemove = false;
  refuseList = true;
  await retry();
  expect(removals).toBe(1);
  expect(action()).not.toBeNull();
});
