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

// 확인창을 여는 자리를 지켜본다 — 여는 일은 그대로 한다
const openFollow = vi.fn();
vi.mock("@/features/dutch-pay/model/dutch-follow", async (importOriginal) => {
  const real =
    await importOriginal<
      typeof import("@/features/dutch-pay/model/dutch-follow")
    >();
  return {
    ...real,
    askDutchFollowInTurn: (
      ask: Parameters<typeof real.askDutchFollowInTurn>[0],
    ) => {
      openFollow(ask);
      return real.askDutchFollowInTurn(ask);
    },
  };
});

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
let hangs = false;
let otherSlowMs = 0;
/** 목록 답이 이만큼 늦게 온다 — 저장 뒤 첫 요청만 */
let lateMs = 0;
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

const dutchPays = (config: InternalAxiosRequestConfig) =>
  ok(config, {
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

/** 거래 상세 — 더치페이 목록과 가계부의 다른 조회 하나를 그린다 */
function Detail() {
  useDutchPays({ silent: true });
  return <Ledger />;
}

/** 가계부 — 더치페이 목록은 그리지 않는다(폰에서 줄을 밀어 [수정]으로 연 폼의 뒤 화면) */
function Ledger() {
  useQuery({
    queryKey: expenseKeys.list(),
    queryFn: async () => {
      if (otherSlowMs) await new Promise((r) => setTimeout(r, otherSlowMs));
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
  hangs = false;
  otherSlowMs = 0;
  lateMs = 0;
  settled = false;
  listCalls = 0;
  openFollow.mockClear();
  apiClient.defaults.adapter = async (c) => {
    const config = c as InternalAxiosRequestConfig;
    if (config.method === "put")
      return ok(config, { rowId: 50, amount: 45000, expenseType: "EXPENSE" });
    listCalls++;
    if (lateMs) {
      const ms = lateMs;
      lateMs = 0;
      await new Promise((r) => setTimeout(r, ms));
      return dutchPays(config);
    }
    if (hangs) {
      // 응답 없음 — 요청 제한(request-budget 이 준 timeout)이 끊는다
      await new Promise((r) => setTimeout(r, config.timeout));
      throw new AxiosError("timeout", "ECONNABORTED", config, {});
    }
    if (listFails)
      throw new AxiosError(String(status), "ERR", config, null, {
        ...ok(config, null),
        status,
      });
    return dutchPays(config);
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
const render = (form: boolean, behind = <Detail />) =>
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <SnackbarProvider>
          <RefreshFailureNotice />
          {behind}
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

  // 저장 뒤 목록을 처음 요청한 때부터 다시 시도까지 합쳐 10초(skeleton.md "요청 제한 10초") — 저장 훅의 다시 받기가 이미
  // 실패했으면 같은 목록을 처음부터 또 받지 않는다
  // 안내가 10초 안에 보이게 저장부터 8초에 띄운다(그리는 시간 여유 2초)
  const DUE = 8_100;
  /** 저장부터 띠가 뜰 때까지(ms) */
  const bandAfterSave = async (band: string) => {
    act(() => save());
    for (let ms = 100; ms <= 25_000; ms += 100) {
      await pass(100);
      if (seen().includes(band)) return ms;
    }
    return Infinity;
  };
  /** 받아 둔 목록 없이 연다 — 처음 불러오기가 실패해 있다 */
  const openWithoutList = async () => {
    listFails = true;
    await open();
  };

  it("받아 둔 목록이 있을 때 응답이 없으면 8초에 안내한다 — 그리는 시간까지 10초 안이다", async () => {
    await open();
    hangs = true;
    expect(await bandAfterSave(BAND)).toBeLessThanOrEqual(DUE);
  });

  it("받아 둔 목록이 없을 때 응답이 없어도 8초에 안내한다", async () => {
    await openWithoutList();
    hangs = true;
    expect(await bandAfterSave("follow.loadFailed")).toBeLessThanOrEqual(DUE);
    expect(listCalls).toBe(2);
  });

  it("다른 조회가 늦게 끝나도 앞서 실패한 목록을 또 받지 않고 8초에 안내한다", async () => {
    await openWithoutList();
    status = 500;
    otherSlowMs = 9_900;
    expect(await bandAfterSave("follow.loadFailed")).toBeLessThanOrEqual(DUE);
    // 처음 불러오기 1 + 저장 뒤 첫 시도 1 · 다시 시도 2
    expect(listCalls).toBe(4);
  });

  it.each([
    ["있을", BAND],
    ["없을", "follow.loadFailed"],
  ])(
    "받아 둔 목록이 %s 때 연결이 없으면(onLine false) 약 3초에 안내한다",
    async (_, band) => {
      if (band === BAND) await open();
      else await openWithoutList();
      const adapter = apiClient.defaults.adapter as (
        c: InternalAxiosRequestConfig,
      ) => Promise<AxiosResponse>;
      const onLine = vi.spyOn(navigator, "onLine", "get");
      apiClient.defaults.adapter = async (c) => {
        const res = await adapter(c as InternalAxiosRequestConfig);
        // 저장은 끝나고 그 뒤 연결이 사라진다
        if (c.method === "put") onLine.mockReturnValue(false);
        return res;
      };
      const ms = await bandAfterSave(band);
      onLine.mockRestore();
      expect(ms).toBeLessThanOrEqual(3_100);
    },
  );

  it.each([
    ["거래 상세", <Detail key="d" />, BAND],
    ["가계부", <Ledger key="l" />, "follow.loadFailed"],
  ])(
    "답이 9.5초에 오면 먼저 띄운 안내를 걷고 한 번 묻는다 — 목록 요청은 한 번(%s 위)",
    async (_, behind, band) => {
      render(true, behind);
      await pass(100);
      const calls = listCalls;
      lateMs = 9_500;
      expect(await bandAfterSave(band)).toBeLessThanOrEqual(DUE);
      expect(openFollow).not.toHaveBeenCalled();
      await pass(1_300);
      expect(openFollow).not.toHaveBeenCalled();
      expect(seen()).toContain(band);
      await pass(600);
      expect(openFollow).toHaveBeenCalledTimes(1);
      expect(seen()).not.toContain(band);
      expect(listCalls).toBe(calls + 1);
      expect((await watch(6000)).join()).not.toContain(COMMON);
    },
  );

  it("답을 기다리는 채 뜬 안내의 [다시 시도]는 새로 받아 묻고, 첫 답이 늦게 와도 또 묻지 않는다", async () => {
    await open();
    lateMs = 9_500;
    await bandAfterSave(BAND);
    clickRetry();
    await pass(500);
    expect(listCalls).toBe(3);
    expect(openFollow).toHaveBeenCalledTimes(1);
    const log = await watch(12_000);
    expect(log.join()).not.toContain(COMMON);
    expect(log[log.length - 1]).toBe("");
    expect(openFollow).toHaveBeenCalledTimes(1);
  });

  it("거래의 다른 조회도 응답이 없으면 기다리지 않고 8초에 안내한다", async () => {
    await open();
    hangs = true;
    otherSlowMs = 60_000;
    expect(await bandAfterSave(BAND)).toBeLessThanOrEqual(DUE);
  });

  it("저장 전에 시작한 요청의 실패는 쓰지 않고 저장 뒤에 새로 받는다", async () => {
    hangs = true;
    render(true);
    await pass(5_000);
    expect(listCalls).toBe(1);
    act(() => save());
    await pass(1_000);
    hangs = false;
    await pass(5_000);
    expect(listCalls).toBe(2);
    expect(seen()).not.toContain("follow.loadFailed");
  });

  it("[다시 시도]는 앞 실패를 쓰지 않고 새로 받는다 — 10초를 새로 센다", async () => {
    await open();
    hangs = true;
    await bandAfterSave(BAND);
    expect(listCalls).toBe(2);
    clickRetry();
    await pass(9_900);
    expect(listCalls).toBe(3);
    expect(seen()).not.toContain(BAND);
    await pass(300);
    expect(seen()).toContain(BAND);
  });

  // 뒤에 더치페이 목록을 그리는 화면이 없으면 저장 훅이 목록을 다시 받지 않는다 — 다른 조회를 다 기다린 뒤에야 처음 요청해,
  // 저장부터 세면 10초를 넘었다. 저장 직후 요청을 시작하고 그 결과를 이어받는다(디자인시스템 판정: 저장이 끝난 때부터 10초)
  describe("뒤에 더치페이 목록을 그리는 화면이 없을 때", () => {
    const openOverLedger = async () => {
      render(true, <Ledger />);
      await pass(100);
      expect(listCalls).toBe(0);
    };

    it("다른 조회가 9.9초 걸리고 목록이 응답이 없어도 저장부터 8초에 안내한다 — 목록 요청은 한 번", async () => {
      await openOverLedger();
      otherSlowMs = 9_900;
      hangs = true;
      expect(await bandAfterSave("follow.loadFailed")).toBeLessThanOrEqual(DUE);
      expect(listCalls).toBe(1);
    });

    it("서버 오류도 저장부터 8초 안 — 첫 시도 1 · 다시 시도 2 만 보낸다", async () => {
      await openOverLedger();
      otherSlowMs = 9_900;
      listFails = true;
      status = 500;
      expect(await bandAfterSave("follow.loadFailed")).toBeLessThanOrEqual(DUE);
      expect(listCalls).toBe(3);
    });

    it("앞당겨 받은 목록이 성공하면 또 받지 않는다", async () => {
      await openOverLedger();
      otherSlowMs = 9_900;
      act(() => save());
      await pass(1_000);
      expect(listCalls).toBe(1);
      await pass(10_000);
      expect(listCalls).toBe(1);
      expect(seen()).not.toContain("follow.loadFailed");
      expect(openFollow).toHaveBeenCalledTimes(1);
    });

    it("60초 안에 받아 둔 목록이 있어도 저장 뒤에 새로 받아 묻는다", async () => {
      await open();
      render(true, <Ledger />);
      otherSlowMs = 9_900;
      act(() => save());
      await pass(1_000);
      expect(listCalls).toBe(2);
      await pass(10_000);
      expect(listCalls).toBe(2);
      expect(openFollow).toHaveBeenCalledTimes(1);
    });

    it("연결이 없으면(onLine false) 저장부터 약 3초에 안내한다", async () => {
      await openOverLedger();
      // 오프라인이면 다른 조회도 약 3초에 끝난다
      otherSlowMs = 3_000;
      const onLine = vi.spyOn(navigator, "onLine", "get");
      const adapter = apiClient.defaults.adapter as (
        c: InternalAxiosRequestConfig,
      ) => Promise<AxiosResponse>;
      apiClient.defaults.adapter = async (c) => {
        const res = await adapter(c as InternalAxiosRequestConfig);
        if (c.method === "put") onLine.mockReturnValue(false);
        return res;
      };
      const ms = await bandAfterSave("follow.loadFailed");
      onLine.mockRestore();
      expect(ms).toBeLessThanOrEqual(3_100);
    });
  });
});
