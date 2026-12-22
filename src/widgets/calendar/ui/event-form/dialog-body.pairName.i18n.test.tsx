// 일정 대화상자(1280 이상) 시작 · 종료 짝의 읽는 이름(groo-design #336 time-picker.md 접근성 "날짜 칸 · 시각 칸 짝") — 진짜 번역.
// 한 폼에 짝이 둘이라 칸 이름은 짝 라벨을 앞에 붙인 "시작 날짜, 12월 22일 (화)" · "종료 시각, 오후 2:35", 라벨("시작" · "종료")은
// 두 칸을 감싼 group 의 이름이다. 예전에는 날짜 칸이 값을 두 번 읽고("시작 날짜, 12월 22일 (화) 12월 22일 (화)"), 시각 칸은 두 칸이
// 같은 id 를 받아 날짜 칸의 글을 읽었다("시작 날짜, 12월 22일 (화) 오후 1:35").
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { i18n } from "@/shared/i18n/config";
import type { CalendarEvent } from "@/entities/calendar";
import { setupFormDom } from "./test-utils";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const calendars = vi.hoisted(() => [
  {
    rowId: 1,
    ownerRowId: 1,
    ownerName: "나",
    calendarName: "업무",
    color: "#2c70bf",
    sortOrder: 1,
    isDefault: true,
    isVisible: true,
    inviteCode: null,
    isShared: false,
    isOwner: true,
    myRole: "OWNER",
    memberCount: 1,
  },
]);
vi.mock("@/features/user-calendar", () => ({
  useUserCalendars: () => ({ data: calendars }),
}));
vi.mock("@/features/event-label", () => ({
  useEventLabels: () => ({ data: [] }),
}));
vi.mock("@/widgets/calendar/model/useCalendarEvents", () => ({
  useCreateEvent: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
  useUpdateEvent: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
}));

const { CalendarEventFormHost } = await import("../CalendarEventFormHost");

const timed = {
  rowId: 3,
  title: "정기 점검",
  description: null,
  eventType: "PERSONAL",
  color: "#2c70bf",
  startDate: "2026-12-22T13:35:00",
  endDate: "2026-12-22T14:35:00",
  isAllDay: false,
  labelRowId: null,
  labelName: null,
  labelColor: null,
  location: null,
  rrule: null,
  recurrenceId: null,
  isException: false,
  reminders: [],
  calendarRowId: 1,
  calendarName: "업무",
  calendarColor: "#2c70bf",
  createAt: "2026-12-01T00:00:00",
  modifyAt: "2026-12-01T00:00:00",
} as unknown as CalendarEvent;

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  setupFormDom(true);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 22, 9, 0));
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  document.body.removeAttribute("style");
  vi.useRealTimers();
  await new Promise((r) => setTimeout(r, 50));
});
afterAll(async () => {
  await i18n.changeLanguage("ko");
});

// 읽는 이름 — aria-labelledby 가 가리키는 것을 차례로(자기 자신이면 aria-label), 없으면 aria-label
function nameOf(el: Element): string {
  const by = el.getAttribute("aria-labelledby");
  if (!by) return el.getAttribute("aria-label") ?? "";
  return by
    .split(/\s+/)
    .map((id) => {
      const ref = document.getElementById(id);
      if (!ref) throw new Error(`이름 자리 ${id} 가 없다`);
      return ref === el
        ? (ref.getAttribute("aria-label") ?? "")
        : (ref.textContent ?? "").trim();
    })
    .join(" ");
}

async function pairs(lang: "ko" | "en") {
  await i18n.changeLanguage(lang);
  act(() =>
    root.render(
      <CalendarEventFormHost
        selectedDate={new Date(2026, 11, 22)}
        event={timed}
        quick={false}
        onClose={() => {}}
      />,
    ),
  );
  expect(document.querySelector("[data-slot=dialog-content]")).not.toBeNull();
  const groups = [
    ...document.body.querySelectorAll<HTMLElement>(
      "[role=group]:has(> [data-slot=input-button])",
    ),
  ];
  return groups.map((g) => {
    const buttons = [
      ...g.querySelectorAll("[data-slot=input-button] > button"),
    ];
    for (const b of buttons)
      expect(document.querySelectorAll(`[id="${b.id}"]`)).toHaveLength(1);
    return { group: nameOf(g), fields: buttons.map(nameOf) };
  });
}

describe("일정 대화상자 시작 · 종료 짝의 읽는 이름 — 짝 여럿", () => {
  it("ko — group 은 짝 라벨, 칸은 짝 라벨 + 날짜 · 시각 + 값", async () => {
    expect(await pairs("ko")).toEqual([
      {
        group: "시작",
        fields: ["시작 날짜, 12월 22일 (화)", "시작 시각, 오후 1:35"],
      },
      {
        group: "종료",
        fields: ["종료 날짜, 12월 22일 (화)", "종료 시각, 오후 2:35"],
      },
    ]);
  });

  it("en — Start date · Start time · End date · End time", async () => {
    expect(await pairs("en")).toEqual([
      {
        group: "Start",
        fields: ["Start date, Tue, Dec 22", "Start time, 1:35\u00a0PM"],
      },
      {
        group: "End",
        fields: ["End date, Tue, Dec 22", "End time, 2:35\u00a0PM"],
      },
    ]);
  });
});
