// 거래 상세가 더치페이 목록을 지켜보는 채 거래를 저장하고 그 목록을 못 받았을 때 — 실제 저장 훅 · 실제 스낵바로.
// 같은 실패는 한 번만 말한다(디자인시스템 판정): 더치페이 띠를 띄우면 공용 "새로 고치지 못했어요." 는 뜨지 않고,
// 바꿀 것이 없어 띠를 띄우지 않으면 공용 알림이 규칙대로 뜬다. 다른 조회의 실패는 그대로 알린다
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  QueryClientProvider,
  useQuery,
  type QueryClient,
} from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
}));

const { apiClient } = await import("@/shared/api");
const { useUpdateExpense } = await import("@/features/expense");
const { useDutchPays, useAskDutchFollow } =
  await import("@/features/dutch-pay");
const { SnackbarProvider } = await import("@/shared/ds/snackbar");
const { expenseKeys } = await import("@/shared/config");
const { createAppQueryClient } = await import("./query-client");
const { RefreshFailureNotice } = await import("./RefreshFailureNotice");

let listFails = false;
let status = 404;
let otherFails = false;
let settled = false;
let listCalls = 0;
const originalAdapter = apiClient.defaults.adapter;
let container: HTMLDivElement;
let root: Root;
let client: QueryClient;
let save: () => void;

const ok = (config: InternalAxiosRequestConfig, data: unknown) =>
  ({
    data: { success: true, code: "OK", message: "OK", data },
    status: 200,
    statusText: "OK",
    headers: { "content-type": "application/json" },
    config,
  }) as AxiosResponse;

/** 거래 상세 — 더치페이 목록과 가계부의 다른 조회 하나를 그린다 */
function Detail() {
  useDutchPays({ silent: true });
  useQuery({
    queryKey: expenseKeys.list(),
    queryFn: async () => {
      if (otherFails)
        throw Object.assign(new Error("404"), { response: { status: 404 } });
      return [];
    },
  });
  return null;
}

/** 수정 시트 — 저장하는 쪽(use-tx-form 과 같은 이음) */
const before = { rowId: 50, amount: 30000 };
function Form() {
  const { ask, written } = useAskDutchFollow();
  const update = useUpdateExpense({
    onWritten: (saved) => written(before, saved),
  });
  useEffect(() => {
    save = () =>
      update.mutate(
        { id: 50, data: {} as never },
        {
          onSuccess: (updated) => void ask(before, updated),
        },
      );
  });
  return null;
}

let clock = Date.now();
beforeEach(async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  clock += 3_600_000;
  vi.useFakeTimers({ now: clock });
  listFails = false;
  status = 404;
  otherFails = false;
  settled = false;
  listCalls = 0;
  apiClient.defaults.adapter = async (c) => {
    const config = c as InternalAxiosRequestConfig;
    if (config.method === "put")
      return ok(config, { rowId: 50, amount: 45000, expenseType: "EXPENSE" });
    listCalls++;
    if (listFails)
      throw new AxiosError(String(status), "ERR", config, null, {
        ...ok(config, null),
        status,
      });
    return ok(config, {
      dutchPays: [
        {
          rowId: 1,
          sourceExpenseRowId: 50,
          title: "저녁",
          totalAmount: 30000,
          isSettled: settled,
          participants: [],
        },
      ],
    });
  };
  client = createAppQueryClient();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  client.clear();
  apiClient.defaults.adapter = originalAdapter;
  vi.useRealTimers();
});
const pass = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const render = (form: boolean) =>
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <SnackbarProvider>
          <RefreshFailureNotice />
          <Detail />
          {form && <Form />}
        </SnackbarProvider>
      </QueryClientProvider>,
    ),
  );
const open = async () => {
  render(true);
  await pass(100);
  expect(listCalls).toBe(1);
};
const seen = () => document.body.textContent ?? "";
const COMMON = "query.refreshFailed";

const BAND = "follow.failed";
/** ms 동안 100ms 마다 본 띠 글 — 잇달아 같은 것은 하나로 */
const watch = async (ms: number) => {
  const log: string[] = [];
  for (let i = 0; i < ms / 100; i++) {
    await pass(100);
    const now = seen();
    if (now !== log[log.length - 1]) log.push(now);
  }
  return log;
};
const clickRetry = () =>
  act(() =>
    [...document.querySelectorAll("button")]
      .find((b) => b.textContent === "retry")!
      .click(),
  );

describe("거래 저장 뒤 더치페이 목록 실패", () => {
  it("[다시 시도]가 성공한 뒤 공용 알림이 뒤따르지 않는다", async () => {
    await open();
    listFails = true;
    act(() => save());
    await watch(1000);
    expect(seen()).toContain(BAND);
    listFails = false;
    clickRetry();
    expect((await watch(6000)).join()).not.toContain(COMMON);
  });

  it("[다시 시도]가 또 실패해도 같은 띠만 다시 뜬다 — 띠가 저절로 닫힌 뒤에도 공용 알림은 없다", async () => {
    await open();
    listFails = true;
    act(() => save());
    await watch(1000);
    clickRetry();
    const log = await watch(9000);
    expect(log.join()).toContain(BAND);
    expect(log.join()).not.toContain(COMMON);
    expect(log[log.length - 1]).toBe("");
  });

  it("서버 오류(500 — 재시도 있음)도 더치페이 띠 하나만 — 공용 알림이 먼저 뜨지 않는다", async () => {
    await open();
    listFails = true;
    status = 500;
    act(() => save());
    const log = await watch(16000);
    expect(log.join()).toContain(BAND);
    expect(log.join()).not.toContain(COMMON);
  });

  it("바꿀 것이 없으면 더치페이 띠 없이 공용 알림이 규칙대로 뜬다", async () => {
    settled = true;
    await open();
    listFails = true;
    act(() => save());
    const log = await watch(1000);
    expect(log.join()).toContain(COMMON);
    expect(log.join()).not.toContain(BAND);
  });

  it("같은 때 다른 조회가 실패하면 그 공용 알림은 더치페이 띠 뒤에 그대로 뜬다", async () => {
    await open();
    listFails = true;
    otherFails = true;
    act(() => save());
    await watch(1000);
    expect(seen()).toContain(BAND);
    expect((await watch(7000)).join()).toContain(COMMON);
  });

  it("다시 받는 사이 폼이 사라져 띠를 못 띄우면 공용 알림이 대신 말한다", async () => {
    await open();
    listFails = true;
    status = 500;
    act(() => save());
    await pass(500);
    render(false);
    const log = await watch(8000);
    expect(log.join()).toContain(COMMON);
    expect(log.join()).not.toContain(BAND);
  });
});
