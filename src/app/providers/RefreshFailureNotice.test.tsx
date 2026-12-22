// 내용이 있는 채 다시 받다 실패 — 공용 스낵바 "새로 고치지 못했어요." 한 줄(I-wrap-b2b 2-1).
// 앱과 같은 QueryClient 설정(createAppQueryClient — QueryCache onError)으로 돌린다.
import {
  InfiniteQueryObserver,
  QueryClientProvider,
  QueryObserver,
} from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  LIST_END_META,
  POLL_META,
  refreshByUser,
} from "@/shared/api/refresh-failure";
import { REFERENCE_META } from "@/shared/api/reference";
import type { QueryClient } from "@tanstack/react-query";

const show = vi.fn();
const snackApi = { show, dismiss: vi.fn() };
vi.mock("@/shared/ds/snackbar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/ds/snackbar")>()),
  useSnackbar: () => snackApi,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

import { createAppQueryClient } from "./query-client";
import { ReferenceFailureNotice } from "./ReferenceFailureNotice";
import { RefreshFailureNotice } from "./RefreshFailureNotice";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let clockBase = Date.now();
let container: HTMLDivElement;
let root: Root;
let client: QueryClient;
const unsubs: Array<() => void> = [];

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  // 시험마다 시계를 한 시간씩 앞으로 — 앞 시험이 남긴 "참조 알림을 띄운 시각"(모듈 상태)이 다음 시험의 4초 창에 들지 않게
  clockBase += 3_600_000;
  vi.useFakeTimers({ now: clockBase });
  show.mockClear();
  client = createAppQueryClient();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <ReferenceFailureNotice />
        <RefreshFailureNotice />
      </QueryClientProvider>,
    ),
  );
});

afterEach(() => {
  unsubs.splice(0).forEach((u) => u());
  act(() => root.unmount());
  container.remove();
  client.clear();
  vi.useRealTimers();
});

const httpError = (status: number) =>
  Object.assign(new Error(`HTTP ${status}`), { response: { status } });

/**
 * 화면이 보고 있는(관찰자 있음) 질의를 만든다. hasData 면 한 번 받아 둔 뒤, 다시 받기를 error 로 실패시킨다.
 * leave 면 다시 받기가 나간 뒤 · 끝나기 전에 화면을 떠난다(관찰자 0).
 */
async function refetchFails(
  key: string,
  o: {
    hasData?: boolean;
    meta?: Record<string, unknown>;
    error?: unknown;
    leave?: boolean;
  } = {},
) {
  // 값 없이 실패시킬 때는 처음부터 실패한다 — 관찰자를 붙이는 순간 첫 받기가 나간다
  let fail = o.hasData === false;
  let rejectNow: ((e: unknown) => void) | undefined;
  const observer = new QueryObserver(client, {
    queryKey: [key],
    queryFn: () =>
      fail
        ? new Promise((_, reject) => {
            if (o.leave) rejectNow = reject;
            else reject(o.error ?? httpError(500));
          })
        : Promise.resolve({ rows: [1, 2] }),
    meta: o.meta,
    retry: false,
  });
  const unsub = observer.subscribe(() => undefined);
  unsubs.push(unsub);
  if (o.hasData !== false) {
    await observer.refetch();
  }
  fail = true;
  const p = observer.refetch().catch(() => undefined);
  if (o.leave) {
    unsub();
    rejectNow?.(o.error ?? httpError(500));
  }
  await p;
}

const flush = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(400);
  });

describe("RefreshFailureNotice — 내용이 있는 채 다시 받다 실패", () => {
  it("두 질의가 함께 실패해도 스낵바는 하나 — critical · 한 문장 · [다시 시도] 없음", async () => {
    await act(async () => {
      await Promise.all([refetchFails("ledger"), refetchFails("assets")]);
    });
    await flush();
    expect(show).toHaveBeenCalledTimes(1);
    expect(show.mock.calls[0]?.[0]).toEqual({
      message: "query.refreshFailed",
      tone: "critical",
    });
  });

  it("떠 있는 동안(4초)은 또 실패해도 다시 띄우지 않고, 지나면 다시 알린다", async () => {
    await act(async () => {
      await refetchFails("a");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
      await refetchFails("b");
      // 참조 알림을 기다리는 시간(400ms) 뒤에 뜬다
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(show).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2900);
      await refetchFails("c");
      // 참조 알림을 기다리는 시간(400ms) 뒤에 뜬다
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(show).toHaveBeenCalledTimes(2);
  });

  it("값이 없는 처음 불러오기 실패는 알리지 않는다 — 그 화면의 Result Section 이 맡는다", async () => {
    await act(async () => {
      await refetchFails("first", { hasData: false });
    });
    await flush();
    expect(show).not.toHaveBeenCalled();
  });

  it("폴링(POLL_META)은 알리지 않는다 — 그 자리가 말한다", async () => {
    await act(async () => {
      await refetchFails("quotes", { meta: POLL_META });
    });
    await flush();
    expect(show).not.toHaveBeenCalled();
  });

  it("지금 화면이 그리는 참조(REFERENCE_META)가 값이 있는 채 실패하면 알린다 — 지금 보는 화면 기준(판정 2026-12-07)", async () => {
    await act(async () => {
      await refetchFails("cats", { meta: REFERENCE_META });
    });
    await flush();
    expect(show).toHaveBeenCalledTimes(1);
    expect(show.mock.calls[0]?.[0]).toEqual({
      message: "query.refreshFailed",
      tone: "critical",
    });
  });

  it("값이 없는 참조 실패는 이 스낵바가 아니라 참조 알림 하나만(둘 다 뜨지 않는다)", async () => {
    await act(async () => {
      await refetchFails("accounts", {
        meta: REFERENCE_META,
        hasData: false,
      });
    });
    await flush();
    expect(show).toHaveBeenCalledTimes(1);
    expect(show.mock.calls[0]?.[0]).toMatchObject({
      message: "query.referenceFailed",
    });
  });

  it("401 은 알리지 않는다 — 로그인으로 간다", async () => {
    await act(async () => {
      await refetchFails("me", { error: httpError(401) });
    });
    await flush();
    expect(show).not.toHaveBeenCalled();
  });

  it("화면을 떠난 뒤 끝난 질의(관찰자 0)는 알리지 않는다", async () => {
    await act(async () => {
      await refetchFails("gone", { leave: true });
    });
    await flush();
    expect(show).not.toHaveBeenCalled();
  });

  it("떠난 화면의 참조도 알리지 않는다 — 값이 있었어도", async () => {
    await act(async () => {
      await refetchFails("gone-ref", { meta: REFERENCE_META, leave: true });
    });
    await flush();
    expect(show).not.toHaveBeenCalled();
  });

  it("지금 그리지 않는 질의(붙어 있어도 꺼 둔 관찰자뿐)는 알리지 않는다 — 숨은 탭의 참조", async () => {
    let fail = false;
    const observer = new QueryObserver(client, {
      queryKey: ["hidden-tab-ref"],
      queryFn: () =>
        fail ? Promise.reject(httpError(500)) : Promise.resolve({ rows: [1] }),
      meta: REFERENCE_META,
      retry: false,
    });
    unsubs.push(observer.subscribe(() => undefined));
    await act(async () => {
      await observer.refetch();
    });
    // 탭을 옮겨 그 참조를 끈다(SettingsPage useUserCalendars({ enabled: active }) 와 같은 꼴) — 관찰자는 붙어 있다
    observer.setOptions({
      queryKey: ["hidden-tab-ref"],
      queryFn: () => Promise.reject(httpError(500)),
      meta: REFERENCE_META,
      retry: false,
      enabled: false,
    });
    fail = true;
    expect(
      client
        .getQueryCache()
        .find({ queryKey: ["hidden-tab-ref"] })
        ?.getObserversCount(),
    ).toBe(1);
    await act(async () => {
      await client
        .refetchQueries({ queryKey: ["hidden-tab-ref"], type: "all" })
        .catch(() => undefined);
    });
    await flush();
    expect(show).not.toHaveBeenCalled();
  });

  it("403 · 404 는 알린다 — 다른 기기에서 지웠을 수 있어 보는 내용이 낡았다", async () => {
    await act(async () => {
      await refetchFails("forbidden", { error: httpError(403) });
    });
    await flush();
    expect(show).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4600);
      await refetchFails("missing", { error: httpError(404) });
      // 참조 알림을 기다리는 시간(400ms) 뒤에 뜬다
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(show).toHaveBeenCalledTimes(2);
  });
});

describe("같은 조회의 연달은 실패 — 첫 실패만, 한 번 성공하면 다시 센다", () => {
  /** 한 조회를 붙여 두고 성공 · 실패를 차례로 낸다 */
  function oneQuery(key: string) {
    let fail = false;
    const observer = new QueryObserver(client, {
      queryKey: [key],
      queryFn: () =>
        fail ? Promise.reject(httpError(500)) : Promise.resolve({ rows: [1] }),
      retry: false,
    });
    unsubs.push(observer.subscribe(() => undefined));
    return {
      ok: async () => {
        fail = false;
        await observer.refetch();
      },
      fail: async () => {
        fail = true;
        await observer.refetch().catch(() => undefined);
      },
    };
  }
  // 스낵바가 떠 있는 4초 창을 넘긴다 — 연속 실패 규칙만 보려고
  const past = () => vi.advanceTimersByTimeAsync(4600);

  it("같은 키가 연달아 실패하면 한 번만 — 홈 요약 60초 폴링이 끊긴 동안 1분마다 뜨지 않는다", async () => {
    const q = oneQuery("dashboard-summary");
    await act(async () => {
      await q.ok();
      await q.fail();
      await past();
      await q.fail();
      await past();
      await q.fail();
      // 참조 알림을 기다리는 시간(400ms) 뒤에 뜬다
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(show).toHaveBeenCalledTimes(1);
  });

  it("한 번 성공한 뒤 다시 실패하면 다시 알린다", async () => {
    const q = oneQuery("ledger-again");
    await act(async () => {
      await q.ok();
      await q.fail();
      await past();
      await q.ok();
      await q.fail();
      // 참조 알림을 기다리는 시간(400ms) 뒤에 뜬다
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(show).toHaveBeenCalledTimes(2);
  });

  it("다른 키는 따로 센다 — 앞 키가 연달아 실패 중이어도 새 키의 첫 실패는 알린다", async () => {
    const a = oneQuery("key-a");
    const b = oneQuery("key-b");
    await act(async () => {
      await a.ok();
      await b.ok();
      await a.fail();
      await past();
      await a.fail();
      await past();
      await b.fail();
      // 참조 알림을 기다리는 시간(400ms) 뒤에 뜬다
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(show).toHaveBeenCalledTimes(2);
  });
});

describe("직접 새로 고침 — 실패하면 매번(판정 2026-12-07)", () => {
  /** 화면이 그리는 조회 하나 — 값을 받아 둔 뒤 실패하게 둔다 */
  async function shown(key: string) {
    let fail = false;
    const observer = new QueryObserver(client, {
      queryKey: [key],
      queryFn: () =>
        fail ? Promise.reject(httpError(500)) : Promise.resolve({ rows: [1] }),
      retry: false,
    });
    unsubs.push(observer.subscribe(() => undefined));
    await observer.refetch();
    return {
      breakNow: () => {
        fail = true;
      },
      /** 저절로 받기(돌아오기 · 60초) */
      auto: () => observer.refetch().catch(() => undefined),
    };
  }
  // 스낵바가 떠 있는 4초 창을 넘긴다
  const past = () => vi.advanceTimersByTimeAsync(4600);

  it("연달아 실패해도 직접 새로 고칠 때마다 알린다 — 저절로 받기는 첫 실패만", async () => {
    await act(async () => {
      const q = await shown("assets-manual");
      q.breakNow();
      await refreshByUser(client, [["assets-manual"]]);
      await past();
      await refreshByUser(client, [["assets-manual"]]);
      await past();
      await refreshByUser(client, [["assets-manual"]]);
      await past();
    });
    expect(show).toHaveBeenCalledTimes(3);
    // 같은 실패가 이어지는 동안 저절로 받기는 알리지 않는다
    await act(async () => {
      const q = await shown("assets-auto");
      q.breakNow();
      await q.auto();
      await past();
      await q.auto();
      await past();
    });
    expect(show).toHaveBeenCalledTimes(4);
  });

  it("저절로 받기가 먼저 실패해 있던 조회도 직접 새로 고치다 실패하면 알린다", async () => {
    await act(async () => {
      const q = await shown("home-summary-manual");
      q.breakNow();
      await q.auto();
      await past();
      await refreshByUser(client, [["home-summary-manual"]]);
      await past();
    });
    expect(show).toHaveBeenCalledTimes(2);
  });

  it("직접 새로 고친 실패는 저절로 받기의 첫 실패 셈에 넣지 않는다 — 그 뒤 저절로 받기의 첫 실패는 알린다(groo-design #293)", async () => {
    await act(async () => {
      const q = await shown("count-not-added");
      q.breakNow();
      await refreshByUser(client, [["count-not-added"]]);
      await past();
      // 저절로 받기의 첫 실패 — 알린다
      await q.auto();
      await past();
      // 저절로 받기의 둘째 실패 — 알리지 않는다
      await q.auto();
      await past();
    });
    expect(show).toHaveBeenCalledTimes(2);
  });

  it("직접 새로 고친 실패는 저절로 받기의 셈을 빼지도 않는다 — 저절로 받기가 이어 실패하면 여전히 조용", async () => {
    await act(async () => {
      const q = await shown("count-not-removed");
      q.breakNow();
      await q.auto();
      await past();
      await refreshByUser(client, [["count-not-removed"]]);
      await past();
      await q.auto();
      await past();
    });
    // 저절로 첫 실패 1 + 직접 1, 저절로 둘째는 조용
    expect(show).toHaveBeenCalledTimes(2);
  });

  it("직접 새로 고침이 한 번 성공하면 셈을 처음부터 — 그 뒤 저절로 받기 실패는 다시 첫 실패", async () => {
    let fail = false;
    const observer = new QueryObserver(client, {
      queryKey: ["count-reset"],
      queryFn: () =>
        fail ? Promise.reject(httpError(500)) : Promise.resolve({ rows: [1] }),
      retry: false,
    });
    unsubs.push(observer.subscribe(() => undefined));
    await act(async () => {
      await observer.refetch();
      fail = true;
      await observer.refetch().catch(() => undefined);
      await past();
      fail = false;
      await refreshByUser(client, [["count-reset"]]);
      fail = true;
      await observer.refetch().catch(() => undefined);
      await past();
    });
    expect(show).toHaveBeenCalledTimes(2);
  });

  it("스낵바가 떠 있는 동안 또 새로 고쳐 실패하면 새로 띄우지 않는다", async () => {
    await act(async () => {
      const q = await shown("assets-burst");
      q.breakNow();
      await refreshByUser(client, [["assets-burst"]]);
      await vi.advanceTimersByTimeAsync(400);
      await vi.advanceTimersByTimeAsync(1000);
      await refreshByUser(client, [["assets-burst"]]);
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(show).toHaveBeenCalledTimes(1);
  });
});

describe("한 장애에 critical 띠 하나(검수 L9)", () => {
  it("같은 4초 창 안에 참조 알림이 떴으면 새로 고침 스낵바는 띄우지 않는다", async () => {
    await act(async () => {
      await Promise.all([
        refetchFails("cats-l9", { meta: REFERENCE_META, hasData: false }),
        refetchFails("ledger-l9"),
      ]);
      await vi.advanceTimersByTimeAsync(800);
    });
    expect(show).toHaveBeenCalledTimes(1);
    expect(show.mock.calls[0]?.[0]).toMatchObject({
      message: "query.referenceFailed",
    });
  });
});

describe("연속 실패로 세지 않는 실패(검수 2차 L1)", () => {
  it("화면을 떠난 동안(관찰자 0) 실패한 것은 세지 않는다 — 돌아와 다시 받다 실패하면 알린다", async () => {
    let fail = false;
    const opts = {
      queryKey: ["l1-left-screen"],
      queryFn: () =>
        fail ? Promise.reject(httpError(500)) : Promise.resolve({ rows: [1] }),
      retry: false,
    };
    const first = new QueryObserver(client, opts);
    const unsub = first.subscribe(() => undefined);
    await act(async () => {
      await first.refetch();
    });
    unsub();
    fail = true;
    // 화면을 떠난 동안 다시 받기가 실패한다(알리지 않는다)
    await act(async () => {
      await client
        .refetchQueries({ queryKey: ["l1-left-screen"], type: "all" })
        .catch(() => undefined);
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(show).not.toHaveBeenCalled();
    // 돌아와서 다시 받다 실패 — 이게 첫 번째다
    const again = new QueryObserver(client, opts);
    unsubs.push(again.subscribe(() => undefined));
    await act(async () => {
      await again.refetch().catch(() => undefined);
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(show).toHaveBeenCalledTimes(1);
  });
});

describe("무한 목록 — 다음 쪽 실패는 목록 끝이 말한다(snackbar.md ①, 디자인시스템 판정)", () => {
  /** 첫 쪽을 받아 둔 무한 목록 — 돌려받은 뒤의 받기는 실패한다. listEnd 면 목록 끝이 다음 쪽 실패를 말하는 목록이다 */
  async function infiniteList(key: string, listEnd = true) {
    const state = { fail: false };
    const observer = new InfiniteQueryObserver(client, {
      queryKey: [key],
      queryFn: ({ pageParam }: { pageParam: number }) =>
        state.fail
          ? Promise.reject(httpError(500))
          : Promise.resolve({ rows: [pageParam], next: pageParam + 1 }),
      initialPageParam: 0,
      getNextPageParam: (last: { next: number }) => last.next,
      meta: listEnd ? LIST_END_META : undefined,
      retry: false,
    });
    unsubs.push(observer.subscribe(() => undefined));
    await act(async () => {
      await observer.refetch();
    });
    state.fail = true;
    return observer;
  }

  it("다음 쪽(fetchNextPage)이 실패하면 스낵바를 띄우지 않는다", async () => {
    const observer = await infiniteList("benefits-next");
    await act(async () => {
      await observer.fetchNextPage().catch(() => undefined);
    });
    await flush();
    expect(observer.getCurrentResult().isFetchNextPageError).toBe(true);
    expect(show).not.toHaveBeenCalled();
  });

  it("목록 끝이 없는 무한 목록(LIST_END_META 없음)의 다음 쪽 실패는 그대로 알린다 — 말할 자리가 없다", async () => {
    const observer = await infiniteList("history-next", false);
    await act(async () => {
      await observer.fetchNextPage().catch(() => undefined);
    });
    await flush();
    expect(show).toHaveBeenCalledTimes(1);
  });

  it("같은 목록을 다시 받다(refetch) 실패하면 그대로 한 번 알린다", async () => {
    const observer = await infiniteList("benefits-refetch");
    await act(async () => {
      await observer.refetch().catch(() => undefined);
    });
    await flush();
    expect(observer.getCurrentResult().isRefetchError).toBe(true);
    expect(show).toHaveBeenCalledTimes(1);
    expect(show.mock.calls[0]?.[0]).toEqual({
      message: "query.refreshFailed",
      tone: "critical",
    });
  });

  it("다음 쪽 실패는 연속 실패로 세지 않는다 — 뒤이은 다시 받기 실패가 첫 번째다", async () => {
    const observer = await infiniteList("benefits-next-then-refetch");
    await act(async () => {
      await observer.fetchNextPage().catch(() => undefined);
    });
    await flush();
    expect(show).not.toHaveBeenCalled();
    await act(async () => {
      await observer.refetch().catch(() => undefined);
    });
    await flush();
    expect(show).toHaveBeenCalledTimes(1);
  });
});
