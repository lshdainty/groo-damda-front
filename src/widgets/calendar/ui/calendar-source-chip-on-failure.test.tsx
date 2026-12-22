// 일정을 못 받았으면 캘린더 고르기 칩을 걷는다 — 칩 안 토글(캘린더 표시 · 공휴일)은 받아 둔 일정을 화면에서 거르기만 해
// 실패한 그 질의를 피해 가지 못한다(content-placeholder.md "실패하면 그 내용에만 딸린 버튼은 함께 걷습니다").
// 받는 중(스켈레톤)에는 칩을 두고, 다시 시도가 성공하면 칩이 돌아온다. 보기 고르기는 다른 기간을 새로 받으므로 남는다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
}));
vi.mock("@/widgets/calendar/model/calendar-context", () => ({
  useCalendar: () => ({
    selectedDate: new Date(2026, 9, 22),
    setSelectedDate: () => {},
    view: "month",
    setView: () => {},
    userCalendars: [],
    isCalendarVisible: () => true,
  }),
}));
vi.mock("@/widgets/calendar/ui/header/calendar-source-toggle", () => ({
  CalendarSourceToggle: () => (
    <button data-testid="source-chip" type="button" />
  ),
}));
vi.mock("@/shared/ds/overlay", async (orig) => ({
  ...(await orig<typeof import("@/shared/ds/overlay")>()),
  useWideSurface: () => true,
}));
vi.mock("@/widgets/calendar/model/use-can-edit-event", () => ({
  useCanEditEvent: () => () => false,
}));
vi.mock("@/widgets/calendar/ui/dnd/dnd-provider", () => ({
  DndProviderWrapper: ({ children }: { children: React.ReactNode }) => (
    <>{children}</>
  ),
}));
vi.mock("@/widgets/calendar/ui/calendar-load-failed", () => ({
  CalendarLoadFailed: () => <div data-testid="load-failed" />,
}));
vi.mock("@/widgets/calendar/ui/day-panel", () => ({ DayPanel: () => null }));
vi.mock("@/widgets/calendar/ui/event-detail/event-detail-surface", () => ({
  EventDetailSurface: () => null,
}));
vi.mock("@/widgets/calendar/ui/month-view/calendar-month-view-desktop", () => ({
  CalendarMonthViewDesktop: () => <div data-testid="grid" />,
  WeekdayHead: () => null,
}));
vi.mock(
  "@/widgets/calendar/ui/month-view/calendar-month-view-desktop-skeleton",
  () => ({ CalendarMonthViewDesktopSkeleton: () => null }),
);
vi.mock("@/widgets/calendar/ui/month-view/calendar-month-view-mobile", () => ({
  CalendarMonthViewMobile: () => <div data-testid="grid" />,
  WeekdayRow: () => null,
}));
vi.mock(
  "@/widgets/calendar/ui/month-view/calendar-month-view-mobile-skeleton",
  () => ({ CalendarMonthViewMobileSkeleton: () => null }),
);

const { CalendarMobile } = await import("./CalendarMobile");
const { CalendarDesktop } = await import("./CalendarDesktop");

import type { CalendarScreen } from "@/widgets/calendar/model/use-calendar-screen";

const screen = {
  detail: null,
  openDetail: () => {},
  closeDetail: () => {},
  editEvent: () => {},
  requestDelete: () => {},
  filteredEvents: [],
  singleDayEvents: [],
  multiDayEvents: [],
  allEvents: [],
  dayDate: null,
  setDayDate: () => {},
  dayEvents: [],
  setCreatingDate: () => {},
} as unknown as CalendarScreen;

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const chip = () => container.querySelector("[data-testid=source-chip]");

const surfaces = [
  ["폰", CalendarMobile],
  ["데스크톱", CalendarDesktop],
] as const;

describe.each(surfaces)("%s — 캘린더 고르기 칩", (_, Surface) => {
  const render = (state: { isLoading: boolean; isFailed: boolean }) =>
    act(() =>
      root.render(
        <Surface screen={screen} eventsQuery={eventsQuery} {...state} />,
      ),
    );

  it("일정을 못 받았으면 칩이 없다", () => {
    render({ isLoading: false, isFailed: true });
    expect(container.querySelector("[data-testid=load-failed]")).not.toBeNull();
    expect(chip()).toBeNull();
  });

  it("일정을 받았으면 칩이 있다", () => {
    render({ isLoading: false, isFailed: false });
    expect(chip()).not.toBeNull();
  });

  it("받는 중(스켈레톤)에는 칩을 둔다", () => {
    render({ isLoading: true, isFailed: false });
    expect(chip()).not.toBeNull();
  });

  it("실패 뒤 다시 시도가 성공하면 칩이 돌아온다", () => {
    render({ isLoading: false, isFailed: true });
    expect(chip()).toBeNull();
    render({ isLoading: false, isFailed: false });
    expect(chip()).not.toBeNull();
    expect(container.querySelector("[data-testid=grid]")).not.toBeNull();
  });
});

/** 일정 질의 — 실패한 채 멈춰 있다 */
const eventsQuery = {
  data: undefined,
  isError: true,
  isFetching: false,
  isFetchedAfterMount: true,
  refetch: async () => {},
};

describe("데스크톱 — 실패해도 남는 것", () => {
  it("보기 고르기(월 · 주 · 목록)는 다른 기간을 새로 받으므로 남는다", () => {
    act(() =>
      root.render(
        <CalendarDesktop
          screen={screen}
          eventsQuery={eventsQuery}
          isLoading={false}
          isFailed
        />,
      ),
    );
    expect(container.querySelector("[aria-label='view.label']")).not.toBeNull();
  });
});
