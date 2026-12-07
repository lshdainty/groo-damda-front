import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Link } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "@/shared/i18n";

/*
 * 폰 하위 화면의 화면 조각 실패 — 머리(← + 제목)는 셸이 남긴다(디자인시스템 판정 안 A 2026-12-07, result-section.md
 * "셸 안 화면 오류는 본문 자리에 — 앱 틀은 남깁니다").
 * 폰(768 미만)의 하위 화면(더치페이 · 카드 혜택 …)은 탭 바 없이 화면 조각이 제 ← 머리를 그린다 — 조각을 못 받으면 예전에는 실패가
 * 화면 전체를 덮고 뒤로 단추가 없었다(QA zero1207_web_chunk411_{dutch,card}_after). 이제 셸이 경로 표로 머리를 남기고 그 아래
 * 본문 자리에 "문제가 생겼어요" + [다시 시도] 하나만 보인다. 1280 이상은 사이드바 · 머리가 남는 그대로다.
 * 앱의 라우트 표(AppRouter)와 진짜 셸(AppLayout)을 그리고, 셸의 무거운 부품(머리 · 탭 바 · 사이드바 · 알림 …)만 자리로 바꾼다.
 */

const state = vi.hoisted(() => ({
  size: "mobile" as "mobile" | "desktop",
}));

vi.mock("@/shared/lib/groo/responsive", () => ({
  useDeviceSize: () => state.size,
}));
vi.mock("@/widgets/layout/ui/DesktopHeader", () => ({
  DesktopHeader: () => <header data-slot="desktop-header" />,
}));
vi.mock("@/widgets/layout/ui/DesktopSidebar", () => ({
  DesktopSidebar: () => <nav data-slot="sidebar" />,
}));
vi.mock("@/widgets/layout/ui/MobileHeader", () => ({
  MobileHeader: () => <header data-slot="mobile-header" />,
}));
vi.mock("@/widgets/layout/ui/MoneyTabs", () => ({ MoneyTabs: () => null }));
vi.mock("@/widgets/layout/ui/TabMemory", () => ({ TabMemory: () => null }));
vi.mock("@/widgets/layout/ui/AppTabBar", () => ({
  AppTabBar: () => <nav data-slot="tab-bar" />,
}));
vi.mock("@/widgets/add-tx", () => ({ AddTxSheet: () => null }));
vi.mock("@/widgets/calendar/ui/CalendarEventFormHost", () => ({
  CalendarEventFormHost: () => null,
}));
vi.mock("@/features/hide-amounts", () => ({ useHideCardsSync: () => {} }));
vi.mock("@/features/notification", () => ({ useNotificationSSE: () => {} }));
vi.mock("@/widgets/assistant-chat", () => ({
  AssistantChatProvider: ({ children }: { children: React.ReactNode }) =>
    children,
  AssistantChatHost: () => null,
}));
// 전체 화면 — 하위 화면으로 가는 길(앱 안에서 옮겨 앞 화면이 생긴다)
vi.mock("@/pages/more/ui/MorePage", () => ({
  MorePage: () => (
    <div>
      <h1>all</h1>
      <Link to="/desk/dutch-pay">dutch</Link>
      <Link to="/desk/card-benefit">card</Link>
    </div>
  ),
}));
vi.mock("@/features/subscription/ui/SecuritiesGate", () => ({
  SecuritiesGate: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("./ProtectedRoute", async () => {
  const { Outlet } = await import("react-router-dom");
  return { ProtectedRoute: () => <Outlet /> };
});

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let root: Root | null = null;
let host: HTMLDivElement | null = null;
let online = true;

function stubMedia() {
  const desktop = state.size === "desktop";
  window.matchMedia = ((query: string) => ({
    matches: desktop && (query.includes("768") || query.includes("1280")),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  online = true;
  state.size = "mobile";
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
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

const settle = () =>
  act(async () => {
    for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0));
  });

async function mountAt(path: string) {
  stubMedia();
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
  // 진짜 셸 조각(AppLayout)은 받는 데 시간이 걸린다 — 첫 화면이 그려질 때까지
  await vi.waitFor(
    async () => {
      await settle();
      expect(host?.querySelector("main h1")).not.toBeNull();
    },
    { timeout: 10_000, interval: 20 },
  );
}

const q = (sel: string) => host?.querySelector(sel) ?? null;

/** 전체 화면의 링크를 누른다 — 라우터로 옮겨 앞 화면(history idx)이 생긴다 */
async function open(label: string) {
  const link = [...(host?.querySelectorAll("a") ?? [])].find(
    (a) => a.textContent === label,
  );
  expect(link).toBeTruthy();
  await act(async () => {
    link!.click();
  });
  await settle();
}

describe("폰 하위 화면 조각 실패 — 머리(← + 제목)는 셸이 남긴다", () => {
  it.each([
    ["dutch", "/desk/dutch-pay", "더치페이"],
    ["card", "/desk/card-benefit", "카드 혜택"],
  ])(
    "%s — 오프라인에서 열면 ← · 제목이 남고 그 아래 본문 자리에 실패 + [다시 시도] 하나",
    async (label, path, title) => {
      await mountAt("/desk/more");
      expect(q("h1")?.textContent).toBe("all");

      online = false;
      await open(label);
      expect(window.location.pathname).toBe(path);

      const head = q("[data-sub-screen-head]");
      expect(head).not.toBeNull();
      expect(
        head?.querySelector("[data-slot=top-navigation-back-button]"),
      ).not.toBeNull();
      expect(
        head?.querySelector("[data-slot=top-navigation-title]")?.textContent,
      ).toBe(title);

      const failure = q("[data-slot=route-error]");
      expect(failure).not.toBeNull();
      expect(failure?.getAttribute("data-place")).toBe("content");
      // 머리가 먼저, 실패는 그 아래(본문 자리)
      expect(
        head!.compareDocumentPosition(failure!) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(q("main")?.contains(head)).toBe(true);
      // 실패 안에는 [다시 시도] 하나 — [뒤로] 를 따로 두지 않는다
      const buttons = [...failure!.querySelectorAll("button")];
      expect(buttons.map((b) => b.textContent)).toEqual(["다시 시도"]);
      // 화면 제목(h1)은 머리 — 실패 제목은 그 아래 머리말
      expect(failure?.querySelector("h1")).toBeNull();
    },
  );

  it("← 를 누르면 직전 화면(전체)으로 가고 실패를 걷는다", async () => {
    await mountAt("/desk/more");
    online = false;
    await open("dutch");
    expect(q("[data-slot=route-error]")).not.toBeNull();

    const back = q(
      "[data-sub-screen-head] [data-slot=top-navigation-back-button]",
    ) as HTMLButtonElement;
    await act(async () => {
      back.click();
    });
    await settle();

    expect(window.location.pathname).toBe("/desk/more");
    expect(q("[data-slot=route-error]")).toBeNull();
    expect(q("[data-sub-screen-head]")).toBeNull();
    expect(q("h1")?.textContent).toBe("all");
  });

  it("1280 은 그대로 — 사이드바 · 머리가 남고 하위 화면 머리를 따로 그리지 않는다", async () => {
    state.size = "desktop";
    await mountAt("/desk/more");
    online = false;
    await open("dutch");

    const failure = q("[data-slot=route-error]");
    expect(failure).not.toBeNull();
    expect(failure?.getAttribute("data-place")).toBe("content");
    expect(q("[data-slot=sidebar]")).not.toBeNull();
    expect(q("[data-slot=desktop-header]")).not.toBeNull();
    expect(q("[data-sub-screen-head]")).toBeNull();
    expect(failure?.querySelector("h1")).not.toBeNull();
  });
});
