// 오프라인 · 응답 없음에서도 기다리는 시간표대로 가는가 — skeleton.md "시간표" · "요청 제한 10초", searchable-list.md 158행.
// 실제 apiClient(요청 예산 인터셉터)와 앱 QueryClient 설정으로 돌린다.
//
// 예전(QA 2026-12-04, Android 크롬 종목 추가 검색): 와이파이 · 데이터를 끈 채 검색어를 바꾸면 react-query 가 질의를 멈춰
// 두어(networkMode "online" 의 paused) 요청이 나가지 않았다 — isFetching 이 꺼져 이전 결과와 흐림이 12초가 넘도록 남고, 요청 예산의
// 시계도 돌지 않아 실패 + 다시 시도가 오지 않았다. 응답을 기다리던 요청이 망이 끊겨 떨어진 뒤의 다시 시도 · 홈 60초 다시 받기도
// 같이 멈췄다.
// 지금: 질의는 늘 돈다(networkMode "always"). 연결이 없다고 확실할 때(navigator.onLine === false)는 요청 예산이 약 3초 망을 기다리다
// 실패로 끝내고 5초 글은 두지 않는다 — 0 ~ 1초 틀 · 이전 결과, 1초 스켈레톤, 약 3초 실패 + 다시 시도(디자인시스템 판정 · 사용자
// 결정 2026-12-06). 느린 망 · 응답 없음은 1초 · 5초 · 10초 그대로다.
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  QueryClientProvider,
  keepPreviousData,
  onlineManager,
  useQuery,
  type QueryClient,
} from "@tanstack/react-query";
import { AxiosError } from "axios";
import type { AxiosResponse, InternalAxiosRequestConfig } from "axios";

import { LoadingRegion } from "@/shared/ds/skeleton";
import {
  useServerSearch,
  useServerSearchResults,
  type ServerSearch,
  type ServerSearchResults,
} from "@/shared/ds/searchable-list";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const { apiClient, loadFailed } = await import("@/shared/api");
const { onRefreshFailure } = await import("@/shared/api/refresh-failure");
const { resetBudget } = await import("@/shared/api/request-budget");
const { createAppQueryClient } = await import("./query-client");

// ── 브라우저 흉내 — 오프라인이면 보내는 즉시 망 오류, "hang" 이면 응답이 없다(axios timeout 이 끊는다) ──
let online = true;
let mode: "reply" | "hang" = "reply";
/** 응답을 기다리는 요청들 — 망이 끊기면 브라우저가 이것들을 망 오류로 떨어뜨린다 */
const inFlight = new Set<(error: AxiosError) => void>();
const requested: string[] = [];

const networkError = (config: InternalAxiosRequestConfig) =>
  new AxiosError(
    "Network Error",
    AxiosError.ERR_NETWORK,
    config,
    {}, // 요청 객체는 있고 응답이 없다
  );

// react-query 는 QueryClientProvider 가 붙어 있는 동안만 망 이벤트를 듣는다 — 앱에서는 늘 붙어 있으므로, 그리기 전에 끊어도
// 앱처럼 알게 직접 알린다
function goOffline() {
  online = false;
  window.dispatchEvent(new Event("offline"));
  onlineManager.setOnline(false);
  for (const drop of [...inFlight]) drop(networkError({} as never));
  inFlight.clear();
}
function goOnline() {
  online = true;
  window.dispatchEvent(new Event("online"));
  onlineManager.setOnline(true);
}

const originalAdapter = apiClient.defaults.adapter;
const onLine = Object.getOwnPropertyDescriptor(Navigator.prototype, "onLine");

let container: HTMLDivElement;
let root: Root;
let client: QueryClient;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-04T00:00:00Z"));
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  resetBudget();
  // QueryClientProvider 가 내려가면 react-query 는 망 이벤트를 더 듣지 않는다 — 앞 시험의 오프라인이 새지 않게 직접 되돌린다
  onlineManager.setOnline(true);
  online = true;
  mode = "reply";
  inFlight.clear();
  requested.length = 0;
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    get: () => online,
  });
  apiClient.defaults.adapter = (config) =>
    new Promise<AxiosResponse>((resolve, reject) => {
      const cfg = config as InternalAxiosRequestConfig;
      requested.push(String(cfg.params?.keyword ?? cfg.url));
      if (!online) return reject(networkError(cfg));
      if (mode === "hang") {
        // xhr 어댑터처럼 config.timeout 에 끊는다
        const timer = setTimeout(() => {
          inFlight.delete(drop);
          reject(
            new AxiosError(
              `timeout of ${cfg.timeout}ms exceeded`,
              AxiosError.ECONNABORTED,
              cfg,
              {},
            ),
          );
        }, cfg.timeout);
        const drop = () => {
          clearTimeout(timer);
          reject(networkError(cfg));
        };
        inFlight.add(drop);
        return;
      }
      resolve({
        data: [`${cfg.params?.keyword ?? "row"}-1`],
        status: 200,
        statusText: "OK",
        headers: {},
        config: cfg,
      });
    });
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
  if (onLine) Object.defineProperty(Navigator.prototype, "onLine", onLine);
  delete (navigator as { onLine?: boolean }).onLine;
  onlineManager.setOnline(true);
  vi.useRealTimers();
});

const at = async (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

// ── 서버 검색(종목 · 카드 상품과 같은 짜임 — retry: false · keepPreviousData) ──

type SearchView = {
  search: ServerSearch;
  result: ServerSearchResults<string>;
  refetch: () => Promise<unknown>;
  fetching: boolean;
};

function renderSearch() {
  const box: { view?: SearchView } = {};
  function Probe() {
    const search = useServerSearch();
    const q = useQuery({
      queryKey: ["offline-search", search.keyword],
      queryFn: () =>
        apiClient.get<string[], string[]>("/stock/search", {
          params: { keyword: search.keyword },
        }),
      enabled: search.keyword.length > 0,
      placeholderData: keepPreviousData,
      retry: false,
    });
    const result = useServerSearchResults(search, {
      data: q.data,
      fetching: q.isFetching,
      previous: q.isPlaceholderData,
      failed: loadFailed(q),
    });
    useEffect(() => {
      box.view = { search, result, refetch: q.refetch, fetching: q.isFetching };
    });
    return null;
  }
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    ),
  );
  /** 검색어를 쳐서 보낸 때(마지막 입력 뒤 300ms — 묶음이 onSearch 를 부른다) */
  const send = (text: string) =>
    act(() => {
      box.view!.search.listProps.onQueryChange(text);
      box.view!.search.listProps.onSearch(text);
    });
  return { box, send };
}

/** 화면이 그리는 것 — 흐림은 결과 · 스켈레톤에만(stock-search.tsx · StockAddButton · CardProductField 의 ScrollFog) */
const screenOf = (r: ServerSearchResults<string>) => ({
  status: r.status,
  phase: r.phase,
  fog: r.status === "results" || r.status === "loading",
  items: r.items,
});

describe("서버 검색 — 오프라인에서 검색어를 바꾸면(react-query paused 였던 자리)", () => {
  it("1초까지 이전 결과 → 1초 스켈레톤 → 약 3초 실패(흐림 끔) — 5초 글은 없다", async () => {
    const { box, send } = renderSearch();
    send("삼성");
    await at(0);
    expect(screenOf(box.view!.result)).toMatchObject({
      status: "results",
      items: ["삼성-1"],
    });

    goOffline();
    send("카카오");
    await at(500);
    // 0 ~ 1초 — 이전 결과를 남긴다
    expect(screenOf(box.view!.result)).toMatchObject({
      status: "results",
      fog: true,
      items: ["삼성-1"],
    });
    await at(1_000); // 1.5초
    expect(screenOf(box.view!.result)).toMatchObject({
      status: "loading",
      phase: "waiting",
    });
    await at(1_400); // 2.9초
    expect(box.view!.result.status).toBe("loading");
    await at(200); // 3.1초
    expect(screenOf(box.view!.result)).toMatchObject({
      status: "error",
      fog: false,
    });
    // 실패 화면은 그대로 — 5초가 지나도 오래 걸림 글로 바뀌지 않는다
    await at(2_500); // 5.6초
    expect(box.view!.result).toMatchObject({ status: "error", phase: "quiet" });
    // 망이 없는 동안 요청은 한 번도 나가지 않았다
    expect(requested).toEqual(["삼성"]);
  });

  it("망이 돌아온 뒤 다시 시도를 누르면 받는다", async () => {
    const { box, send } = renderSearch();
    goOffline();
    send("카카오");
    await at(3_100);
    expect(box.view!.result.status).toBe("error");

    goOnline();
    await at(0);
    // 실패 화면의 [다시 시도]
    await act(async () => {
      void box.view!.refetch();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screenOf(box.view!.result)).toMatchObject({
      status: "results",
      items: ["카카오-1"],
    });
  });

  it("오프라인에서 다시 시도를 누르면 처음부터 다시 세어 약 3초에 다시 실패", async () => {
    const { box, send } = renderSearch();
    goOffline();
    send("카카오");
    await at(3_100);
    expect(box.view!.result.status).toBe("error");
    await act(async () => {
      void box.view!.refetch();
      await vi.advanceTimersByTimeAsync(2_900);
    });
    expect(box.view!.fetching).toBe(true);
    await at(200); // 누른 뒤 3.1초 — 다시 실패
    expect(box.view!.fetching).toBe(false);
    expect(box.view!.result.status).toBe("error");
    expect(requested).toEqual([]);
  });

  it("약 3초 안에 망이 돌아오면 그대로 받는다 — 실패를 거치지 않는다", async () => {
    const { box, send } = renderSearch();
    goOffline();
    send("카카오");
    await at(2_500);
    expect(box.view!.result.status).toBe("loading");
    goOnline();
    await at(0);
    expect(screenOf(box.view!.result)).toMatchObject({
      status: "results",
      items: ["카카오-1"],
    });
  });

  // 느린 망 · 응답 없음은 그대로 1초 · 5초 · 10초(axios timeout = 남은 예산) — 고치기 전에도 지나던 길을 지킨다
  it("응답 없는 요청(온라인 · 느린 망) — 5초 오래 걸림 · 10초에 실패", async () => {
    const { box, send } = renderSearch();
    mode = "hang";
    send("카카오");
    await at(1_500);
    expect(box.view!.result).toMatchObject({
      status: "loading",
      phase: "waiting",
    });
    await at(4_000);
    expect(box.view!.result.phase).toBe("slow");
    await at(4_400); // 9.9초
    expect(box.view!.result.status).toBe("loading");
    await at(200); // 10.1초
    expect(screenOf(box.view!.result)).toMatchObject({
      status: "error",
      fog: false,
    });
  });
});

// ── 기다리는 영역(LoadingRegion — 홈 · 자산 · 지출 · 밴드 화면들과 같은 짜임, 기본 다시 시도) ──

function renderRegion() {
  const box: { refetch?: () => Promise<unknown> } = {};
  function Screen() {
    const q = useQuery({
      queryKey: ["offline-region"],
      queryFn: () => apiClient.get<string[], string[]>("/expense"),
    });
    useEffect(() => {
      box.refetch = q.refetch;
    });
    return (
      <LoadingRegion
        pending={q.isPending}
        failed={loadFailed(q)}
        fallback={<span>skeleton</span>}
        failure={<span>failure</span>}
      >
        <span>{q.data?.join(",")}</span>
      </LoadingRegion>
    );
  }
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <Screen />
      </QueryClientProvider>,
    ),
  );
  return box;
}

const regionState = () =>
  container
    .querySelector('[data-slot="loading-region"]')
    ?.getAttribute("data-state");

describe("기다리는 영역 — 오프라인 · 응답 없음", () => {
  it("오프라인에서 처음 불러오면 1초 스켈레톤 · 약 3초 실패 — 5초 글은 없다", async () => {
    goOffline();
    renderRegion();
    await at(500);
    expect(regionState()).toBe("quiet");
    await at(1_000);
    expect(regionState()).toBe("waiting");
    await at(1_400); // 2.9초
    expect(regionState()).toBe("waiting");
    await at(200); // 3.1초
    expect(regionState()).toBe("failed");
    expect(container.textContent).toContain("failure");
  });

  it("응답을 기다리던 요청이 망이 끊겨 떨어지면 — 다시 시도는 약 3초 안에서만, 3초에 실패", async () => {
    mode = "hang";
    renderRegion();
    await at(1_500);
    expect(regionState()).toBe("waiting");
    goOffline(); // 응답을 기다리던 요청이 망 오류로 떨어진다 → 1초 뒤(2.5초) 다시 시도는 망을 기다린다
    await at(1_400); // 2.9초
    expect(regionState()).toBe("waiting");
    await at(200); // 3.1초
    expect(regionState()).toBe("failed");
  });

  it("느린 망(온라인 · 응답 없음)은 1초 · 5초 · 10초 그대로", async () => {
    mode = "hang";
    renderRegion();
    await at(1_500);
    expect(regionState()).toBe("waiting");
    await at(4_000);
    expect(regionState()).toBe("slow");
    await at(4_400); // 9.9초
    expect(regionState()).toBe("slow");
    await at(200); // 10.1초
    expect(regionState()).toBe("failed");
  });

  it("실패 뒤 망이 돌아와 다시 시도하면 내용을 그린다", async () => {
    goOffline();
    const box = renderRegion();
    await at(3_100);
    expect(regionState()).toBe("failed");
    goOnline();
    // 실패 화면의 [다시 시도]
    await act(async () => {
      void box.refetch!();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(regionState()).toBe("ready");
    expect(container.textContent).toContain("row-1");
  });
});

// ── 저절로 다시 받기(홈 요약 60초 — useDashboardSummary 와 같은 짜임)의 실패 — 공용 스낵바 "새로 고치지 못했어요." ──
// skeleton.md "같은 내용을 다시 받을 때" — 보던 내용이 있을 때만, 연달아 실패하면 첫 실패만, 한 번 성공하면 다시 센다.
// 오프라인이면 그 실패도 약 3초에 온다. 예전에는 오프라인 동안 다시 받기가 paused 로 멈춰 스낵바가 끝내 뜨지 않았다.

function renderPoll() {
  function Home() {
    const q = useQuery({
      queryKey: ["offline-home-summary"],
      queryFn: () => apiClient.get<string[], string[]>("/dashboard/summary"),
      refetchInterval: 60_000,
      refetchIntervalInBackground: false,
    });
    return <span>{q.data?.join(",")}</span>;
  }
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <Home />
      </QueryClientProvider>,
    ),
  );
}

describe("홈 60초 다시 받기 — 오프라인에서 실패 스낵바", () => {
  it("첫 실패(약 3초)에 한 번, 연달아 실패하면 다시 안 뜨고, 한 번 성공한 뒤에는 다시 센다", async () => {
    const notices: number[] = [];
    const t0 = Date.now();
    const off = onRefreshFailure(() => notices.push(Date.now() - t0));
    try {
      renderPoll();
      await at(0);
      expect(container.textContent).toBe("row-1");

      goOffline();
      await at(60_000); // 60초 — 다시 받기가 나가려다 망을 기다린다
      expect(notices).toEqual([]);
      await at(3_100); // 63.1초 — 약 3초에 실패
      expect(notices).toEqual([63_000]);
      expect(container.textContent).toBe("row-1"); // 보던 내용은 그대로

      await at(60_000); // 다음 다시 받기도 실패 — 다시 띄우지 않는다
      expect(notices).toHaveLength(1);

      goOnline();
      await at(60_000); // 성공 — 다시 센다
      expect(notices).toHaveLength(1);

      goOffline();
      await at(63_100);
      expect(notices).toHaveLength(2);
    } finally {
      off();
    }
  });
});
