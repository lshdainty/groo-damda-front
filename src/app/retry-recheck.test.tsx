// 확인창이 "종목 N개 · 메모 N건" 처럼 함께 잃는 수를 말했는데, 삭제가 실패한 띠가 떠 있는 사이 그 수가 늘었으면
// [다시 시도] 는 바로 지우지 않고 새 수로 다시 묻는다. 그대로거나 줄었으면 바로 지운다(디자인시스템 판정).
import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";
import type { WatchGroup } from "@/features/stock/api/stockApi";
import type { MemoFormValues } from "@/entities/memo";
import type { TodoFormValues } from "@/entities/todo";
import { useIsMounted } from "@/shared/lib/use-is-mounted";
import { waitUntil } from "@/shared/lib/wait-until.test-utils";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
vi.mock("react-i18next", async (importOriginal) => {
  const t = (k: string, o?: { count?: number }) =>
    o?.count == null ? k : `${k}:${o.count}`;
  return {
    ...(await importOriginal<typeof import("react-i18next")>()),
    useTranslation: () => ({ t, i18n: { language: "ko" } }),
  };
});

const { apiClient } = await import("@/shared/api");
const { SnackbarProvider } = await import("@/shared/ds/snackbar");
const { WatchGroupDeleteConfirm } =
  await import("@/features/stock/ui/phone/watch-groups");
const { stockApi } = await import("@/features/stock/api/stockApi");
const { memoApi } = await import("@/features/memo");
const { todoApi } = await import("@/features/todo");
const { TodoTagManager } =
  await import("@/widgets/calendar-manage/ui/TodoTagManager");
const { MemoTagManager } =
  await import("@/widgets/memo-manage/ui/MemoTagManager");

const originalAdapter = apiClient.defaults.adapter;
let row = 7000;
/** 함께 잃는 것의 번호 — 관심 그룹은 종목, 태그는 개수만 쓴다 */
let items: number[];
let failing: boolean;
let failingReads: boolean;
let hold: Promise<void> | null;
let deletes: number;
let root: Root;
let container: HTMLDivElement;

const group = (): WatchGroup => ({
  rowId: row,
  groupName: "그룹",
  sortOrder: 0,
  items: items.map((rowId) => ({ rowId })) as WatchGroup["items"],
});

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  row++;
  items = [1, 2];
  failing = true;
  failingReads = false;
  hold = null;
  deletes = 0;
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
  apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const url = config.url ?? "";
    let status = 200;
    let data: unknown = {};
    if (config.method === "get") {
      if (failingReads) status = 500;
      data = url.includes("stock-watch")
        ? [group()]
        : {
            tags: [
              {
                rowId: row,
                tagName: "여행",
                color: null,
                usageCount: items.length,
              },
            ],
          };
    } else if (config.method === "delete") {
      deletes++;
      if (failing) status = 500;
    } else await hold;
    const response = {
      status,
      statusText: "",
      config,
      headers: {},
      data: { success: status === 200, code: "X", message: "", data },
    } as AxiosResponse;
    if (status !== 200)
      throw new AxiosError("x", undefined, config, null, response);
    return response;
  };
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  apiClient.defaults.adapter = originalAdapter;
});

const settle = () => act(() => new Promise((r) => setTimeout(r, 50)));
const until = async (ok: () => boolean) =>
  expect(await waitUntil(ok, { timeout: 3000 })).toBe(true);
const strip = () =>
  document.querySelector("[data-state=open] [data-slot=snackbar-action]");
const dialog = () =>
  document.querySelector("[role=alertdialog][data-state=open]");
const press = async (find: () => Element | null | undefined) => {
  await until(() => find() != null);
  await act(async () => (find() as HTMLElement).click());
  await settle();
};
const confirm = () => document.querySelector("[data-slot=alert-dialog-action]");
const swipeDelete = () =>
  document.querySelector("[data-slot=swipe-action][data-kind=destructive]");

/** 증권 화면처럼 지울 그룹을 들고 확인창을 여닫는다 */
function GroupHost({ first }: { first: WatchGroup }) {
  const [deleting, setDeleting] = useState<WatchGroup | null>(first);
  const isMounted = useIsMounted();
  return deleting ? (
    <WatchGroupDeleteConfirm
      group={deleting}
      onClose={() => setDeleting(null)}
      onAskAgain={(g) => {
        if (!isMounted()) return false;
        setDeleting(g);
        return true;
      }}
    />
  ) : null;
}

const show = (node: ReactNode) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return (away = false) =>
    act(() =>
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={client}>
            <SnackbarProvider>{away ? null : node}</SnackbarProvider>
          </QueryClientProvider>
        </MemoryRouter>,
      ),
    );
};

describe.each([
  {
    name: "관심 그룹",
    node: () => <GroupHost first={group()} />,
    open: [],
    message: "watch.groupDeleteConfirm",
    left: "watch.groupDeleteFailNoRetry",
    failed: "watch.groupDeleteFail",
    write: () => stockApi.addWatchItem(row, "S3"),
  },
  {
    name: "메모 태그",
    node: () => <MemoTagManager mobile />,
    open: [swipeDelete],
    message: "tags.deleteMessage",
    left: "tags.deleteFailedNoRetry",
    failed: "tags.deleteFailed",
    write: () => memoApi.createMemo({ tag: "여행" } as MemoFormValues),
  },
  {
    name: "할 일 태그",
    node: () => <TodoTagManager mobile />,
    open: [swipeDelete],
    message: "tags.deleteMessage",
    left: "tags.deleteFailedNoRetry",
    failed: "tags.deleteFailed",
    write: () => todoApi.createTodo({ category: "여행" } as TodoFormValues),
  },
])("$name", ({ name, node, open, message, left, failed, write }) => {
  /** 삭제가 실패해 띠가 뜬 데까지 — 돌려주는 것은 화면을 다시 그리는 함수(true 면 화면을 떠난다) */
  const fail = async () => {
    const render = show(node());
    render();
    for (const step of open) await press(step);
    await until(() => dialog() !== null);
    expect(dialog()!.textContent).toContain(`${message}:2`);
    await press(confirm);
    await until(() => strip() !== null && dialog() === null);
    expect(deletes).toBe(1);
    failing = false;
    return render;
  };

  it.each([[[1, 2]], [[2]]])("%j 면 바로 지운다", async (now) => {
    await fail();
    items = now;
    await press(strip);
    await until(() => deletes === 2);
    expect(dialog()).toBeNull();
  });

  it("늘었으면 새 수로 다시 묻고, 확인하면 지운다", async () => {
    await fail();
    items = [1, 2, 3];
    await press(strip);
    await until(() => dialog() !== null);
    expect(dialog()!.textContent).toContain(`${message}:3`);
    expect(deletes).toBe(1);
    await press(confirm);
    await until(() => deletes === 2 && dialog() === null);
    expect(strip()).toBeNull();
  });

  it.runIf(name === "관심 그룹")(
    "개수가 같아도 없던 종목이 있으면 다시 묻는다",
    async () => {
      await fail();
      items = [1, 3];
      await press(strip);
      await until(() => dialog() !== null);
      expect(deletes).toBe(1);
    },
  );

  it("늘리는 저장이 도는 중이면 끝난 뒤에 본다", async () => {
    await fail();
    let release!: () => void;
    hold = new Promise((r) => (release = r));
    const writing = write();
    await press(strip);
    expect(deletes).toBe(1);
    expect(dialog()).toBeNull();
    items = [1, 2, 3];
    release();
    await act(async () => void (await writing));
    await until(() => dialog() !== null);
    expect(deletes).toBe(1);
  });

  it("지금 값을 못 받으면 지우지 않고 띠가 다시 뜬다", async () => {
    await fail();
    failingReads = true;
    await press(strip);
    await until(() => strip() !== null);
    expect(document.body.textContent).toContain(failed);
    expect(deletes).toBe(1);
  });

  it("화면을 떠났고 늘었으면 지우지 못했다고만 알린다", async () => {
    const render = await fail();
    render(true);
    items = [1, 2, 3];
    await press(strip);
    await until(() => document.body.textContent!.includes(left));
    expect(strip()).toBeNull();
    expect(dialog()).toBeNull();
    expect(deletes).toBe(1);
  });
});
