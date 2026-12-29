// 화면이 남기는 일정의 범위 — 월 격자는 보이는 첫 칸 ~ 마지막 칸(앞뒤 달 칸 포함), 목록은 고른 달만
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { IEvent } from "@/widgets/calendar/model/interfaces";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const mocks = vi.hoisted(() => ({
  selected: new Date(2026, 11, 25),
  view: "month",
}));
vi.mock("@/widgets/calendar/model/calendar-context", () => ({
  useCalendar: () => ({
    selectedDate: mocks.selected,
    setSelectedDate: vi.fn(),
    view: mocks.view,
    isBuiltinSourceEnabled: () => true,
    isCalendarVisible: () => true,
  }),
}));
vi.mock("@/widgets/calendar/model/useCalendarEvents", () => ({
  useDeleteEvent: () => ({ mutate: vi.fn(), isPending: false }),
}));

const { useCalendarScreen } = await import("./use-calendar-screen");
type Screen = ReturnType<typeof useCalendarScreen>;

let container: HTMLDivElement;
let root: Root;
const holder: { current: Screen | null } = { current: null };
const screen = () => holder.current!;
function Probe({ events }: { events: IEvent[] }) {
  const s = useCalendarScreen(events);
  useEffect(() => {
    holder.current = s;
  });
  return null;
}

const event = (
  id: number,
  startDate: string,
  endDate: string,
  over: Partial<IEvent> = {},
): IEvent => ({
  id,
  startDate,
  endDate,
  title: `일정 ${id}`,
  description: "",
  color: "#2c70bf",
  isAllDay: false,
  sourceType: "calendar",
  eventType: null,
  calendarRowId: 1,
  calendarName: null,
  calendarColor: null,
  labelRowId: null,
  labelName: null,
  labelColor: null,
  location: null,
  rrule: null,
  recurrenceId: null,
  reminders: [],
  ...over,
});

// 2026년 12월 격자 = 11-29(일) ~ 2027-01-02(토)
const events = [
  event(1, "2026-11-28T09:00:00", "2026-11-28T10:00:00"), // 격자 밖(앞)
  event(2, "2026-11-29T09:00:00", "2026-11-29T10:00:00"), // 첫 칸
  event(3, "2026-12-31T19:00:00", "2026-12-31T21:00:00"), // 이달
  event(4, "2027-01-01T09:00:00", "2027-01-01T10:00:00"), // 다음 달 칸
  event(5, "2027-01-01T00:00:00", "2027-01-01T23:59:59", {
    isAllDay: true,
    sourceType: "holiday",
    calendarRowId: null,
  }), // 신정
  event(6, "2027-01-02T23:00:00", "2027-01-02T23:30:00"), // 마지막 칸
  event(7, "2027-01-03T09:00:00", "2027-01-03T10:00:00"), // 격자 밖(뒤)
];

const ids = (list: IEvent[]) => list.map((e) => e.id).sort((a, b) => a - b);

function render() {
  act(() => root.render(<Probe events={events} />));
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  mocks.selected = new Date(2026, 11, 25);
  mocks.view = "month";
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("화면이 남기는 일정의 범위", () => {
  it("월 격자는 앞뒤 달 칸(11-29 · 1-1 · 1-2)의 일정 · 공휴일도 남기고, 격자 밖은 뺀다", () => {
    render();
    expect(ids(screen().filteredEvents)).toEqual([2, 3, 4, 5, 6]);
    // 하루짜리 · 종일 둘로 나뉘어 격자에 간다 — 신정은 종일 쪽
    expect(ids(screen().singleDayEvents)).toEqual([2, 3, 4, 6]);
    expect(ids(screen().multiDayEvents)).toEqual([5]);
  });

  it("다음 달 칸의 날을 열면 그날 일정이 보인다 — '일정 없음' 이 아니다", () => {
    render();
    act(() => screen().setDayDate(new Date(2027, 0, 1)));
    expect(ids(screen().dayEvents)).toEqual([4, 5]);
  });

  it("목록은 고른 달만 남긴다", () => {
    mocks.view = "agenda";
    render();
    expect(ids(screen().filteredEvents)).toEqual([3]);
  });
});
