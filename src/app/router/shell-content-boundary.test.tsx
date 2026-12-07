import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Outlet } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "@/shared/i18n";

/*
 * 화면 조각 실패는 셸 안(본문 자리)에만(디자인시스템 판정 2026-12-07).
 * 오프라인에서 받아 둔 적 없는 화면을 열면 "문제가 생겼어요" + [다시 시도] 가 본문 자리에만 보이고 사이드바 · 탭 바는 남는다 —
 * 예전에는 셸 밖 경계가 받아 셸까지 덮었다(#713 · #715). 셸 자체가 실패하면(셸 조각) 바깥 경계가 화면 전체에 보인다.
 * 앱의 라우트 표(AppRouter)를 그대로 그리고, 셸 · 첫 화면만 가볍게 바꾼다.
 */

vi.mock("@/widgets/layout/ui/AppLayout", () => ({
  AppLayout: () => (
    <div data-slot="shell">
      <nav data-slot="sidebar">사이드바</nav>
      <main id="main">
        <Outlet context={{ mobile: false, onAddTx: () => {} }} />
      </main>
      <nav data-slot="tab-bar">탭 바</nav>
    </div>
  ),
}));
vi.mock("@/pages/dashboard/ui/DashboardPage", () => ({
  DashboardPage: () => <h1>home</h1>,
}));
vi.mock("@/features/subscription/ui/SecuritiesGate", () => ({
  SecuritiesGate: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("./ProtectedRoute", () => ({ ProtectedRoute: () => <Outlet /> }));

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let root: Root | null = null;
let host: HTMLDivElement | null = null;
let online = true;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  online = true;
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
  // 잡은 오류를 React 가 콘솔에 남긴다 — 시험 출력만 조용히
  vi.spyOn(console, "error").mockImplementation(() => {});
  window.sessionStorage.clear();
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  vi.restoreAllMocks();
});

/** 주소에서 앱 라우터를 그린다 — 라우트 표 모듈은 시험마다 새로(지연 조각의 받아 둔 결과가 남지 않게) */
async function mountAt(path: string) {
  window.history.replaceState(null, "", path);
  vi.resetModules();
  const { AppRouter } = await import("./routes");
  host = document.createElement("div");
  document.body.appendChild(host);
  const r = createRoot(host);
  root = r;
  await act(async () => {
    r.render(<AppRouter />);
  });
  await settle();
}

/** 지연 조각의 받기 · 거절이 경계까지 오게 흘린다 */
const settle = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  });

/** 앱 안에서 다른 주소로 옮긴다(사이드바 · 탭 바를 누른 것과 같다) */
async function go(path: string) {
  await act(async () => {
    window.history.pushState(null, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await settle();
}

const q = (sel: string) => host?.querySelector(sel) ?? null;

describe("화면 조각 실패 — 셸 안 본문 자리에만", () => {
  it("오프라인에서 받아 둔 적 없는 화면을 열면 실패는 본문 자리에, 사이드바 · 탭 바는 남는다", async () => {
    await mountAt("/desk");
    expect(q("[data-slot=shell]")).not.toBeNull();
    expect(q("h1")?.textContent).toBe("home");

    online = false;
    await go("/desk/asset");

    const failure = q("[data-slot=route-error]");
    expect(failure).not.toBeNull();
    expect(failure?.textContent).toContain("문제가 생겼어요");
    expect(failure?.textContent).toContain("다시 시도");
    // 셸은 그대로 — 실패는 본문(main) 안이다
    expect(q("[data-slot=sidebar]")).not.toBeNull();
    expect(q("[data-slot=tab-bar]")).not.toBeNull();
    expect(q("main")?.contains(failure)).toBe(true);
    expect(failure?.getAttribute("data-place")).toBe("content");
  });

  it("셸에서 다른 화면으로 옮기면 실패를 걷고 그 화면을 그린다", async () => {
    await mountAt("/desk");
    online = false;
    await go("/desk/asset");
    expect(q("[data-slot=route-error]")).not.toBeNull();

    online = true;
    await go("/desk");
    expect(q("[data-slot=route-error]")).toBeNull();
    expect(q("h1")?.textContent).toBe("home");
  });

  it("셸 자체(셸 조각)가 실패하면 바깥 경계가 화면 전체에 보인다", async () => {
    online = false;
    await mountAt("/desk");
    const failure = q("[data-slot=route-error]");
    expect(failure).not.toBeNull();
    expect(failure?.getAttribute("data-place")).toBe("screen");
    expect(q("[data-slot=shell]")).toBeNull();
  });
});
