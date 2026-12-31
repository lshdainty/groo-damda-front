import { differenceInCalendarDays, parseISO, subDays } from "date-fns";

import type { IEvent } from "@/widgets/calendar/model/interfaces";

type EventSpan = Pick<IEvent, "startDate" | "endDate" | "isAllDay">;

/** 일정의 마지막 날 — 종료일. 종료가 그날 0시인 시각 일정은 전날까지다 */
export function eventLastDay(event: EventSpan): Date {
  const start = parseISO(event.startDate);
  const end = parseISO(event.endDate);
  const midnight =
    !event.isAllDay && end.getHours() === 0 && end.getMinutes() === 0;
  const last = midnight ? subDays(end, 1) : end;
  return last < start ? start : last;
}

/**
 * 배지가 세는 날 수 — 오늘 0, 지난 날은 음수(앱 `calendarDday` 와 같은 규칙, 반복 일정은 연 회차의 시작 · 종료).
 * 시작 전 · 시작 당일은 시작일까지, 마지막 날이 지났으면 그날부터 센다. 그 사이는 시작일부터 센다.
 */
export function eventDday(event: EventSpan, today: Date): number {
  const sinceLast = differenceInCalendarDays(eventLastDay(event), today);
  return sinceLast < 0
    ? sinceLast
    : differenceInCalendarDays(parseISO(event.startDate), today);
}
