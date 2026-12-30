// 폰 그날 시트 — 기기 뒤로 가기 (I-09b 5). ds `useBackClose` 는 히스토리 칸을 모듈 전역으로 세므로 다른 시험과 파일을 나눈다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import { waitUntil } from "@/shared/lib/wait-until.test-utils";

import { click, setValue, setupFormDom } from "../event-form/test-utils";

import type { CalendarEventFormValues } from "@/entities/calendar";
import type { IEvent } from "@/widgets/calendar/model/interfaces";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({
    t: (k: string) => k,
    i18n: { language: "ko" },
  }),
}));

const updates = vi.hoisted(
  () => [] as { id: number; data: CalendarEventFormValues }[],
);
const mocks = vi.hoisted(() => ({
  me: 7,
  calendars: [] as unknown[],
}));
vi.mock("@/features/user", () => ({
  useCurrentUser: () => ({ data: { rowId: mocks.me } }),
}));
vi.mock("@/features/user-calendar", () => ({
  useUserCalendars: () => ({ data: mocks.calendars }),
}));
vi.mock("@/features/event-label", () => ({
  useEventLabels: () => ({ data: [] }),
}));
vi.mock("@/widgets/calendar/model/useCalendarEvents", () => ({
  useUpdateEvent: () => ({
    mutate: (
      v: { id: number; data: CalendarEventFormValues },
      o?: { onSuccess?: () => void },
    ) => {
      updates.push(v);
      o?.onSuccess?.();
    },
    isPending: false,
    isError: false,
    // [수정] 은 지난 저장 실패를 지우고 폼을 연다(updateEvent.reset())
    reset: () => {},
  }),
}));

const { EventDetailSurface } = await import("./event-detail-surface");
const { i18n: appI18n } = await import("@/shared/i18n/config");

let container: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  // 올해면 연도를 줄이고 다른 해면 붙이므로 시계를 2026년에 둔다 — 실제 해가 바뀌어도 같은 글이다(Date 만 — 타이머는 실제로 돈다)
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 21, 12, 0));
  await appI18n.changeLanguage("ko");
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  setupFormDom(false);
  updates.length = 0;
  mocks.me = 7;
  mocks.calendars = [
    {
      rowId: 1,
      myRole: "OWNER",
      color: "#2c70bf",
      calendarName: "내 캘린더",
      isDefault: true,
      isVisible: true,
      isOwner: true,
    },
    {
      rowId: 2,
      myRole: "EDIT",
      color: "#5e60c8",
      calendarName: "팀",
      isDefault: false,
      isVisible: true,
      isOwner: false,
    },
    {
      rowId: 3,
      myRole: "READ",
      color: "#3f9a5b",
      calendarName: "구독",
      isDefault: false,
      isVisible: true,
      isOwner: false,
    },
  ];
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  vi.useRealTimers();
  act(() => root.unmount());
  container.remove();
  document.body.removeAttribute("style");
  // 시트가 닫히며 되감는 히스토리 popstate 가 이 시험 안에서 다 도착하게 한다 — 다음 시험의 뒤로 가기 셈에 번지지 않게
  await new Promise((r) => setTimeout(r, 200));
});

const event = (id: number, over: Partial<IEvent> = {}): IEvent => ({
  id,
  userRowId: 7,
  startDate: "2026-10-22T10:00:00",
  endDate: "2026-10-22T11:00:00",
  title: `일정 ${id}`,
  description: "",
  color: "#2c70bf",
  isAllDay: false,
  sourceType: "calendar",
  eventType: "PERSONAL",
  calendarRowId: 1,
  calendarName: "내 캘린더",
  calendarColor: "#2c70bf",
  labelRowId: null,
  labelName: null,
  labelColor: null,
  location: null,
  rrule: null,
  recurrenceId: null,
  reminders: [],
  ...over,
});

const fns = () => ({
  onClose: vi.fn(),
  onAdd: vi.fn(),
  onRequestDelete: vi.fn(),
});

const phone = (events: IEvent[], f = fns()) => {
  const ui = (list: IEvent[]) => (
    <EventDetailSurface listDate={new Date(2026, 9, 22)} events={list} {...f} />
  );
  act(() => root.render(ui(events)));
  return { f, rerender: (list: IEvent[]) => act(() => root.render(ui(list))) };
};

const sheet = () =>
  document.querySelector<HTMLElement>("[data-slot=bottom-sheet-content]")!;
const title = () =>
  sheet().querySelector("[data-slot=bottom-sheet-title]")!.textContent;
const rows = () => [...sheet().querySelectorAll("button[data-slot=list-body]")];
const press = (el: Element) => click(el);
/** 열린 표면이 히스토리 칸을 쌓았다(useBackClose 의 grooOverlayBack) — 뒤로 가기가 이 시트로 온다 */
const slotOnTop = () => window.history.state?.grooOverlayBack === true;
describe("폰 그날 시트 — 기기 뒤로 가기", () => {
  it("기기 뒤로 가기는 상세에서 목록으로, 한 번 더 누르면 시트를 닫는다", async () => {
    const { f } = phone([event(1)]);
    press(rows()[0]!);
    await waitUntil(() => title() === "eventDetail" && slotOnTop());
    expect(title()).toBe("eventDetail");
    expect(slotOnTop()).toBe(true);
    act(() => window.history.back());
    await waitUntil(() => title() === "10월 22일 (목)");
    expect(title()).toBe("10월 22일 (목)");
    expect(f.onClose).not.toHaveBeenCalled();
    act(() => window.history.back());
    await waitUntil(() => f.onClose.mock.calls.length > 0);
    expect(f.onClose).toHaveBeenCalledTimes(1);
  });

  // M-7 — 수정 폼에서 바꾼 채 기기 뒤로 가기: 묻고, [계속 작성] 을 반복해도 칸이 소진되지 않는다(keep)
  it("수정 폼에서 바꾼 뒤 기기 뒤로 가기 → [계속 작성] 을 반복해도 매번 묻고 폼에 남는다", async () => {
    phone([event(1)]);
    press(rows()[0]!);
    press(
      [
        ...sheet().querySelectorAll("[data-slot=bottom-sheet-footer] button"),
      ][1]!,
    );
    const titleInput = () =>
      sheet().querySelector<HTMLInputElement>("[name=title]");
    await waitUntil(() => titleInput() !== null && slotOnTop());
    expect(title()).toBe("editEvent");
    expect(slotOnTop()).toBe(true);
    setValue(titleInput()!, "바꾼");
    let pops = 0;
    const onPop = () => {
      pops += 1;
    };
    window.addEventListener("popstate", onPop);
    onTestFinished(() => window.removeEventListener("popstate", onPop));
    for (let i = 0; i < 3; i++) {
      act(() => window.history.back());
      await waitUntil(
        () => document.querySelector("[role=alertdialog]") !== null,
      );
      const alert = document.querySelector("[role=alertdialog]");
      expect(alert).not.toBeNull();
      const stay = [...alert!.querySelectorAll("button")].find(
        (b) => b.textContent === "계속 작성",
      )!;
      // 확인창이 닫히며 제 칸을 되감는다(history.go 는 비동기) — 그 popstate 가 닿기 전에 다음 뒤로 가기를 하면 jsdom 이 되감기를 버린다
      const popsBefore = pops;
      press(stay);
      await waitUntil(
        () =>
          document.querySelector("[role=alertdialog]") === null &&
          pops > popsBefore &&
          slotOnTop(),
      );
      expect(pops).toBeGreaterThan(popsBefore);
      expect(document.querySelector("[role=alertdialog]")).toBeNull();
      expect(slotOnTop()).toBe(true);
      expect(title()).toBe("editEvent");
      expect(titleInput()!.value).toBe("바꾼");
    }
  });
});
