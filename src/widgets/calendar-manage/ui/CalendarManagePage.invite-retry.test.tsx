// 초대 코드 새로 만들기 · 공유 끄기가 실패한 띠가 떠 있는 사이 코드가 바뀌었으면 [다시 시도] 는 보내지 않는다 — 전에는 그 뒤
// 새로 만들어 나눠 준 코드를 묻지 않고 무효로 만들었다. 실제 요청 · 스낵바로 본다
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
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
vi.mock("react-i18next", async (importOriginal) => {
  const t = (k: string) => k;
  return {
    ...(await importOriginal<typeof import("react-i18next")>()),
    useTranslation: () => ({ t, i18n: { language: "ko" } }),
  };
});
const { apiClient } = await import("@/shared/api");
const { SnackbarProvider } = await import("@/shared/ds/snackbar");
const { CalendarManagePage } = await import("./CalendarManagePage");
const { userCalendarApi } =
  await import("@/features/user-calendar/api/userCalendarApi");

const AT = "2026-12-30T10:00:00";
const base = { rowId: 7, userRowId: 1, createAt: AT, modifyAt: AT };
const originalAdapter = apiClient.defaults.adapter;
let root: Root;
let container: HTMLDivElement;
/** 가짜 서버의 초대 코드 */
let code: string | null;
let nextCode: number;
let failing: boolean;
/** 캘린더 목록을 받지 못한다 */
let refuseList: boolean;
let removed: boolean;
let hold: Promise<void> | null;
let writes: number;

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
  code = "OLD";
  nextCode = 1;
  failing = true;
  refuseList = removed = false;
  hold = null;
  writes = 0;
  apiClient.defaults.adapter = async (config) => {
    const url = config.url ?? "";
    if (config.method === "get") {
      if (/member/.test(url)) return respond(config, { members: [] });
      if (/calendars/.test(url) && refuseList)
        throw new AxiosError("", "ERR", config, {}, respond(config, null, 500));
      if (/calendars/.test(url) && removed)
        return respond(config, { calendars: [] });
      if (/calendars/.test(url))
        return respond(config, {
          calendars: [
            {
              ...base,
              calendarName: "가족",
              color: "#000000",
              isDefault: false,
              isVisible: true,
              sortOrder: 1,
              isShared: true,
              isOwner: true,
              myRole: "OWNER",
              inviteCode: code,
              memberCount: 2,
              ownerRowId: 1,
              ownerName: "나",
            },
          ],
        });
      return respond(config, {});
    }
    writes++;
    await hold;
    if (failing)
      throw new AxiosError("", "ERR", config, {}, respond(config, null, 500));
    if (/regenerate/.test(url)) {
      code = `NEW${nextCode++}`;
      return respond(config, { inviteCode: code });
    }
    if (/invite-code/.test(url)) code = null;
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
  await vi.waitFor(() => expect(find()).toBeTruthy());
  await act(async () => (find() as HTMLElement).click());
  await settle();
};
const button = (text: string) => () =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === text);
const mount = async (node: ReactNode) => {
  act(() =>
    root.render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <MemoryRouter>
          <SnackbarProvider>{node}</SnackbarProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  );
  await settle();
};

const REGEN = "shareSection.regenCode";
const STOP = "shareSection.stopSharing";
const ACTIONS = [REGEN, STOP];
/** 눌러 실패 띠까지 */
const fail = async (name: string) => {
  await mount(<CalendarManagePage mobile calendarId={7} />);
  await press(button(name));
  await vi.waitFor(() => expect(strip()).not.toBeNull());
  failing = false;
  writes = 0;
};

it.each(ACTIONS)("%s — 코드가 그대로면 다시 보낸다", async (name) => {
  await fail(name);
  await press(strip);
  expect(writes).toBe(1);
  expect(code).toBe(name === REGEN ? "NEW1" : null);
});

it.each(ACTIONS)(
  "%s — 그 뒤 새로 만든 초대 코드는 무효로 만들지 않고 화면만 맞춘다",
  async (name) => {
    await fail(name);
    await userCalendarApi.regenerateInviteCode(7);
    await press(strip);
    expect(code).toBe("NEW1");
    expect(writes).toBe(1);
    expect(strip()).toBeNull();
    expect(container.textContent).toContain("NEW1");
  },
);

it.each(ACTIONS)("%s — 이미 공유를 껐으면 보내지 않는다", async (name) => {
  await fail(name);
  await userCalendarApi.stopSharing(7);
  await press(strip);
  expect(code).toBeNull();
  expect(writes).toBe(1);
  expect(strip()).toBeNull();
  expect(button(STOP)()).toBeUndefined();
});

it("처음 만들기도 같다 — 그 뒤 만든 코드를 바꾸지 않는다", async () => {
  code = null;
  await fail("shareSection.createCode");
  await userCalendarApi.regenerateInviteCode(7);
  await press(strip);
  expect(code).toBe("NEW1");
});

it.each(ACTIONS)("%s — 캘린더가 없어졌으면 보내지 않는다", async (name) => {
  await fail(name);
  removed = true;
  await press(strip);
  expect(writes).toBe(0);
});

it.each(ACTIONS)(
  "%s — 지금 코드를 받지 못하면 보내지 않고 실패로 알린다",
  async (name) => {
    await fail(name);
    refuseList = true;
    await press(strip);
    await vi.waitFor(() => expect(strip()).not.toBeNull());
    expect(writes).toBe(0);
    expect(code).toBe("OLD");
  },
);

it.each(ACTIONS)(
  "%s — 새 코드를 만드는 중이면 끝난 뒤에 본다",
  async (name) => {
    await fail(name);
    let done!: () => void;
    hold = new Promise((r) => (done = r));
    const making = userCalendarApi.regenerateInviteCode(7);
    await press(strip);
    done();
    await making;
    await settle();
    expect(code).toBe("NEW1");
    expect(writes).toBe(1);
  },
);
