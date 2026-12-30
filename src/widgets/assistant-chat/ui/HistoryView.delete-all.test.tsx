// [전체 지우기] 가 실패한 띠의 [다시 시도] 는 누를 때 보이던 대화까지만 지운다 — 전에는 "지금 있는 전부" 를 다시 지워,
// 실패한 뒤 시작한 대화까지 묻지 않고 지웠다(되살릴 수 없다). 실제 요청 · 확인창 · 스낵바로 본다
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
}));

const { apiClient } = await import("@/shared/api");
const { SnackbarProvider } = await import("@/shared/ds/snackbar");
const { HistoryView } = await import("./HistoryView");
const { useAssistantChat } = await import("@/features/assistant");

interface Row {
  id: string;
  lastTurnAt: string;
  turnCount?: number;
}
const ALL = "/v1/assistant/conversations";
const originalAdapter = apiClient.defaults.adapter;
let root: Root;
let container: HTMLDivElement;
/** 서버에 있는 대화 */
let rows: Row[];
/** 보낸 지우기 주소 */
let deletes: string[];
let failing: boolean;
/** 지우기가 실패하는 대화 · 404 를 주는 대화 · 못 받는 목록 쪽 */
let stuck: string | null;
let missing: string | null;
let brokenPage: number | null;
/** 서버는 지웠는데 응답만 끊긴다 */
let cut: boolean;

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

const fail = (config: InternalAxiosRequestConfig, status: number) =>
  new AxiosError("", "ERR", config, null, respond(config, null, status));

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  deletes = [];
  failing = true;
  stuck = missing = brokenPage = null;
  cut = false;
  // 두 쪽(20 + 5)
  rows = Array.from({ length: 25 }, (_, i) => ({
    id: `old-${i}`,
    lastTurnAt: `2026-12-30T10:00:${String(59 - i).padStart(2, "0")}`,
  }));
  apiClient.defaults.adapter = async (config) => {
    const url = new URL(config.url ?? "", "http://x");
    if (config.method === "delete") {
      deletes.push(url.pathname);
      const id = url.pathname.slice(ALL.length + 1);
      if (cut) {
        rows = [];
        throw new AxiosError("Network Error", "ERR_NETWORK", config, {});
      }
      if (failing || id === stuck) throw fail(config, 500);
      if (id === missing) {
        rows = rows.filter((r) => r.id !== id);
        throw fail(config, 404);
      }
      rows = id ? rows.filter((r) => r.id !== id) : [];
      return respond(config, null);
    }
    if (url.pathname !== ALL)
      return respond(config, {
        id: url.pathname.slice(ALL.length + 1),
        title: "",
        turns: [],
      });
    const page = Number(url.searchParams.get("page"));
    if (page === brokenPage) throw fail(config, 500);
    const size = Number(url.searchParams.get("size"));
    const sorted = [...rows].sort((a, b) =>
      b.lastTurnAt.localeCompare(a.lastTurnAt),
    );
    return respond(config, {
      content: sorted.slice(page * size, (page + 1) * size).map((r) => ({
        ...r,
        title: r.id,
        turnCount: r.turnCount ?? 1,
        closed: false,
      })),
      meta: { page, totalPages: Math.ceil(rows.length / size) },
    });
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

const settle = () => act(() => new Promise((r) => setTimeout(r, 50)));
const press = async (find: () => Element | null | undefined) => {
  await vi.waitFor(() => expect(find()).toBeTruthy());
  await act(async () => (find() as HTMLElement).click());
  await settle();
};
const strip = () =>
  document.querySelector("[data-state=open] [data-slot=snackbar-action]");
const said = () =>
  [
    ...document.querySelectorAll(
      "[data-state=open] [data-slot=snackbar-message]",
    ),
  ].map((e) => e.textContent);
const deleteAll = async () => {
  await press(() =>
    [...document.querySelectorAll("button")].find(
      (b) => b.textContent === "history.deleteAll",
    ),
  );
  await press(() => document.querySelector("[data-slot=alert-dialog-action]"));
};
/** 묻기는 실제 훅으로 — 답은 오지 않는다(답을 기다리는 중) */
let chat!: ReturnType<typeof useAssistantChat>;
function Chat() {
  const c = useAssistantChat({
    fetchImpl: (_url, init) =>
      new Promise<Response>((_, reject) =>
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("", "AbortError")),
        ),
      ),
  });
  useEffect(() => {
    chat = c;
  });
  return null;
}
const failOnce = async (before?: () => Promise<void>) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <SnackbarProvider>
          <Chat />
          <HistoryView
            mobile
            onOpen={() => {}}
            onNewChat={() => {}}
            onDeleted={() => {}}
          />
        </SnackbarProvider>
      </QueryClientProvider>,
    ),
  );
  await settle();
  await before?.();
  await deleteAll();
  await vi.waitFor(() => expect(strip()).not.toBeNull());
  expect(deletes).toEqual([ALL]);
  failing = cut = false;
  deletes = [];
};
const ids = () => rows.map((r) => r.id);

it.each([
  ["뒤에 시작한 대화", "2026-12-30T10:05:00"],
  ["같은 초에 시작한 대화", "2026-12-30T10:00:59"],
])("%s는 남기고 누를 때 있던 것은 모두 지운다", async (_, lastTurnAt) => {
  await failOnce();
  rows.push({ id: "new", lastTurnAt });
  await press(strip);
  await vi.waitFor(() => expect(ids()).toEqual(["new"]));
  expect(deletes).not.toContain(ALL);
  expect(deletes).not.toContain(`${ALL}/new`);
  expect(said()).toEqual(["history.deleted"]);
  expect(strip()).toBeNull();
});

it.each([
  ["보이던 대화", "old-3", "2026-12-30T10:05:00"],
  ["보이던 대화(같은 시각)", "old-3", "2026-12-30T10:00:56"],
  ["아직 안 받은 쪽의 대화", "old-23", "2026-12-30T10:05:00"],
])("이어 말한 %s는 남긴다", async (_, id, lastTurnAt) => {
  await failOnce();
  rows = rows.map((r) =>
    r.id === id ? { ...r, lastTurnAt, turnCount: 2 } : r,
  );
  await press(strip);
  await vi.waitFor(() => expect(ids()).toEqual([id]));
  expect(deletes).not.toContain(`${ALL}/${id}`);
});

it("남긴 대화가 없으면 전부 지웠다고 말한다", async () => {
  await failOnce();
  await press(strip);
  await vi.waitFor(() => expect(ids()).toEqual([]));
  await vi.waitFor(() => expect(said()).toEqual(["history.deletedAll"]));
});

// 답이 오기 전이면 서버의 마지막 시각 · 물음 수가 아직 그대로다
it.each([
  ["띠가 뜬 뒤 물은", true],
  ["띠가 뜨기 전에 물어 아직 기다리는", false],
])("%s 옛 대화는 답이 오기 전이라도 남긴다", async (_, after) => {
  const ask = async () => {
    await act(() => chat.open("old-3"));
    act(() => void chat.ask("이어서"));
  };
  await failOnce(after ? undefined : ask);
  if (after) await ask();
  await press(strip);
  await vi.waitFor(() => expect(ids()).toEqual(["old-3"]));
  expect(deletes).not.toContain(`${ALL}/old-3`);
  await vi.waitFor(() => expect(said()).toEqual(["history.deleted"]));
});

it("띠가 뜬 뒤 물은 옛 대화는 답을 기다리다 새 대화로 옮겨 가도 남긴다", async () => {
  await failOnce();
  await act(() => chat.open("old-3"));
  act(() => void chat.ask("이어서"));
  await act(async () => chat.newChat());
  await press(strip);
  await vi.waitFor(() => expect(ids()).toEqual(["old-3"]));
});

it("답을 기다리는 새 대화가 있으면 전부 지웠다고 말하지 않는다", async () => {
  await failOnce();
  act(() => void chat.ask("처음"));
  await press(strip);
  await vi.waitFor(() => expect(ids()).toEqual([]));
  await vi.waitFor(() => expect(said()).toEqual(["history.deleted"]));
});

it("서버는 지웠는데 응답만 끊겼으면 그 뒤 시작한 대화를 남긴다", async () => {
  cut = true;
  await failOnce();
  rows.push({ id: "new", lastTurnAt: "2026-12-30T10:05:00" });
  await press(strip);
  expect(deletes).toEqual([]);
  expect(ids()).toEqual(["new"]);
  expect(strip()).toBeNull();
});

it("목록을 끝까지 못 받으면 하나도 지우지 않고 실패로 알린다", async () => {
  await failOnce();
  brokenPage = 1;
  await press(strip);
  await vi.waitFor(() => expect(strip()).not.toBeNull());
  expect(deletes).toEqual([]);
});

it("일부만 못 지우면 실패로 알리고 목록은 남은 것만 보인다", async () => {
  await failOnce();
  stuck = "old-24";
  await press(strip);
  await vi.waitFor(() => expect(strip()).not.toBeNull());
  expect(ids()).toEqual(["old-24"]);
  await vi.waitFor(() =>
    expect(
      [...container.querySelectorAll("li")].map((li) =>
        li.textContent?.replace(/\u2060/g, ""),
      ),
    ).toEqual([expect.stringContaining("old-24")]),
  );
});

it("이미 없는 대화(404)는 지운 것으로 본다", async () => {
  await failOnce();
  missing = "old-2";
  await press(strip);
  await vi.waitFor(() => expect(ids()).toEqual([]));
  await settle();
  expect(strip()).toBeNull();
});

it("그 사이 전체 지우기가 성공했으면 지우기를 보내지 않는다", async () => {
  await failOnce();
  const old = strip() as HTMLElement;
  await deleteAll();
  expect(deletes).toEqual([ALL]);
  rows.push({ id: "new", lastTurnAt: "2026-12-30T10:05:00" });
  await act(async () => old.click());
  await settle();
  expect(deletes).toEqual([ALL]);
  expect(ids()).toEqual(["new"]);
});

it("다시 지우다 또 실패하면 띠가 다시 뜨고, 그 [다시 시도] 도 새 대화를 남긴다", async () => {
  await failOnce();
  failing = true;
  rows.push({ id: "new", lastTurnAt: "2026-12-30T10:05:00" });
  await press(strip);
  await vi.waitFor(() => expect(strip()).not.toBeNull());
  expect(ids()).toHaveLength(26);
  failing = false;
  await press(strip);
  await vi.waitFor(() => expect(ids()).toEqual(["new"]));
  expect(deletes).not.toContain(ALL);
});
