// 다른 탭에서 로그아웃하고 다른 계정으로 들어온 뒤, 이 탭에 남은 띠의 [다시 시도]가 앞 사람의 글을 그 계정에 저장하지 않는다
// (디자인시스템 추가 판정 2026-12-31). 쿠키는 탭이 함께 쓰므로 이 탭이 보내는 요청은 새로 들어온 계정의 것이 된다.
// 같은 탭의 로그아웃 · 401 은 페이지를 통째로 새로 열어 띠가 남지 않는다
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AxiosError, type AxiosResponse } from "axios";
import type { MemoFormValues } from "@/entities/memo";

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

const { apiClient, beginLogin, setAuthenticated, AUTH_STEP } =
  await import("@/shared/api");
const { SnackbarProvider, useSnackbar } = await import("@/shared/ds/snackbar");
const { SaveFailCallout } = await import("@/shared/ui/groo/save-fail-callout");
const { AccountChangeGuard } = await import("./providers");
const { useMemoScreen } = await import("@/pages/memo/model/use-memo-screen");
const { authApi } = await import("@/features/auth/api/authApi");

const originalAdapter = apiClient.defaults.adapter;
/** 쿠키의 주인 — 탭이 함께 쓴다 */
let cookieOwner: number;
/** 서버에 닿은 쓰기 — 누구의 이름으로 닿았나 */
let writes: string[];
let failWrites: boolean;
let checkFails: boolean;
let reads: string[];
/** 있으면 쓰기의 답이 이것을 기다린다 */
let gate: Promise<void> | null;
let snackbar: ReturnType<typeof useSnackbar>;
let root: Root;
let container: HTMLDivElement;
let screen: ReturnType<typeof useMemoScreen>;

/** 다른 탭이 localStorage 를 바꾼다 — 이 탭에는 storage 이벤트로만 온다 */
const otherTab = (change: () => void) => {
  const before = { ...localStorage };
  change();
  const after = { ...localStorage };
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)]))
    if (before[key] !== after[key])
      window.dispatchEvent(
        new StorageEvent("storage", {
          key,
          oldValue: before[key] ?? null,
          newValue: after[key] ?? null,
          storageArea: localStorage,
        }),
      );
};
const logoutElsewhere = () =>
  otherTab(() => localStorage.removeItem("authenticated"));
const loginElsewhere = (rowId: number) => {
  cookieOwner = rowId;
  otherTab(() => {
    localStorage.setItem("authenticated", "true");
    localStorage.setItem("login-mark", `other-tab-${rowId}-${Math.random()}`);
  });
};

beforeEach(async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  cookieOwner = 1;
  writes = [];
  failWrites = false;
  checkFails = false;
  reads = [];
  gate = null;
  apiClient.defaults.adapter = async (config) => {
    const ok = (data: unknown, status = 200) =>
      ({
        data: { success: status === 200, code: "X", message: "", data },
        status,
        statusText: "",
        headers: { "content-type": "application/json" },
        config,
      }) as AxiosResponse;
    const url = config.url ?? "";
    if (url.includes("/auth/check") && checkFails)
      throw new AxiosError("", "ERR", config, null, ok(null, 503));
    if (url.includes("/auth/check")) return ok({ rowId: cookieOwner });
    if (config.method === "get") {
      reads.push(url);
      await gate;
      return ok({ memos: [], tags: [] });
    }
    writes.push(`${cookieOwner} ${config.method} ${url}`);
    const failed = failWrites;
    await gate;
    if (failed) throw new AxiosError("", "ERR", config, null, ok(null, 500));
    return ok({ rowId: 9, isPinned: false });
  };
  setAuthenticated();
  await authApi.loginCheck();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  apiClient.defaults.adapter = originalAdapter;
});

const settle = () => act(() => new Promise((r) => setTimeout(r, 30)));
const strip = () =>
  document.querySelector<HTMLElement>(
    "[data-slot=snackbar][data-state=open] [data-slot=snackbar-action]",
  );

const Screen = () => {
  const memo = useMemoScreen();
  const api = useSnackbar();
  useEffect(() => {
    screen = memo;
    snackbar = api;
  });
  return null;
};
const band = () =>
  document.querySelector("[data-slot=snackbar][data-state=open]")?.textContent;
const mount = async () => {
  act(() =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <SnackbarProvider>
          <AccountChangeGuard />
          <MemoryRouter>
            <Screen />
          </MemoryRouter>
        </SnackbarProvider>
      </QueryClientProvider>,
    ),
  );
  await settle();
};
/** 메모를 저장하다 폼을 닫았고, 실패해 [다시 시도] 띠가 떴다 */
const failedMemo = async () => {
  await mount();
  failWrites = true;
  await act(async () => {
    const saving = screen.save(
      { title: "", content: "앞 사람의 글" } as MemoFormValues,
      undefined,
      false,
      false,
    );
    screen.closeEditor();
    await saving;
  });
  await vi.waitFor(() => expect(strip()).not.toBeNull());
  failWrites = false;
  writes = [];
};

describe("띠", () => {
  it("다른 탭에서 로그아웃하면 [다시 시도] 띠가 사라진다", async () => {
    await failedMemo();
    act(logoutElsewhere);
    await settle();
    expect(strip()).toBeNull();
  });

  it("띠를 누르는 순간과 겹쳐도 앞 사람의 글이 새 계정에 저장되지 않는다", async () => {
    await failedMemo();
    const button = strip()!;
    act(() => {
      logoutElsewhere();
      loginElsewhere(2);
      button.click();
    });
    await settle();
    expect(writes).toEqual([]);
  });

  it("액션 없는 띠 — 로그아웃과 같은 사람의 로그인에는 두고, 다른 사람이면 버린다", async () => {
    await mount();
    act(() => snackbar.show({ message: "저장했어요." }));
    await settle();
    act(logoutElsewhere);
    act(() => loginElsewhere(1));
    await settle();
    expect(band()).toContain("저장했어요.");
    act(() => loginElsewhere(2));
    await settle();
    expect(band()).toBeUndefined();
  });

  it.each([true, false])(
    "바뀌기 전에 떠난 저장이 늦게 끝나도 띠를 띄우지 않는다(실패 %s)",
    async (fails) => {
      await mount();
      failWrites = fails;
      let open = () => {};
      gate = new Promise((r) => (open = r));
      const told = vi.fn(() => snackbar.show({ message: "앞 사람의 일" }));
      void apiClient.post("/v1/memo", {}).then(told, told);
      await settle();
      expect(writes).toHaveLength(1);
      // 다른 탭의 알림이 오기 전에 답이 먼저 와도 같다
      cookieOwner = 2;
      localStorage.setItem("login-mark", "other");
      await act(async () => open());
      await settle();
      expect(told).toHaveBeenCalledTimes(1);
      expect(band()).toBeUndefined();
    },
  );

  it("같은 사람이면 늦은 답을 그대로 받는다 — 반대편", async () => {
    await mount();
    const told = vi.fn();
    let open = () => {};
    gate = new Promise((r) => (open = r));
    void apiClient.post("/v1/memo", {}).then(told);
    await settle();
    act(() => loginElsewhere(1));
    await act(async () => open());
    await settle();
    expect(told).toHaveBeenCalledTimes(1);
  });

  it("그대로 두면 [다시 시도] 가 저장한다 — 반대편", async () => {
    await failedMemo();
    act(() => strip()!.click());
    await settle();
    expect(writes).toEqual(["1 post /v1/memo"]);
  });
});

it("인가 코드 교환을 보낼 때는 이미 '로그인 중' 표식이 있고, 거절되면 걷힌다", async () => {
  const { useAuth } = await import("@/features/auth/model/useAuth");
  let auth!: ReturnType<typeof useAuth>;
  const Login = () => {
    const value = useAuth();
    useEffect(() => {
      auth = value;
    });
    return null;
  };
  act(() => root.render(<Login />));
  const marks: (string | null)[] = [];
  const exchange = vi
    .spyOn(authApi, "exchangeCode")
    .mockImplementation(async () => {
      marks.push(localStorage.getItem("login-mark"));
      throw new Error("거절");
    });
  await act(async () => {
    await auth.exchangeCode({ code: "c", codeVerifier: "v", redirectUri: "/" });
  });
  exchange.mockRestore();
  expect(marks[0]).toMatch(/^pending:/);
  expect(localStorage.getItem("login-mark")).not.toMatch(/^pending:/);
});

it("막힌 저장 — 폼 맨 위 Callout 이 까닭을 말하고, 다시 시도하라는 폼의 글은 쓰지 않는다", async () => {
  await mount();
  act(() =>
    root.render(<SaveFailCallout>잠시 뒤 다시 시도해주세요.</SaveFailCallout>),
  );
  const callout = () => document.querySelector("[role=alert]")!.textContent;
  expect(callout()).toBe("잠시 뒤 다시 시도해주세요.");
  await act(async () => {
    loginElsewhere(2);
    await apiClient.post("/v1/memo", {}).catch(() => {});
  });
  expect(callout()).toContain("accountChanged.title");
  expect(callout()).toContain("accountChanged.description");
  expect(callout()).not.toContain("잠시 뒤");
});

it("저장 폼의 실패 Callout 은 모두 SaveFailCallout 이다", () => {
  const files = import.meta.glob("../**/*.tsx", {
    query: "?raw",
    import: "default",
    eager: true,
  }) as Record<string, string>;
  const raw = Object.keys(files).filter(
    (f) =>
      !/test|shared\/ds|save-fail-callout/.test(f) &&
      /<Callout\s+tone="critical"\s+role="alert"/.test(files[f]!),
  );
  expect(raw).toEqual([]);
});

describe("이 탭이 보내는 쓰기", () => {
  const post = () => apiClient.post("/v1/memo", {});

  it("다른 탭에서 다른 계정으로 들어왔으면 보내지 않고 실패한다", async () => {
    loginElsewhere(2);
    await expect(post()).rejects.toThrow();
    // 다시 해도 같다
    await expect(post()).rejects.toThrow();
    expect(writes).toEqual([]);
  });

  it("로그인하는 중에도 쓰기마다 계정을 확인한다 — 쿠키는 교환의 답과 함께 먼저 바뀐다", async () => {
    otherTab(beginLogin);
    await post();
    expect(writes).toEqual(["1 post /v1/memo"]);
    cookieOwner = 2;
    await expect(post()).rejects.toThrow();
    expect(writes).toHaveLength(1);
  });

  it("여러 건을 이어 보내던 중에 바뀌면 나머지는 보내지 않는다", async () => {
    await post();
    loginElsewhere(2);
    await expect(post()).rejects.toThrow();
    await expect(post()).rejects.toThrow();
    expect(writes).toEqual(["1 post /v1/memo"]);
  });

  it("같은 계정으로 다시 들어왔으면 그대로 보낸다", async () => {
    loginElsewhere(1);
    await post();
    expect(writes).toEqual(["1 post /v1/memo"]);
  });

  it("다른 탭의 알림이 오지 않아도 막고, 막힌 뒤에는 계정을 묻지 못해도 막는다", async () => {
    cookieOwner = 2;
    localStorage.setItem("login-mark", "other");
    await expect(post()).rejects.toThrow();
    checkFails = true;
    await expect(post()).rejects.toThrow();
    await expect(apiClient.get("/v1/memos")).rejects.toThrow();
    expect(writes).toEqual([]);
    expect(reads).toEqual([]);
  });

  it("받는 요청도 보내지 않고, 바뀌기 전에 떠난 것의 답도 버린다", async () => {
    let open = () => {};
    gate = new Promise((r) => (open = r));
    const late = apiClient.get("/v1/memos");
    await vi.waitFor(() => expect(reads).toHaveLength(1));
    loginElsewhere(2);
    open();
    await expect(late).rejects.toThrow();
    await expect(apiClient.get("/v1/memos")).rejects.toThrow();
    await expect(authApi.loginCheck()).rejects.toThrow();
    expect(reads).toHaveLength(1);
  });

  it("로그인 · 로그아웃 단계 자신은 막지 않는다", async () => {
    loginElsewhere(2);
    await apiClient.post("/v1/auth/logout", undefined, AUTH_STEP);
    expect(writes).toEqual(["2 post /v1/auth/logout"]);
  });

  it("이 탭이 새로 로그인하면 그 계정으로 보낸다", async () => {
    loginElsewhere(2);
    cookieOwner = 3;
    setAuthenticated();
    await authApi.loginCheck();
    await post();
    expect(writes).toEqual(["3 post /v1/memo"]);
  });
});
