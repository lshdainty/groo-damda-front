// 나누기 풀기가 실패한 띠가 떠 있는 사이 그 거래를 지웠으면 [다시 시도] 는 요청하지 않는다 — 전에는 없는 거래의 나누기를 풀려다
// 404 를 받고 "풀지 못했어요" 를 거짓으로 또 띄웠다. 실제 요청 · 확인창 · 스낵바로 본다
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

const originalAdapter = apiClient.defaults.adapter;
let root: Root;
let container: HTMLDivElement;
let removals: number;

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
  apiClient.defaults.adapter = async (config) => {
    if (config.method === "delete") {
      removals++;
      throw new AxiosError("", "ERR", config, null, respond(config, null, 404));
    }
    if (config.url?.endsWith("/splits"))
      return respond(config, {
        splits: [1, 2].map((rowId) => ({
          rowId,
          categoryRowId: 3,
          label: "",
          amount: 5000,
          sortOrder: rowId,
        })),
      });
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
  const parts = useSplitStep({ enabled: true, expense, onExit: () => {} });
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

it.each([
  { deleted: false, requests: 2, again: true },
  { deleted: true, requests: 1, again: false },
])(
  "거래를 지웠나 $deleted — 풀기 요청 $requests 번",
  async ({ deleted, requests, again }) => {
    const rowId = deleted ? 7703 : 7704;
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
    await press(() =>
      document.querySelector("[data-slot=alert-dialog-action]"),
    );
    await vi.waitFor(() => expect(action()).not.toBeNull());
    expect(removals).toBe(1);

    if (deleted) noteExpensesDeleted([rowId]);
    await press(action);
    await act(() => new Promise((r) => setTimeout(r, 300)));
    expect(removals).toBe(requests);
    expect(action() !== null).toBe(again);
  },
);
