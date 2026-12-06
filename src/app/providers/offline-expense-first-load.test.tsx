// 가계부(지출 탭) 처음 받기 — 오프라인에서도 다른 탭처럼 약 3초에 한 번 실패한다(skeleton.md "시간표" 연결이 없으면).
// 실제 apiClient(요청 예산) · 앱 QueryClient 설정 · 실제 가계부 화면과 훅으로 돌린다.
//
// 예전(QA 2026-12-06, 웹 · 비행기 모드 · 3/3): +1.1초 스켈레톤 → +3.15초 목록 자리가 빈 채 "일부 정보를 불러오지 못했어요." 스낵바만
// → +4.17초 스켈레톤이 다시 → +6.2초 "거래를 불러오지 못했어요". 페이지(ExpensePage)가 첫 진입 스켈레톤을 그리는 동안 자기 관찰자로
// 거래 · 요약 · 카테고리 · 계좌를 받다가, 다 끝나면(약 3초 실패) 다른 트리(ExpenseMobile · ExpenseDesktop)로 바꿔 그렸다. 새로 붙은
// 관찰자는 값 없이 실패한 질의를 붙자마자 다시 받고(react-query retryOnMount 기본 true), 페이지가 받지 않던 이체 · 지난달 요약 같은
// 질의는 그제야 처음 받기 시작해, 오프라인 기다림(약 3초)이 한 번 더 돌았다.
// 지금: 가계부 몸통이 처음부터 붙어 자기 질의를 받고, 첫 진입 스켈레톤은 몸통이 첫 답 전까지 그리는 모습일 뿐이다 — 관찰자가 바뀌지 않는다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import { QueryClientProvider, onlineManager } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import type { InternalAxiosRequestConfig } from "axios";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const { apiClient } = await import("@/shared/api");
const { resetBudget } = await import("@/shared/api/request-budget");
const { createAppQueryClient } = await import("./query-client");
const { ReferenceFailureNotice } = await import("./ReferenceFailureNotice");
const { SnackbarProvider } = await import("@/shared/ds/snackbar");
const { ExpensePage } = await import("@/pages/expense/ui/ExpensePage");
const { i18n } = await import("@/shared/i18n/config");

const originalAdapter = apiClient.defaults.adapter;
const onLine = Object.getOwnPropertyDescriptor(Navigator.prototype, "onLine");
/** 어댑터까지 온 요청 — 오프라인 읽기는 요청 예산이 보내지 않고 기다리므로 0 이어야 한다 */
let sent = 0;
let container: HTMLDivElement;
let root: Root;
let client: QueryClient;
/** 질의마다 받기를 시작한 횟수(queryHash → 횟수) */
let fetches: Map<string, number>;

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-06T12:00:00"));
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  await i18n.changeLanguage("ko");
  resetBudget();
  sent = 0;
  // 비행기 모드 — 처음부터 연결이 없다
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    get: () => false,
  });
  onlineManager.setOnline(false);
  apiClient.defaults.adapter = (config) => {
    sent += 1;
    return Promise.reject(
      new AxiosError(
        "Network Error",
        AxiosError.ERR_NETWORK,
        config as InternalAxiosRequestConfig,
        {},
      ),
    );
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
  fetches = new Map();
  client.getQueryCache().subscribe((event) => {
    if (event.type === "updated" && event.action.type === "fetch")
      fetches.set(
        event.query.queryHash,
        (fetches.get(event.query.queryHash) ?? 0) + 1,
      );
  });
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

/** 셸처럼 — 폭 갈림(mobile)은 셸이 Outlet 문맥으로 넘긴다 */
function render(mobile: boolean) {
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <SnackbarProvider>
          <ReferenceFailureNotice />
          <MemoryRouter initialEntries={["/desk/expense?month=2026-12"]}>
            <Routes>
              <Route element={<Outlet context={{ mobile, onAddTx() {} }} />}>
                <Route path="/desk/expense" element={<ExpensePage />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </SnackbarProvider>
      </QueryClientProvider>,
    ),
  );
}

const failures = () =>
  Array.from(
    document.body.querySelectorAll<HTMLElement>("[data-slot=result-section]"),
  ).filter((el) => el.textContent?.includes("거래를 불러오지 못했어요"));
/** 기다리는 영역이 스켈레톤을 보이는 중인가(0 ~ 1초는 quiet — 틀만, 1초부터 waiting) */
const skeletonShown = () =>
  document.body.querySelector(
    "[data-slot=loading-region][data-state=waiting]",
  ) != null;
const referenceSnack = () =>
  document.body.textContent?.includes("일부 정보를 불러오지 못했어요") ?? false;

describe("지출 탭 처음 받기 — 오프라인", () => {
  it.each([
    ["폰", true],
    ["넓은 화면", false],
  ])(
    "%s: 1초 스켈레톤 · 약 3초에 실패 한 번 — 받기를 되풀이하지 않고 참조 스낵바만 남는 순간이 없다",
    async (_name, mobile) => {
      render(mobile);

      await at(500);
      expect(failures()).toHaveLength(0);
      expect(skeletonShown(), "0 ~ 1초는 틀만").toBe(false);

      await at(1000); // 1.5초
      expect(skeletonShown(), "1초 스켈레톤").toBe(true);
      expect(failures()).toHaveLength(0);

      await at(2000); // 3.5초
      expect(failures(), "약 3초에 실패").toHaveLength(1);
      // 실패 Result Section 이 말하는 동안 참조 알림은 미룬다(result-section.md) — 빈 목록 자리에 스낵바만 남지 않는다
      expect(referenceSnack()).toBe(false);
      const firstRound = new Map(fetches);

      await at(3000); // 6.5초
      expect(
        failures(),
        "실패는 한 번 — 다시 스켈레톤으로 가지 않는다",
      ).toHaveLength(1);
      expect(skeletonShown()).toBe(false);
      expect(referenceSnack()).toBe(false);
      // 실패한 질의를 몸통이 붙으며 다시 받지 않는다 — 질의마다 한 번, 3초 뒤 새로 시작한 받기도 없다
      expect(fetches).toEqual(firstRound);
      for (const [hash, n] of fetches) expect(n, hash).toBe(1);
      expect(sent, "오프라인 읽기는 보내지 않고 기다린다").toBe(0);
    },
  );
});
