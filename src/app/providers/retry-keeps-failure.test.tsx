// 화면 안 실패에서 [다시 시도] — 누르든 망이 돌아와 저절로 다시 부르든 실패를 그대로 두고 버튼에 로딩을 건 뒤 결과로 간다
// (skeleton.md "다시 시도" · result-section.md "다시 시도하는 동안", 앱과 같다). 실패 → 스켈레톤 → 결과로 가지 않는다.
// react-query 는 값이 없는 질의를 다시 부르면 status 를 pending · error null 로 되돌린다(query-core fetchState) — 그대로 isError 를
// 보면 실패 자리가 스켈레톤으로 바뀐다. 판정은 shared/api/query-state.ts 의 loadFailed · retryingFailure 다.
// 실제 apiClient(요청 예산) · 앱 QueryClient 설정 · 실제 폰 홈 '예산' 구역으로 돌린다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { QueryClientProvider, onlineManager } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import type { AxiosResponse, InternalAxiosRequestConfig } from "axios";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const { apiClient } = await import("@/shared/api");
const { resetBudget } = await import("@/shared/api/request-budget");
const { createAppQueryClient } = await import("./query-client");
const { SnackbarProvider } = await import("@/shared/ds/snackbar");
const { HomeMobile } = await import("@/pages/dashboard/ui/HomeMobile");
const { i18n } = await import("@/shared/i18n/config");

// ── 서버 흉내 — 예산 하나(식비 10만 원 중 4,500 원) ──
const category = {
  rowId: 5,
  categoryName: "식비",
  icon: "utensils",
  color: "#2c70bf",
  expenseType: "EXPENSE",
  sortOrder: 0,
  parentRowId: null,
  hasChildren: false,
  createAt: "2026-01-01T00:00:00",
  modifyAt: "2026-01-01T00:00:00",
};
function reply(cfg: InternalAxiosRequestConfig): unknown {
  switch (cfg.url) {
    case "/v1/dashboard/summary":
      return {
        todoSummary: { overDueCount: 0 },
        expenseSummary: { monthlyIncome: 0, monthlyExpense: 4500 },
        upcomingEvents: [],
        recentTodos: [],
      };
    case "/v1/assets/summary":
      return {
        netWorth: 0,
        totalAssets: 0,
        totalDebt: 0,
        lastMonthNetWorth: 0,
        changePercent: 0,
        changeAmount: 0,
      };
    case "/v1/expense/categories":
      return { categories: [category] };
    case "/v1/expenses":
      return { expenses: [] };
    case "/v1/expenses/summary/range":
      return {
        startDate: cfg.params?.startDate,
        endDate: cfg.params?.endDate,
        totalIncome: 0,
        totalExpense: 4500,
        categoryBreakdown: [
          {
            categoryRowId: 5,
            categoryName: "식비",
            color: "#2c70bf",
            amount: 4500,
          },
        ],
        monthlyBuckets: [],
      };
    case "/v1/expense/budgets":
      return {
        budgets: [
          {
            rowId: 1,
            categoryRowId: 5,
            budgetAmount: 100000,
            budgetYear: 2026,
            budgetMonth: 12,
          },
        ],
      };
    default:
      throw new Error(`시험이 모르는 요청: ${cfg.url}`);
  }
}

let online = true;
/** 예산 요청만 서버가 5xx 로 답한다 */
let budgetsFail = false;
/** 예산 요청을 응답 없이 붙잡는다 — 다시 시도하는 동안의 화면을 본다 */
let hold = false;
const held: (() => void)[] = [];
const originalAdapter = apiClient.defaults.adapter;
const onLine = Object.getOwnPropertyDescriptor(Navigator.prototype, "onLine");
let container: HTMLDivElement;
let root: Root;
let client: QueryClient;

const ok = (cfg: InternalAxiosRequestConfig) =>
  ({
    data: { success: true, data: reply(cfg) },
    status: 200,
    statusText: "OK",
    headers: {},
    config: cfg,
  }) as AxiosResponse;
const serverError = (cfg: InternalAxiosRequestConfig) =>
  new AxiosError("Server Error", AxiosError.ERR_BAD_RESPONSE, cfg, {}, {
    data: { success: false },
    status: 500,
    statusText: "Internal Server Error",
    headers: {},
    config: cfg,
  } as AxiosResponse);

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-06T12:00:00"));
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  await i18n.changeLanguage("ko");
  resetBudget();
  budgetsFail = false;
  hold = false;
  held.length = 0;
  online = true;
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    get: () => online,
  });
  onlineManager.setOnline(true);
  apiClient.defaults.adapter = (config) => {
    const cfg = config as InternalAxiosRequestConfig;
    const isBudgets = cfg.url === "/v1/expense/budgets";
    const answer = () => {
      if (!online)
        return Promise.reject(
          new AxiosError("Network Error", AxiosError.ERR_NETWORK, cfg, {}),
        );
      if (isBudgets && budgetsFail) return Promise.reject(serverError(cfg));
      return Promise.resolve(ok(cfg));
    };
    if (hold && isBudgets)
      return new Promise((resolve, reject) =>
        held.push(() => void answer().then(resolve, reject)),
      );
    return answer();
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
        <SnackbarProvider>
          <MemoryRouter>
            <HomeMobile />
          </MemoryRouter>
        </SnackbarProvider>
      </QueryClientProvider>,
    ),
  );
}

const band = () =>
  container.querySelector<HTMLElement>("[data-section=budget]")!;
/** 예산 구역이 지금 무엇을 그리나 — 실패(버튼 로딩 여부) · 스켈레톤 · 결과 */
function budgetShows() {
  const el = band();
  const failure = el.querySelector<HTMLElement>(
    "[data-slot=result-section][data-kind=failure]",
  );
  if (failure) {
    const button = failure.querySelector<HTMLButtonElement>("button");
    return button?.getAttribute("aria-busy") === "true"
      ? "실패 + 버튼 로딩"
      : "실패";
  }
  if (el.querySelector("[data-slot=skeleton]")) return "스켈레톤";
  if (el.textContent?.includes("식비")) return "결과";
  return "그 밖";
}
const retryButton = () =>
  band().querySelector<HTMLButtonElement>("[data-slot=result-section] button")!;

describe("폰 홈 '예산' 구역 — 실패에서 다시 시도", () => {
  it("[다시 시도] 를 누르면 실패 그대로 + 버튼 로딩 → 결과", async () => {
    budgetsFail = true;
    render();
    // 5xx 는 1초 · 2초 뒤 두 번 더 보낸 뒤 실패
    await at(4000);
    expect(budgetShows()).toBe("실패");

    budgetsFail = false;
    hold = true;
    act(() => retryButton().click());
    await at(50);
    expect(budgetShows(), "다시 받는 동안").toBe("실패 + 버튼 로딩");
    await at(1500);
    expect(budgetShows(), "1초가 지나도 스켈레톤으로 가지 않는다").toBe(
      "실패 + 버튼 로딩",
    );

    act(() => held.splice(0).forEach((go) => go()));
    await at(50);
    expect(budgetShows()).toBe("결과");
  });

  it("[다시 시도] 가 다시 실패하면 실패 그대로 — 버튼 로딩이 끝난다", async () => {
    budgetsFail = true;
    render();
    await at(4000);
    expect(budgetShows()).toBe("실패");

    act(() => retryButton().click());
    await at(50);
    expect(budgetShows(), "다시 받는 동안").toBe("실패 + 버튼 로딩");
    // 다시 시도도 5xx 면 1초 · 2초 뒤 두 번 더 보낸 뒤 실패
    await at(1000);
    expect(budgetShows(), "다시 보내는 사이에도").toBe("실패 + 버튼 로딩");
    await at(3000);
    expect(budgetShows()).toBe("실패");
  });

  it("연결 없음 실패에서 망이 돌아오면(저절로 다시 부르기) 실패 그대로 + 버튼 로딩 → 결과", async () => {
    online = false;
    onlineManager.setOnline(false);
    render();
    await at(3500);
    expect(budgetShows(), "약 3초에 연결 없음 실패").toBe("실패");
    const description = () =>
      band().querySelector("[data-slot=result-section-description]")
        ?.textContent;
    expect(description()).toBe("인터넷 연결을 확인하고 다시 시도해주세요.");

    hold = true;
    online = true;
    act(() => window.dispatchEvent(new Event("online")));
    await at(50);
    expect(budgetShows(), "저절로 다시 받는 동안").toBe("실패 + 버튼 로딩");
    expect(description(), "다시 받는 동안 설명도 그대로").toBe(
      "인터넷 연결을 확인하고 다시 시도해주세요.",
    );
    await at(1500);
    expect(budgetShows()).toBe("실패 + 버튼 로딩");

    act(() => held.splice(0).forEach((go) => go()));
    await at(50);
    expect(budgetShows()).toBe("결과");
  });

  it("실패가 캐시에 남은 채 화면에 다시 들어오면 새 불러오기다 — 스켈레톤", async () => {
    budgetsFail = true;
    render();
    await at(4000);
    expect(budgetShows()).toBe("실패");
    // 다른 화면으로 갔다가(질의는 gcTime 동안 캐시에 실패로 남는다) 돌아온다
    act(() => root.render(<></>));
    budgetsFail = false;
    hold = true;
    render();
    await at(1200);
    expect(budgetShows(), "들어오자마자 실패 + 버튼 로딩이 아니다").toBe(
      "스켈레톤",
    );
    act(() => held.splice(0).forEach((go) => go()));
    await at(50);
    expect(budgetShows()).toBe("결과");
  });

  it("처음 불러오기는 스켈레톤이다 — 실패 전에는 버튼 로딩이 없다", async () => {
    hold = true;
    render();
    await at(1200);
    expect(budgetShows()).toBe("스켈레톤");
    act(() => held.splice(0).forEach((go) => go()));
    await at(50);
    expect(budgetShows()).toBe("결과");
  });
});
