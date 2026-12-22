// 비서 대화 목록 — 폰(768 미만)은 목록 끝(InfiniteListEnd)으로 다음 쪽을 받는다. 줄을 덧붙이는 [더 보기] 버튼은 두지 않는다
// (pagination.md:235 "폰에서는 목록 끝에 줄을 덧붙이는 더 보기 버튼을 두지 않음" · groo-design#343).
// 768 이상(시트 폭 480 · 옆 패널)은 판정 전이라 [더 보기] 그대로다.
// 실제 apiClient(요청 예산) · 앱 QueryClient 설정 · 실제 HistoryView 로 돌린다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClientProvider, onlineManager } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import type { AxiosResponse, InternalAxiosRequestConfig } from "axios";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

// 공용 스낵바가 몇 번 떴는가 — 다음 쪽 실패는 목록 끝이 말하고 스낵바는 띄우지 않는다(snackbar.md ①)
const show = vi.fn();
vi.mock("@/shared/ds/snackbar", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/shared/ds/snackbar")>();
  const api = { show, dismiss: () => {} };
  return { ...actual, useSnackbar: () => api };
});

const { apiClient } = await import("@/shared/api");
const { resetBudget } = await import("@/shared/api/request-budget");
const { createAppQueryClient } = await import("./query-client");
const { RefreshFailureNotice } = await import("./RefreshFailureNotice");
const { HistoryView } = await import("@/widgets/assistant-chat/ui/HistoryView");
const { i18n } = await import("@/shared/i18n/config");

const conv = (n: number) => ({
  id: `c${n}`,
  title: `대화 ${n}`,
  turnCount: 1,
  lastTurnAt: "2026-12-05T03:00:00",
  closed: false,
});
/** 첫 쪽 20줄 · 다음 쪽 1줄(totalPages 를 1 로 두면 한 쪽으로 끝난다) */
let totalPages = 2;
const pageOf = (page: number) => ({
  content:
    page === 0
      ? Array.from({ length: 20 }, (_, i) => conv(i + 1))
      : [{ ...conv(21), title: "다음 쪽 대화" }],
  meta: { page, totalPages },
});

let online = true;
/** 망은 있는데 서버가 실패한다(5xx) — 다음 쪽만 */
let serverDown = false;
/** 걸어 두면 어댑터가 답을 미룬다 — 받는 중의 그림을 본다. release() 로 푼다 */
let gate: Promise<void> | null = null;
let release = () => {};
const hold = () => {
  gate = new Promise<void>((r) => {
    release = () => {
      gate = null;
      r();
    };
  });
};
/** 어댑터까지 온 쪽 번호 */
let sentPages: number[] = [];
const originalAdapter = apiClient.defaults.adapter;
const onLine = Object.getOwnPropertyDescriptor(Navigator.prototype, "onLine");
let container: HTMLDivElement;
let root: Root;
let client: QueryClient;

// 목록 끝이 스크롤 상자 아래 300 안에 있는가 — 진짜 IntersectionObserver 처럼 관찰을 시작하면 지금 상태를 한 번 알린다
let endVisible = false;
const observers: { callback: IntersectionObserverCallback }[] = [];
class FakeIntersectionObserver {
  constructor(readonly callback: IntersectionObserverCallback) {
    observers.push(this);
  }
  observe() {
    queueMicrotask(() =>
      this.callback(
        [{ isIntersecting: endVisible } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      ),
    );
  }
  unobserve() {}
  disconnect() {}
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-06T12:00:00"));
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  await i18n.changeLanguage("ko");
  resetBudget();
  sentPages = [];
  totalPages = 2;
  online = true;
  serverDown = false;
  gate = null;
  show.mockClear();
  endVisible = false;
  observers.length = 0;
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    get: () => online,
  });
  onlineManager.setOnline(true);
  apiClient.defaults.adapter = async (config) => {
    const cfg = config as InternalAxiosRequestConfig;
    const url = new URL(cfg.url ?? "", "http://x");
    if (url.pathname !== "/v1/assistant/conversations")
      throw new Error(`시험이 모르는 요청: ${cfg.url}`);
    const page = Number(url.searchParams.get("page") ?? 0);
    sentPages.push(page);
    if (gate) await gate;
    if (!online)
      return Promise.reject(
        new AxiosError("Network Error", AxiosError.ERR_NETWORK, cfg, {}),
      );
    if (serverDown && page > 0)
      return Promise.reject(
        new AxiosError("Server Error", AxiosError.ERR_BAD_RESPONSE, cfg, {}, {
          data: {},
          status: 503,
          statusText: "Service Unavailable",
          headers: {},
          config: cfg,
        } as AxiosResponse),
      );
    return Promise.resolve({
      data: { success: true, data: pageOf(page) },
      status: 200,
      statusText: "OK",
      headers: {},
      config: cfg,
    } as AxiosResponse);
  };
  if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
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
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const at = async (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

function render(mobile: boolean) {
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <RefreshFailureNotice />
        <HistoryView
          mobile={mobile}
          onOpen={() => {}}
          onNewChat={() => {}}
          onDeleted={() => {}}
        />
      </QueryClientProvider>,
    ),
  );
}

const end = () =>
  container.querySelector<HTMLElement>("[data-slot=infinite-list-end]");
const shown = (name: string) => container.textContent?.includes(name) ?? false;
const message = () =>
  container.querySelector("[data-slot=infinite-list-end-message]")?.textContent;
const retry = () =>
  container.querySelector<HTMLButtonElement>(
    "[data-slot=infinite-list-end-retry]",
  );
const progress = () =>
  container.querySelector("[data-slot=infinite-list-end-progress]");
const moreButton = () =>
  Array.from(container.querySelectorAll("button")).find(
    (b) => b.textContent === "더 보기",
  );

/** 목록 끝까지 내린다 — 목록 끝의 관찰자가 보인다고 알려 다음 쪽을 부른다 */
const scrollToEnd = async () => {
  endVisible = true;
  const io = observers[observers.length - 1];
  expect(io, "목록 끝이 스크롤을 지켜본다").toBeDefined();
  await act(async () => {
    io!.callback(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      io as unknown as IntersectionObserver,
    );
  });
};

/** 첫 쪽을 받은 뒤 목록 끝까지 내려 다음 쪽을 부르고 실패에 닿을 때까지 기다린다 */
async function nextPageFails(how: "offline" | "server") {
  render(true);
  await at(500);
  expect(shown("대화 20")).toBe(true);
  if (how === "offline") {
    online = false;
    act(() => window.dispatchEvent(new Event("offline")));
  } else serverDown = true;
  await scrollToEnd();
  // 연결 없음은 약 3초, 5xx 는 1초 · 2초 뒤 두 번 더 받고 실패
  await at(6000);
  expect(end()?.dataset.status).toBe("error");
}

describe("폰 비서 대화 목록 — 목록 끝(pagination.md:235)", () => {
  it("[더 보기] 버튼은 없고, 목록 끝이 300 안으로 오면 다음 쪽을 받아 줄을 붙인다", async () => {
    render(true);
    await at(500);
    expect(shown("대화 20")).toBe(true);
    expect(moreButton(), "더 보기 버튼을 두지 않는다").toBeUndefined();
    expect(end()?.dataset.status, "다음 쪽이 있다").toBe("loading");
    expect(sentPages).toEqual([0]);

    await scrollToEnd();
    await at(500);
    expect(sentPages).toEqual([0, 1]);
    expect(shown("다음 쪽 대화")).toBe(true);
    expect(end()?.dataset.status).toBe("end");
  });

  it("한 쪽으로 끝나는 짧은 목록에는 끝 글을 두지 않는다", async () => {
    totalPages = 1;
    render(true);
    await at(500);
    expect(shown("대화 20")).toBe(true);
    expect(end()?.dataset.status).toBe("end");
    expect(end()?.className).toContain("hidden");
  });

  it("다음 쪽이 실패하면(서버 실패) 목록 끝이 실패 꼴로 말하고 스낵바는 0", async () => {
    await nextPageFails("server");
    expect(message()).toBe("더 불러오지 못했어요.");
    expect(retry()?.textContent).toBe("다시 시도");
    expect(shown("대화 20"), "이미 받은 줄은 그대로").toBe(true);
    expect(show).not.toHaveBeenCalled();
  });

  it("다음 쪽이 연결 없음으로 실패하면 (ㄹ) 한 문장을 잇는다 — 스낵바 0", async () => {
    await nextPageFails("offline");
    expect(message()).toBe("더 불러오지 못했어요. 인터넷 연결을 확인해주세요.");
    expect(show).not.toHaveBeenCalled();
  });

  it("(ㄹ) — en", async () => {
    await i18n.changeLanguage("en");
    await nextPageFails("offline");
    expect(message()).toBe(
      "Couldn't load more. Check your internet connection.",
    );
  });

  it("[다시 시도] 를 누르면 글 · 버튼을 그대로 두고 버튼에 로딩 — 받으면 다음 쪽 줄이 붙는다", async () => {
    await nextPageFails("server");
    serverDown = false;
    hold();
    act(() => retry()!.click());
    await at(50);
    expect(end()?.dataset.status, "받는 동안 실패 꼴 그대로").toBe("error");
    expect(message()).toBe("더 불러오지 못했어요.");
    expect(retry()?.getAttribute("aria-busy"), "버튼에 로딩").toBe("true");
    expect(progress(), "원이 뜨지 않는다").toBeNull();
    release();
    await at(500);
    expect(shown("다음 쪽 대화")).toBe(true);
    expect(end()?.dataset.status).toBe("end");
    expect(show).not.toHaveBeenCalled();
  });
});

describe("768 이상 비서 대화 목록 — 판정 전이라 그대로", () => {
  it("[더 보기] 를 누르면 다음 쪽 줄이 붙는다 — 목록 끝은 두지 않는다", async () => {
    render(false);
    await at(500);
    expect(shown("대화 20")).toBe(true);
    expect(end()).toBeNull();
    act(() => moreButton()!.click());
    await at(500);
    expect(sentPages).toEqual([0, 1]);
    expect(shown("다음 쪽 대화")).toBe(true);
    expect(moreButton()).toBeUndefined();
  });

  it('[더 보기] 가 실패하면 지금처럼 "새로 고치지 못했어요." 스낵바', async () => {
    render(false);
    await at(500);
    serverDown = true;
    act(() => moreButton()!.click());
    await at(5000);
    expect(show).toHaveBeenCalledTimes(1);
    expect(show.mock.calls[0]?.[0]).toMatchObject({
      message: "새로 고치지 못했어요.",
    });
  });
});
