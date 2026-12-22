// 폰 카드 목록 — 다음 쪽을 연결 없음으로 못 불러온 뒤 망이 돌아오면 [다시 시도] 를 누르지 않아도 다음 쪽까지 받는다
// (result-section.md "연결 없음 실패가 보이는 동안 망이 돌아옴", groo-design#340).
// 망 복귀 뒤 react-query 는 이미 받은 쪽만 다시 받는다(refetchOnReconnect) — 다음 쪽은 목록 끝(InfiniteListEnd)이 다시 무장해 부른다.
// 예전엔 목록 끝이 error → loading 을 "다시 시도가 받는 중" 으로 보고 무장하지 않아 원에 멈췄다.
// 실제 apiClient(요청 예산) · 앱 QueryClient 설정 · 실제 카드 혜택 화면으로 돌린다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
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
const { CardBenefitPage } =
  await import("@/pages/card-benefit/ui/CardBenefitPage");
const { i18n } = await import("@/shared/i18n/config");

const card = (rowId: number, cardName: string) => ({
  rowId,
  externalCardId: rowId,
  company: null,
  cardName,
  cardType: "CREDIT",
  benefitType: "DISCOUNT",
  isDiscontinued: "N",
  onlyOnline: "N",
  launchDate: null,
  imgUrl: null,
  detailUrl: null,
  annualFee: null,
  performance: { requiredAmount: 0, requiredText: null, isRequired: "N" },
});
const pageOf = (page: number) => ({
  content: [page === 0 ? card(1, "첫 쪽 카드") : card(2, "다음 쪽 카드")],
  meta: {
    page,
    size: 60,
    totalElements: 2,
    totalPages: 2,
    first: page === 0,
    last: page === 1,
    hasNext: page === 0,
    hasPrevious: page === 1,
  },
});

let online = true;
/** 망은 있는데 서버가 실패한다(5xx) — 연결 없음과 다른 실패 */
let serverDown = false;
/** 어댑터까지 온 쪽 번호 — 오프라인 읽기는 요청 예산이 보내지 않고 기다리므로 여기 오지 않는다 */
let sentPages: number[] = [];
const originalAdapter = apiClient.defaults.adapter;
const onLine = Object.getOwnPropertyDescriptor(Navigator.prototype, "onLine");
let container: HTMLDivElement;
let root: Root;
let client: QueryClient;

// 목록 끝이 화면 아래 300 안에 있는가 — 진짜 IntersectionObserver 처럼 관찰을 시작하면 지금 상태를 한 번 알린다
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
  online = true;
  serverDown = false;
  show.mockClear();
  endVisible = false;
  observers.length = 0;
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    get: () => online,
  });
  onlineManager.setOnline(true);
  apiClient.defaults.adapter = (config) => {
    const cfg = config as InternalAxiosRequestConfig;
    if (cfg.url !== "/v1/card-catalogs")
      throw new Error(`시험이 모르는 요청: ${cfg.url}`);
    const page = Number(cfg.params?.page ?? 0);
    sentPages.push(page);
    if (!online)
      return Promise.reject(
        new AxiosError("Network Error", AxiosError.ERR_NETWORK, cfg, {}),
      );
    if (serverDown)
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

function render() {
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <RefreshFailureNotice />
        <MemoryRouter initialEntries={["/desk/card-benefit"]}>
          <Routes>
            <Route
              element={<Outlet context={{ mobile: true, onAddTx() {} }} />}
            >
              <Route path="/desk/card-benefit" element={<CardBenefitPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  );
}

const end = () =>
  container.querySelector<HTMLElement>("[data-slot=infinite-list-end]");
const shown = (name: string) => container.textContent?.includes(name) ?? false;

describe("폰 카드 목록 — 다음 쪽 연결 없음 실패에서 망이 돌아오면", () => {
  it("[다시 시도] 를 누르지 않아도 다음 쪽까지 받아 원이 사라진다", async () => {
    render();
    await at(500);
    expect(shown("첫 쪽 카드")).toBe(true);
    expect(end()?.dataset.status, "다음 쪽이 있다").toBe("loading");

    // 망이 끊긴 채 목록 끝까지 내린다 — 다음 쪽을 부르지만 약 3초에 연결 없음 실패
    online = false;
    act(() => window.dispatchEvent(new Event("offline")));
    endVisible = true;
    await act(async () => {
      observers[observers.length - 1]!.callback(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        observers[observers.length - 1] as unknown as IntersectionObserver,
      );
    });
    await at(3500);
    expect(end()?.dataset.status).toBe("error");
    expect(shown("더 불러오지 못했어요.")).toBe(true);
    expect(sentPages, "오프라인 다음 쪽은 보내지 않았다").toEqual([0]);

    // 실패에 머문 채 망이 돌아온다 — [다시 시도] 는 누르지 않는다
    await at(2000);
    online = true;
    act(() => window.dispatchEvent(new Event("online")));
    await at(1500);

    expect(sentPages, "다음 쪽(1)까지 받았다").toContain(1);
    expect(shown("다음 쪽 카드"), "다음 쪽 줄을 그렸다").toBe(true);
    expect(
      container.querySelector("[data-slot=infinite-list-end-progress]"),
      "원이 사라졌다",
    ).toBeNull();
    expect(end()?.dataset.status).toBe("end");
  });
});

/** 목록 끝까지 내린다 — 목록 끝의 관찰자가 보인다고 알려 다음 쪽을 부른다 */
const scrollToEnd = async () => {
  endVisible = true;
  await act(async () => {
    observers[observers.length - 1]!.callback(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      observers[observers.length - 1] as unknown as IntersectionObserver,
    );
  });
};

describe("폰 카드 목록 — 다음 쪽 실패는 목록 끝이 말하고 스낵바는 띄우지 않는다(snackbar.md ①)", () => {
  it("다음 쪽이 실패하면(서버 실패) 목록 끝 글만 — 스낵바 0", async () => {
    render();
    await at(500);
    expect(shown("첫 쪽 카드")).toBe(true);
    serverDown = true;
    await scrollToEnd();
    // 5xx 는 1초 · 2초 뒤 두 번 더 받는다(retryOnlyServerErrors) — 그 뒤 실패
    await at(5000);
    expect(end()?.dataset.status).toBe("error");
    expect(shown("더 불러오지 못했어요.")).toBe(true);
    expect(show).not.toHaveBeenCalled();
  });

  it("다음 쪽이 연결 없음으로 실패해도 스낵바 0", async () => {
    render();
    await at(500);
    online = false;
    act(() => window.dispatchEvent(new Event("offline")));
    await scrollToEnd();
    await at(3500);
    expect(end()?.dataset.status).toBe("error");
    expect(show).not.toHaveBeenCalled();
  });

  it('같은 목록을 다시 받다 실패하면 "새로 고치지 못했어요." 스낵바 하나는 그대로', async () => {
    render();
    await at(500);
    expect(shown("첫 쪽 카드")).toBe(true);
    serverDown = true;
    // 재시도(1초 · 2초)는 가짜 시계가 흘러야 끝난다 — 기다리지 않고 시계를 돌린다
    act(() => void client.refetchQueries({ type: "active" }).catch(() => {}));
    await at(5000);
    expect(show).toHaveBeenCalledTimes(1);
    expect(show.mock.calls[0]?.[0]).toMatchObject({
      message: "새로 고치지 못했어요.",
      tone: "critical",
    });
    expect(shown("첫 쪽 카드"), "보던 줄은 그대로").toBe(true);
  });
});
