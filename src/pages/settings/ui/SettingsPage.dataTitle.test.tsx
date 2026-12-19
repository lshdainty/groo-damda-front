// 데이터 화면 머리 제목이 탭을 따라간다 — QA 5차 관찰(2026-12-20): 375 에서 가져오기 탭을 볼 때도 상단 바 제목이 "데이터 내보내기" 였다.
// 가져오기 탭이면 폰 상단 바 · 넓은 화면 제목 줄 · 문서 제목이 "데이터 가져오기"(sections.data.importLabel), 내보내기 탭 · 다른 구역은 그대로.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
  Trans: ({ children }: { children?: unknown }) => children ?? null,
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

const stub = (name: string) => (props: { addRequest?: number }) => (
  <div data-stub={name} data-add={props.addRequest ?? 0} />
);
vi.mock("@/shared/ds/snackbar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/ds/snackbar")>()),
  useSnackbar: () => ({ show: () => {}, dismiss: () => {} }),
}));
vi.mock("@/widgets/category-manage", () => ({
  CategoryManager: stub("categories"),
}));
vi.mock("@/widgets/budget-manage", () => ({ BudgetManager: stub("budget") }));
vi.mock("@/widgets/preset-manage", () => ({ PresetManager: stub("presets") }));
vi.mock("@/widgets/recurring-manage", () => ({
  RecurringManager: stub("recurring"),
}));
vi.mock("@/widgets/calendar-manage", () => ({
  CalendarLabelsSection: stub("calendar-labels"),
  CalendarShareSection: stub("calendar-share"),
  TodoTagManager: stub("todo-tags"),
}));
vi.mock("@/widgets/memo-manage", () => ({ MemoTagManager: stub("memo-tags") }));
vi.mock("@/widgets/notification-manage", () => ({
  NotificationsManager: stub("notifications"),
}));
// 데이터 화면 — 탭을 바꾸는 단추 둘(실제 본문은 DataExportSection.test 몫)
vi.mock("@/widgets/data-transfer", () => ({
  DataExportSection: (props: {
    mode?: string;
    onModeChange?: (m: "export" | "import") => void;
  }) => (
    <div data-stub="data" data-mode={props.mode}>
      <button type="button" onClick={() => props.onModeChange?.("import")}>
        tab-import
      </button>
      <button type="button" onClick={() => props.onModeChange?.("export")}>
        tab-export
      </button>
    </div>
  ),
}));
vi.mock("@/widgets/account-settings", () => ({
  AccountSection: stub("account"),
  AppearanceSection: stub("appearance"),
  DevicesSection: stub("devices"),
  HideAmountsSection: stub("hide-amounts"),
  SubscriptionSection: stub("subscription"),
}));
vi.mock("@/widgets/asset-full", () => ({
  AccountManager: stub("accounts"),
  SavingGoalManager: stub("goals"),
}));
vi.mock("@/features/user", () => ({
  useCurrentUser: () => ({ data: undefined }),
  WithdrawDialog: () => null,
}));
vi.mock("@/features/auth", () => ({ useAuth: () => ({ logout: () => {} }) }));
vi.mock("@/features/subscription/ui/SecuritiesLinkDialog", () => ({
  SecuritiesLinkDialog: () => null,
}));
vi.mock("@/features/subscription/model/useSubscription", () => ({
  useMyFeatures: () => ({ data: undefined }),
  useMySubscription: () => ({ data: undefined }),
}));
vi.mock("@/features/oauth-link", () => ({
  oauthLinkApi: {},
  useOAuthProviders: () => ({ data: undefined }),
  useUnlinkOAuth: () => ({ mutate: () => {} }),
}));
// 실제 목록 조회는 하지 않는다(머리 "추가" 의 빈 화면 조건은 SettingsSubpageMobile 몫)
vi.mock("@/features/expense", () => ({ useExpenseTemplates: () => ({}) }));
vi.mock("@/features/recurring-transaction", () => ({
  useRecurringTransactions: () => ({}),
}));

const titleFocus = vi.hoisted(() => ({ calls: 0 }));
vi.mock("@/shared/ds/top-navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/ds/top-navigation")>()),
  focusScreenTitle: () => {
    titleFocus.calls += 1;
  },
}));

const { SettingsPage } = await import("./SettingsPage");
const { TopNavigationProvider } = await import("@/shared/ds/top-navigation");

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  window.history.replaceState({ idx: 0 }, "", "/");
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function mount(path: string, mobile: boolean) {
  const router = createMemoryRouter(
    [
      {
        element: <Outlet context={{ onAddTx: () => {}, mobile }} />,
        children: [{ path: "/desk/settings", element: <SettingsPage /> }],
      },
    ],
    { initialEntries: [path] },
  );
  act(() =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <TopNavigationProvider product="그루 담다">
          <RouterProvider router={router} />
        </TopNavigationProvider>
      </QueryClientProvider>,
    ),
  );
  return router;
}

const press = (text: string) => {
  const el = [...container.querySelectorAll("button")].find(
    (b) => b.textContent === text,
  );
  if (!el) throw new Error(`버튼 없음: ${text}`);
  act(() => el.click());
};
const topTitle = () =>
  container.querySelector("[data-slot=top-navigation-title]")?.textContent ??
  container.querySelector("h1")?.textContent;
const pageHead = () => container.querySelector("h1")?.textContent;

describe("데이터 화면 — 머리 제목이 탭을 따라간다", () => {
  it("폰 — 내보내기 탭은 '데이터 내보내기', 가져오기 탭은 '데이터 가져오기'(상단 바 · 문서 제목), 되돌리면 다시 내보내기", () => {
    mount("/desk/settings?section=data", true);
    expect(topTitle()).toBe("sections.data.label");
    expect(document.title).toBe("sections.data.label - 그루 담다");
    press("tab-import");
    expect(topTitle()).toBe("sections.data.importLabel");
    expect(document.title).toBe("sections.data.importLabel - 그루 담다");
    expect(
      container.querySelector("[data-stub=data]")?.getAttribute("data-mode"),
    ).toBe("import");
    press("tab-export");
    expect(topTitle()).toBe("sections.data.label");
  });

  it("넓은 화면 — 제목 줄(제목 · 설명)도 탭을 따라간다", () => {
    mount("/desk/settings?section=data", false);
    expect(pageHead()).toBe("sections.data.label");
    expect(container.textContent).toContain("sections.data.desc");
    press("tab-import");
    expect(pageHead()).toBe("sections.data.importLabel");
    expect(container.textContent).toContain("sections.data.importDesc");
    expect(container.textContent).not.toContain("sections.data.desc");
  });

  it("다른 구역으로 갔다 오면 내보내기 탭부터 — 제목도 내보내기", () => {
    const router = mount("/desk/settings?section=data", true);
    press("tab-import");
    act(() => {
      void router.navigate("/desk/settings?section=account");
    });
    expect(topTitle()).toBe("sections.account.label");
    act(() => {
      void router.navigate("/desk/settings?section=data");
    });
    expect(topTitle()).toBe("sections.data.label");
    expect(
      container.querySelector("[data-stub=data]")?.getAttribute("data-mode"),
    ).toBe("export");
  });
});
