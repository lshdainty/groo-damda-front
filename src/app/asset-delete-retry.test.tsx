// 자산 삭제가 실패한 띠가 떠 있는 사이 그 자산을 쓰는 반복이 새로 생겼으면 [다시 시도] 는 바로 지우지 않고 확인창을 새 내용으로
// 다시 연다 — 전에는 확인창에 없던 반복까지 묻지 않고 멈췄다. 목록 · 상세 두 화면을 실제 요청 · 확인창 · 스낵바로 본다
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  MemoryRouter,
  Outlet,
  Route,
  Routes,
  useNavigate,
  type NavigateFunction,
} from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";
import { waitUntil } from "@/shared/lib/wait-until.test-utils";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
vi.mock("react-i18next", async (importOriginal) => {
  const t = (k: string) => k;
  return {
    ...(await importOriginal<typeof import("react-i18next")>()),
    useTranslation: () => ({ t, i18n: { language: "ko" } }),
  };
});
const { apiClient } = await import("@/shared/api");
const { SnackbarProvider } = await import("@/shared/ds/snackbar");
const { AccountManager } =
  await import("@/widgets/asset-full/ui/AccountManager");
const { AssetDetailPage } =
  await import("@/pages/asset-detail/ui/AssetDetailPage");
const { recurringTransactionApi } =
  await import("@/features/recurring-transaction");

const AT = "2026-12-30T10:00:00";
/** 시험마다 새 번호 — 지운 표시는 화면이 떠 있는 동안 남는다 */
let row = 100;
const base = () => ({ rowId: row, userRowId: 1, createAt: AT, modifyAt: AT });
const originalAdapter = apiClient.defaults.adapter;
let root: Root;
let container: HTMLDivElement;
/** 가짜 서버 — 이 자산을 쓰는 켜 둔 반복 */
let active: string[];
let refuseRecurrings: boolean;
let deletes: number;
let hold: Promise<void> | null;
let failing: boolean;
/** 이름마다 번호 하나 */
const ids: string[] = [];

const respond = (
  config: InternalAxiosRequestConfig,
  data: unknown,
  status = 200,
) =>
  ({
    data: { success: status === 200, code: "X", message: "", data },
    status,
    statusText: "",
    headers: { "content-type": "application/json" },
    config,
  }) as AxiosResponse;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  row++;
  active = [];
  refuseRecurrings = false;
  deletes = 0;
  hold = null;
  failing = true;
  window.matchMedia = ((query: string) => {
    const max = /max-width:\s*([\d.]+)px/.exec(query);
    const min = /min-width:\s*([\d.]+)px/.exec(query);
    return {
      matches: max
        ? 375 <= Number(max[1])
        : min
          ? 375 >= Number(min[1])
          : false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
    };
  }) as unknown as typeof window.matchMedia;
  apiClient.defaults.adapter = async (config) => {
    const url = config.url ?? "";
    if (config.method === "get") {
      if (/asset\/\d+\/recurring/.test(url) && refuseRecurrings)
        throw new AxiosError("", "ERR", config, {}, respond(config, null, 500));
      if (/asset\/\d+\/recurring/.test(url))
        return respond(config, {
          recurringTransactions: active.map((merchant) => ({
            ...base(),
            rowId:
              ids.indexOf(merchant) >= 0
                ? ids.indexOf(merchant)
                : ids.push(merchant) - 1,
            merchant,
          })),
        });
      if (/\/v1\/assets/.test(url))
        return respond(config, {
          assets: [
            {
              ...base(),
              assetName: "통장",
              assetType: "BANK_ACCOUNT",
              balance: 1000,
              cashBalance: 1000,
              holdingBalance: 0,
              currency: "KRW",
              exchangeRate: 1,
              isIncludedInTotal: "Y",
              isAmountHidden: "N",
              holdings: [],
            },
          ],
        });
      return respond(config, {});
    }
    if (config.method === "post") {
      await hold;
      active.push("새 구독");
      return respond(config, { rowId: 1 });
    }
    deletes++;
    if (failing)
      throw new AxiosError("", "ERR", config, {}, respond(config, null, 500));
    active = [];
    return respond(config, null);
  };
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  apiClient.defaults.adapter = originalAdapter;
});

const settle = () => act(() => new Promise((r) => setTimeout(r, 100)));
const strip = () =>
  document.querySelector("[data-state=open] [data-slot=snackbar-action]");
const press = async (find: () => Element | null | undefined) => {
  await waitUntil(() => !!find());
  expect(find()).toBeTruthy();
  await act(async () => (find() as HTMLElement).click());
  await settle();
};
const confirm = () => document.querySelector("[data-slot=alert-dialog-action]");
const dialog = () => document.querySelector("[role=alertdialog]");
const menu = (text: string) => () =>
  [...document.querySelectorAll("button,[role=menuitem]")]
    .filter(
      (b) => b.textContent === text || b.getAttribute("aria-label") === text,
    )
    .pop();
let go: NavigateFunction;
function Nav() {
  const navigate = useNavigate();
  useEffect(() => {
    go = navigate;
  }, [navigate]);
  return null;
}
const screens = {
  목록: {
    path: "/accounts",
    open: [
      () =>
        document.querySelector(
          "[data-slot=swipe-action][data-kind=destructive]",
        ),
    ],
  },
  상세: {
    path: "/desk/asset/:assetId",
    open: [menu("assetDetail.moreOf"), menu("delete")],
  },
};
const names = Object.keys(screens) as (keyof typeof screens)[];

/** 지우기를 눌러 실패 띠까지 */
const fail = async (name: keyof typeof screens) => {
  act(() =>
    root.render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <MemoryRouter
          initialEntries={[
            "/before",
            screens[name].path.replace(":assetId", `${row}`),
          ]}
        >
          <SnackbarProvider>
            <Nav />
            <Routes>
              <Route element={<Outlet context={{ mobile: true }} />}>
                <Route path="/accounts" element={<AccountManager mobile />} />
                <Route
                  path="/desk/asset/:assetId"
                  element={<AssetDetailPage />}
                />
                <Route path="*" element={<p>다른 화면</p>} />
              </Route>
            </Routes>
          </SnackbarProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  );
  await settle();
  for (const step of screens[name].open) await press(step);
  await press(confirm);
  await waitUntil(() => strip() !== null);
  expect(strip()).not.toBeNull();
  expect(deletes).toBe(1);
  failing = false;
};

it.each(names)(
  "%s — 달라진 것이 없으면 묻지 않고 바로 지운다",
  async (name) => {
    active = ["구독"];
    await fail(name);
    await press(strip);
    await waitUntil(() => deletes === 2);
    expect(deletes).toBe(2);
    expect(active).toEqual([]);
    expect(dialog()).toBeNull();
  },
);

it.each(names)(
  "%s — 새 반복이 생겼으면 지우지 않고 확인창을 새 내용으로 다시 연다",
  async (name) => {
    await fail(name);
    active = ["새 구독"];
    await press(strip);
    expect(deletes).toBe(1);
    expect(active).toEqual(["새 구독"]);
    await waitUntil(
      () => !!dialog()?.textContent?.includes("assetDelete.stop"),
    );
    expect(dialog()?.textContent).toContain("assetDelete.stop");
    expect(strip()).toBeNull();
    // 새 내용을 보고 누르면 지운다
    await press(confirm);
    await waitUntil(() => deletes === 2 && dialog() === null);
    expect(deletes).toBe(2);
    expect(dialog()).toBeNull();
  },
);

it.each(names)("%s — 보인 반복이 줄었으면 바로 지운다", async (name) => {
  active = ["구독", "보험"];
  await fail(name);
  active = ["보험"];
  await press(strip);
  await waitUntil(() => deletes === 2);
  expect(deletes).toBe(2);
});

it.each(names)(
  "%s — 지금 반복을 받지 못하면 지우지 않고 실패로 알린다",
  async (name) => {
    await fail(name);
    refuseRecurrings = true;
    await press(strip);
    await waitUntil(() => strip() !== null);
    expect(strip()).not.toBeNull();
    expect(deletes).toBe(1);
  },
);

it.each(names)("%s — 반복을 만드는 중이면 끝난 뒤에 본다", async (name) => {
  await fail(name);
  let done!: () => void;
  hold = new Promise((r) => (done = r));
  const making = recurringTransactionApi.createRecurring({} as never);
  await press(strip);
  done();
  await making;
  await settle();
  expect(deletes).toBe(1);
  expect(active).toEqual(["새 구독"]);
});

it.each(names)(
  "%s — 화면을 떠났고 새 반복이 생겼으면 지우지 않고 지우지 못했다고만 알린다",
  async (name) => {
    await fail(name);
    await act(async () => void go("/elsewhere"));
    active = ["새 구독"];
    await press(strip);
    await waitUntil(
      () =>
        !!document.body.textContent?.includes("deleteConfirm.failedNoRetry"),
    );
    expect(deletes).toBe(1);
    expect(dialog()).toBeNull();
    expect(document.body.textContent).toContain("deleteConfirm.failedNoRetry");
    expect(strip()).toBeNull();
  },
);
