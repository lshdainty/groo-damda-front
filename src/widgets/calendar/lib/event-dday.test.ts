// 일정 상세 배지가 세는 날 수 — 끝난 일정은 종료일부터 센다(앱 calendar_event_detail_rules_test 와 같은 표)
import { describe, expect, it } from "vitest";

import { eventDday } from "./event-dday";

const TODAY = new Date(2026, 9, 29, 23, 59);
const dday = (
  startDate: string,
  endDate: string,
  { isAllDay = false, now = TODAY } = {},
) => eventDday({ startDate, endDate, isAllDay }, now);

describe("eventDday", () => {
  it("시작 전 · 당일은 시작일 기준 · 시각은 보지 않는다", () => {
    expect(dday("2026-10-29T00:01:00", "2026-10-29T01:00:00")).toBe(0);
    expect(dday("2026-10-30T09:00:00", "2026-10-30T10:00:00")).toBe(1);
    expect(dday("2026-10-29T10:00:00", "2026-11-02T10:00:00")).toBe(0);
    expect(dday("2026-10-24T10:00:00", "2026-10-24T12:00:00")).toBe(-5);
  });

  it.each([
    [new Date(2026, 11, 28, 9), 2],
    [new Date(2026, 11, 30, 9), 0],
    [new Date(2027, 0, 3, 9), -1],
    [new Date(2027, 0, 5, 9), -3],
  ])("여러 날 일정이 끝난 뒤는 종료일부터 센다 (%s → %i)", (now, n) => {
    expect(
      dday("2026-12-30T00:00:00", "2027-01-02T23:59:59", {
        isAllDay: true,
        now,
      }),
    ).toBe(n);
  });

  it("종료가 그날 0시인 시각 일정은 전날까지다 — 종일은 종료일 그대로", () => {
    const s = "2026-10-26T22:00:00";
    expect(dday(s, "2026-10-28T00:00:00")).toBe(-2);
    expect(dday(s, "2026-10-28T00:01:00")).toBe(-1);
    expect(dday(s, "2026-10-28T00:00:00", { isAllDay: true })).toBe(-1);
  });

  it("시작과 종료가 같은 0시인 일정은 그날이다", () => {
    expect(dday("2026-10-28T00:00:00", "2026-10-28T00:00:00")).toBe(-1);
  });
});
