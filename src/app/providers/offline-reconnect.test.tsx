// 연결 없음 실패 화면에서 망이 돌아오면 저절로 다시 받는가 · 그 실패의 설명은 연결 글인가 — result-section.md "연결 없음"
// (groo-design#340: 화면 안 실패가 연결 없음이면 제목은 그대로 설명만 "인터넷 연결을 확인하고 다시 시도해주세요.", 그 실패가 보이는 동안
// 망이 돌아오면 저절로 다시 시도. 망이 있는데 난 실패 — 서버 오류 · 서버에 못 닿음 — 는 지금 글 그대로, 저절로 다시 하지 않음).
// 웹은 QueryClient 의 refetchOnReconnect 가 다시 받기를, Result Section 이 설명을 맡는다 — 둘 다 shared/api/offline-failure.ts 의 한 판정이다.
// 실제 apiClient(요청 예산) · 앱 QueryClient 설정 · 실제 가계부 화면으로 돌린다. [다시 시도] 는 누르지 않는다.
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

const { apiClient } = await import("@/shared/api");
const { resetBudget } = await import("@/shared/api/request-budget");
const { createAppQueryClient } = await import("./query-client");
const { ReferenceFailureNotice } = await import("./ReferenceFailureNotice");
const { SnackbarProvider } = await import("@/shared/ds/snackbar");
const { ExpensePage } = await import("@/pages/expense/ui/ExpensePage");
const { i18n } = await import("@/shared/i18n/config");

// ── 서버 흉내 — 망이 있으면 질의마다 답한다(이 달 거래 한 건) ──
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
const expense = {
  rowId: 1,
  categoryRowId: 5,
  categoryName: "식비",
  categoryColor: "#2c70bf",
  categoryIcon: "utensils",
  assetRowId: null,
  assetName: null,
  expenseType: "EXPENSE",
  amount: 4500,
  description: null,
  expenseDate: "2026-12-05T09:00:00",
  merchant: "동네 빵집",
  paymentMethod: null,
  installmentMonths: null,
  refundedAt: null,
  refundTransferRowId: null,
};
const summary = (startDate: string, endDate: string) => ({
  startDate,
  endDate,
  totalIncome: 0,
  totalExpense: 4500,
  categoryBreakdown: [],
  monthlyBuckets: [],
});
function reply(cfg: InternalAxiosRequestConfig): unknown {
  switch (cfg.url) {
    case "/v1/assets":
      return { assets: [] };
    case "/v1/expense/categories":
      return { categories: [category] };
    case "/v1/expenses":
      return { expenses: [expense] };
    case "/v1/expenses/summary/range":
      return summary(cfg.params?.startDate, cfg.params?.endDate);
    case "/v1/asset-transfers":
      return { transfers: [] };
    default:
      throw new Error(`시험이 모르는 요청: ${cfg.url}`);
  }
}

let online = false;
/** 망은 있는데 실패한다 — server: 서버가 5xx 로 답함 · connect: 온라인인데 서버에 닿지 못함(응답 없음) */
let fail: null | "server" | "connect" = null;
/** 거래 목록 요청을 응답 없이 붙잡는다 — 보낸 뒤 응답 전에 망이 끊기는 때(지하철) */
let stall = false;
const stalled: (() => void)[] = [];
/** 어댑터까지 온 요청 — 오프라인 읽기는 요청 예산이 보내지 않고 기다리므로 망이 돌아오기 전에는 0 이다 */
let sent = 0;
const originalAdapter = apiClient.defaults.adapter;
const onLine = Object.getOwnPropertyDescriptor(Navigator.prototype, "onLine");
let container: HTMLDivElement;
let root: Root;
let client: QueryClient;

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-06T12:00:00"));
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  await i18n.changeLanguage("ko");
  resetBudget();
  sent = 0;
  fail = null;
  stall = false;
  stalled.length = 0;
  // 비행기 모드 — 처음부터 연결이 없다
  online = false;
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    get: () => online,
  });
  onlineManager.setOnline(false);
  apiClient.defaults.adapter = (config) => {
    sent += 1;
    const cfg = config as InternalAxiosRequestConfig;
    if (stall && cfg.url === "/v1/expenses")
      return new Promise((_, reject) =>
        stalled.push(() =>
          reject(
            new AxiosError("Network Error", AxiosError.ERR_NETWORK, cfg, {}),
          ),
        ),
      );
    if (!online || fail === "connect")
      return Promise.reject(
        new AxiosError("Network Error", AxiosError.ERR_NETWORK, cfg, {}),
      );
    if (fail === "server")
      return Promise.reject(
        new AxiosError("Server Error", AxiosError.ERR_BAD_RESPONSE, cfg, {}, {
          data: { success: false },
          status: 500,
          statusText: "Internal Server Error",
          headers: {},
          config: cfg,
        } as AxiosResponse),
      );
    return Promise.resolve({
      data: { success: true, data: reply(cfg) },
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
/** 실패 자리의 제목 · 설명 — 제목은 그 자리 그대로, 설명만 연결 없음이면 바뀐다 */
const failureText = () => {
  const el = failures()[0];
  return {
    title: el?.querySelector("[data-slot=result-section-title]")?.textContent,
    description: el?.querySelector("[data-slot=result-section-description]")
      ?.textContent,
  };
};
const OFFLINE_KO = "인터넷 연결을 확인하고 다시 시도해주세요.";
const LATER_KO = "잠시 뒤 다시 시도해주세요.";
const rowShown = () =>
  document.body.textContent?.includes("동네 빵집") ?? false;

/** 브라우저처럼 망이 돌아온다 — `online` 이벤트 하나(react-query 는 붙어 있는 동안 이 이벤트로 onlineManager 를 켠다) */
function comeOnline() {
  online = true;
  window.dispatchEvent(new Event("online"));
}

describe("지출 탭 — 연결 없음 실패에서 망이 돌아오면", () => {
  it.each([
    ["폰", true],
    ["넓은 화면", false],
  ])(
    "%s: [다시 시도] 를 누르지 않아도 저절로 다시 받아 결과를 그린다",
    async (_name, mobile) => {
      render(mobile);
      await at(3500);
      expect(failures(), "약 3초에 연결 없음 실패").toHaveLength(1);
      expect(rowShown()).toBe(false);
      expect(sent, "오프라인 읽기는 보내지 않고 기다렸다").toBe(0);
      expect(failureText(), "제목은 그대로, 설명만 연결 글").toEqual({
        title: "거래를 불러오지 못했어요",
        description: OFFLINE_KO,
      });

      // 실패 화면에 머문 채 망이 돌아온다
      await at(2000);
      expect(failures()).toHaveLength(1);
      act(() => comeOnline());
      expect(onlineManager.isOnline()).toBe(true);

      await at(1500);
      expect(sent, "망이 돌아오자 다시 보냈다").toBeGreaterThan(0);
      expect(failures(), "실패가 걷혔다").toHaveLength(0);
      expect(rowShown(), "결과(이 달 거래)를 그렸다").toBe(true);
    },
  );

  it("영어도 설명만 연결 글이다", async () => {
    await i18n.changeLanguage("en");
    render(true);
    await at(3500);
    const el = document.body.querySelector<HTMLElement>(
      "[data-slot=result-section][data-kind=failure]",
    );
    expect(
      el?.querySelector("[data-slot=result-section-description]")?.textContent,
    ).toBe("Check your internet connection and try again.");
    expect(
      el?.querySelector("[data-slot=result-section-title]")?.textContent,
    ).toBe("Couldn't load transactions");
  });

  it("망이 돌아오지 않으면 실패 그대로 — 저절로 다시 받지 않는다", async () => {
    render(true);
    await at(3500);
    expect(failures()).toHaveLength(1);
    await at(10_000);
    expect(failures()).toHaveLength(1);
    expect(sent).toBe(0);
    expect(rowShown()).toBe(false);
  });
});

describe("지출 탭 — 보낸 뒤 응답 전에 망이 끊긴 실패", () => {
  it("끊긴 동안 설명은 연결 글이고, 망이 돌아오면 저절로 다시 받아 결과를 그린다 — 글과 동작이 함께 간다", async () => {
    // 온라인에서 거래 목록을 보낸다 — 응답이 오기 전에 망이 끊긴다
    online = true;
    onlineManager.setOnline(true);
    stall = true;
    render(true);
    await at(100);
    expect(stalled, "거래 목록이 나가 응답을 기다린다").toHaveLength(1);
    online = false;
    act(() => window.dispatchEvent(new Event("offline")));
    // 오프라인 다시 시도 한도(약 3초)가 지난 뒤에야 연결이 끊어졌다고 떨어진다 — 다시 보내지 않고 실패
    await at(4000);
    act(() => stalled.splice(0).forEach((fail) => fail()));
    await at(500);
    expect(failures(), "실패 자리").toHaveLength(1);
    expect(failureText(), "끊긴 동안은 연결 글").toEqual({
      title: "거래를 불러오지 못했어요",
      description: OFFLINE_KO,
    });
    expect(rowShown()).toBe(false);

    // 망이 돌아온다 — [다시 시도] 는 누르지 않는다
    stall = false;
    const before = sent;
    act(() => comeOnline());
    await at(1500);
    expect(sent, "망이 돌아오자 다시 보냈다").toBeGreaterThan(before);
    expect(failures(), "실패가 걷혔다").toHaveLength(0);
    expect(rowShown(), "결과(이 달 거래)를 그렸다").toBe(true);
  });
});

describe("지출 탭 — 망이 있는데 난 실패는 망이 돌아와도", () => {
  it.each([
    ["서버 오류(5xx)", "server" as const],
    ["서버에 닿지 못함(connect)", "connect" as const],
  ])("%s: 지금 글 그대로이고 저절로 다시 받지 않는다", async (_name, kind) => {
    online = true;
    onlineManager.setOnline(true);
    fail = kind;
    render(true);
    // 다시 시도(1초 · 2초)까지 실패하고 실패 자리로
    await at(11_000);
    expect(failures()).toHaveLength(1);
    expect(failureText(), "연결 글이 아니다").toEqual({
      title: "거래를 불러오지 못했어요",
      description: LATER_KO,
    });

    // 잠깐 끊겼다 망이 돌아온다 — 그 사이 서버도 나았다. 그래도 저절로 다시 받지 않는다(다시 시도는 사용자가)
    online = false;
    act(() => window.dispatchEvent(new Event("offline")));
    await at(1000);
    fail = null;
    stall = false;
    stalled.length = 0;
    const before = sent;
    act(() => comeOnline());
    expect(onlineManager.isOnline()).toBe(true);
    await at(3000);
    expect(sent, "망이 돌아와도 다시 보내지 않았다").toBe(before);
    expect(failures()).toHaveLength(1);
    expect(failureText().description).toBe(LATER_KO);
    expect(rowShown()).toBe(false);
  });
});
