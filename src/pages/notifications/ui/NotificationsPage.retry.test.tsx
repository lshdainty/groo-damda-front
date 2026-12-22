// 알림 목록 실패에서 [다시 시도] — 다시 받는 동안(누름 · 망 복귀) 실패 그대로 + 버튼 로딩, 스켈레톤을 거치지 않는다
// (skeleton.md "다시 시도" · result-section.md). react-query 는 값 없는 질의를 다시 부르면 isError 를 끄고 isLoading 을 켠다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string) => k,
    i18n: { language: "ko" },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("react-router-dom", () => ({
  useNavigate: () => () => {},
  useOutletContext: () => ({ mobile: true }),
}));

const base = {
  data: undefined as unknown,
  isError: false,
  isLoading: false,
  isPending: false,
  isFetching: false,
  isFetchedAfterMount: false,
  refetch: vi.fn(async () => {}),
};
let notificationsQ = { ...base };
vi.mock("@/features/notification", () => ({
  NotificationMoreMenu: () => null,
  useMarkAllRead: () => ({ isPending: false, mutate: () => {} }),
  useMarkRead: () => ({ mutate: () => {} }),
  useNotifications: () => notificationsQ,
  useUnreadCount: () => ({ data: 0 }),
}));

const { NotificationsPage } = await import("./NotificationsPage");

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const render = () => act(() => root.render(<NotificationsPage />));
const failure = () =>
  container.querySelector<HTMLElement>(
    "[data-slot=result-section][data-kind=failure]",
  );
const retryButton = () => failure()?.querySelector("button");

describe("알림 목록 — 실패에서 다시 시도", () => {
  it("실패 — [다시 시도] 를 누르면 그 질의를 다시 부른다, 로딩은 아직 없다", () => {
    notificationsQ = { ...base, isError: true, isFetchedAfterMount: true };
    render();
    expect(failure()).not.toBeNull();
    expect(retryButton()?.getAttribute("aria-busy")).toBeNull();
    act(() => retryButton()!.click());
    expect(notificationsQ.refetch).toHaveBeenCalled();
  });

  it("다시 받는 동안 — 실패 그대로 + 버튼 로딩, 스켈레톤이 아니다", () => {
    notificationsQ = {
      ...base,
      isFetching: true,
      isLoading: true,
      isPending: true,
      isFetchedAfterMount: true,
    };
    render();
    expect(failure()).not.toBeNull();
    expect(retryButton()?.getAttribute("aria-busy")).toBe("true");
    expect(container.querySelector("[data-slot=skeleton]")).toBeNull();
  });

  it("처음 받는 중은 스켈레톤이다 — 실패가 아니다", () => {
    notificationsQ = {
      ...base,
      isFetching: true,
      isLoading: true,
      isPending: true,
    };
    render();
    expect(failure()).toBeNull();
    expect(
      container.querySelector("[data-slot=loading-region]"),
    ).not.toBeNull();
  });
});
