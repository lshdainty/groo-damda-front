// 일정 질의 실패는 빈 달력이 아니다(I-09 12 · 19) — 실패를 알리고 "다시 시도" 는 그 질의만 다시 받는다.
// 공휴일 질의 실패는 격자를 그대로 그린다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loadFailure, type RetryableQuery } from "@/shared/api/query-state";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

type Props = {
  isLoading: boolean;
  isFailed: boolean;
  eventsQuery: RetryableQuery;
  events: unknown[];
};
const mocks = vi.hoisted(() => ({
  props: null as unknown,
  selectedDate: new Date(2026, 9, 22),
  view: "month",
  eventArgs: [] as unknown[],
  holidayArgs: [] as unknown[],
  events: {
    data: undefined as unknown,
    isLoading: false,
    isError: false,
    isFetching: false,
    isFetchedAfterMount: false,
    refetch: vi.fn(),
  },
  holidays: {
    data: undefined as unknown,
    isLoading: false,
    isError: false,
    isFetching: false,
    isFetchedAfterMount: false,
    refetch: vi.fn(),
  },
}));

vi.mock("@/widgets/calendar/model/calendar-context", () => ({
  useCalendar: () => ({
    selectedDate: mocks.selectedDate,
    view: mocks.view,
    isBuiltinSourceEnabled: (id: string) => id === "holiday",
  }),
}));
vi.mock("@/widgets/calendar/model/useCalendarEvents", () => ({
  useCalendarEvents: (...args: unknown[]) => {
    mocks.eventArgs = args;
    return mocks.events;
  },
}));
vi.mock("@/widgets/calendar/model/useCalendarHolidays", () => ({
  useCalendarHolidays: (...args: unknown[]) => {
    mocks.holidayArgs = args;
    return mocks.holidays;
  },
}));
vi.mock("@/widgets/calendar/ui/CalendarContainer", () => ({
  CalendarContainer: (p: unknown) => {
    mocks.props = p;
    return null;
  },
}));

const { CalendarContent } = await import("./CalendarContent");

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  mocks.selectedDate = new Date(2026, 9, 22);
  mocks.view = "month";
  mocks.events = {
    data: undefined,
    isLoading: false,
    isError: false,
    isFetching: false,
    isFetchedAfterMount: false,
    refetch: vi.fn(),
  };
  mocks.holidays = {
    data: undefined,
    isLoading: false,
    isError: false,
    isFetching: false,
    isFetchedAfterMount: false,
    refetch: vi.fn(),
  };
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
const props = () => mocks.props as Props;
const render = () => act(() => root.render(<CalendarContent />));

describe("일정 질의 실패", () => {
  it("내용 없이 실패하면 실패로 알린다", () => {
    mocks.events = { ...mocks.events, isError: true };
    render();
    expect(props().isFailed).toBe(true);
    expect(props().isLoading).toBe(false);
  });

  it('"다시 시도" 는 일정 질의만 다시 받는다 — 공휴일은 건드리지 않는다', () => {
    mocks.events = { ...mocks.events, isError: true };
    render();
    loadFailure(props().eventsQuery).retry();
    expect(mocks.events.refetch).toHaveBeenCalledTimes(1);
    expect(mocks.holidays.refetch).not.toHaveBeenCalled();
  });

  it("이미 받아 둔 일정이 있으면 다시 받기가 실패해도 그 값을 둔다", () => {
    mocks.events = { ...mocks.events, isError: true, data: [] };
    render();
    expect(props().isFailed).toBe(false);
  });

  it("공휴일 질의 실패는 격자를 그린다 — 실패로 알리지 않는다", () => {
    mocks.events = { ...mocks.events, data: [] };
    mocks.holidays = { ...mocks.holidays, isError: true };
    render();
    expect(props().isFailed).toBe(false);
    expect(props().events).toEqual([]);
  });

  it("처음 받는 중이면 불러오는 중이다", () => {
    mocks.events = { ...mocks.events, isLoading: true, isFetching: true };
    render();
    expect(props().isLoading).toBe(true);
    expect(props().isFailed).toBe(false);
  });

  it("실패에서 다시 받는 동안은 실패 그대로 — 받는 중(스켈레톤)이 아니다", () => {
    // react-query 는 값이 없는 질의를 다시 부르면 status 를 pending 으로 되돌린다 — isError 는 꺼지고 isLoading 이 켜진다
    mocks.events = {
      ...mocks.events,
      isLoading: true,
      isFetching: true,
      isFetchedAfterMount: true,
    };
    render();
    expect(props().isFailed).toBe(true);
    expect(props().isLoading).toBe(false);
  });
});

describe("받는 범위 — 월 격자는 보이는 첫 칸 ~ 마지막 칸(QA 12-25 F5)", () => {
  it("12월 격자는 11/29 ~ 1/2 — 1월 1일 칸의 신정 · 일정도 받는다", () => {
    mocks.selectedDate = new Date(2026, 11, 25);
    render();
    expect(mocks.eventArgs.slice(0, 2)).toEqual([
      "2026-11-29T00:00:00",
      "2027-01-02T23:59:59",
    ]);
    expect(mocks.holidayArgs.slice(0, 2)).toEqual(["2026-11-29", "2027-01-02"]);
  });

  it("목록(agenda)은 그 달 1일 ~ 말일 그대로", () => {
    mocks.selectedDate = new Date(2026, 11, 25);
    mocks.view = "agenda";
    render();
    expect(mocks.eventArgs.slice(0, 2)).toEqual([
      "2026-12-01T00:00:00",
      "2026-12-31T23:59:59",
    ]);
  });
});
