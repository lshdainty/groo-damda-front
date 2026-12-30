// 일정 줄 설명 — 글(aria-label 값)과 화면 꼴. 여러 날 구간만 ds 날짜 구간(DateRangeText)으로 그린다(DESIGN.md 2859)
import { renderToStaticMarkup } from "react-dom/server";
import type { TFunction } from "i18next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { i18n } from "@/shared/i18n/config";
import type { IEvent } from "@/widgets/calendar/model/interfaces";

import {
  eventDayRange,
  eventLineDetail,
  eventLineDetailNode,
} from "./event-line";

const t = ((k: string) =>
  k === "allDay" ? "종일" : k) as unknown as TFunction;
const event = (over: Partial<IEvent>): IEvent =>
  ({
    id: 1,
    title: "출장",
    description: "",
    color: "blue",
    isAllDay: true,
    sourceType: "calendar",
    eventType: "PERSONAL",
    calendarRowId: 1,
    calendarName: "내 캘린더",
    calendarColor: null,
    labelRowId: null,
    labelName: null,
    labelColor: null,
    location: null,
    rrule: null,
    recurrenceId: null,
    reminders: [],
    startDate: "2026-11-29T00:00:00",
    endDate: "2026-12-02T23:59:59",
    ...over,
  }) as IEvent;
const draw = (e: IEvent) => {
  const el = document.createElement("div");
  el.innerHTML = renderToStaticMarkup(<>{eventLineDetailNode(e, t, "ko")}</>);
  return el;
};

/** 보는 날 — 올해면 연도를 줄이고 올해가 아닌 날이 끼면 붙이므로 시계를 고정한다(Date 만) */
const viewIn = (year: number) => vi.setSystemTime(new Date(year, 0, 1, 12, 0));
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  viewIn(2026);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("일정 줄 설명", () => {
  it.each([
    [
      "달 넘는 종일",
      {},
      "종일\u00a0· 11월 29일~12월 2일\u00a0· 내 캘린더",
      "11월 29일~",
    ],
    [
      "같은 달 종일",
      { startDate: "2026-12-08T00:00:00", endDate: "2026-12-10T23:59:59" },
      "종일\u00a0· 12월 8일~10일\u00a0· 내 캘린더",
      "12월 8일~",
    ],
    [
      "여러 날 시각",
      {
        isAllDay: false,
        startDate: "2026-12-15T15:00:00",
        endDate: "2026-12-16T11:00:00",
      },
      "12월 15일 오후 3:00~12월 16일 오전 11:00\u00a0· 내 캘린더",
      "12월 15일 오후 3:00~",
    ],
  ])(
    "%s — 글은 그대로, 화면은 구간만 ds 날짜 구간(앞 날짜+기호 덩어리 · 기호 뒤 끊을 자리)",
    (_, over, text, head) => {
      const e = event(over);
      expect(eventLineDetail(e, t, "ko")).toBe(text);
      const el = draw(e);
      const range = el.querySelector("[data-slot=date-range-text]")!;
      expect(range).not.toBeNull();
      expect(range.querySelector("[data-range-break]")).not.toBeNull();
      const visual = range.querySelector("[data-visual-text]")!;
      // 앞 날짜가 글자로 끝나면 기호 앞에 aria-hidden 잇기 글자(U+2060)가 든다 — 기호가 줄 첫머리로 가지 않게(ds withGluedMark)
      expect(visual.children[0]!.textContent!.replace(/\u2060/g, "")).toBe(
        head,
      );
      // 이름 · 복사는 원문 — 원문 한 벌을 남기고 보이는 조각(aria-hidden)을 빼면 글 그대로
      const copy = el.cloneNode(true) as HTMLElement;
      copy.querySelectorAll("[aria-hidden=true]").forEach((n) => n.remove());
      expect(copy.textContent).toBe(text);
    },
  );

  describe('영어 여러 날 시각 — 날짜 + 시각은 joinDateTime("at", DESIGN.md 날짜 표 · 앱 eventTimeText 와 한 벌)', () => {
    // 구간 기호(dsText)는 i18n 현재 언어로 고른다 — 앱 화면과 같이 언어를 맞춘다
    beforeEach(async () => {
      await i18n.changeLanguage("en");
    });
    afterEach(async () => {
      await i18n.changeLanguage("ko");
    });
    const en = ((k: string) =>
      k === "allDay" ? "All day" : k) as unknown as TFunction;
    const multi = event({
      isAllDay: false,
      startDate: "2026-12-15T15:00:00",
      endDate: "2026-12-16T11:00:00",
      calendarName: "My calendar",
    });

    it('글 — "Dec 15 at 3:00 PM–Dec 16 at 11:00 AM"', () => {
      expect(eventLineDetail(multi, en, "en")).toBe(
        "Dec 15 at 3:00\u00a0PM\u2013Dec 16 at 11:00\u00a0AM\u00a0· My calendar",
      );
    });

    it('화면 — 앞 상자는 "Dec 15 at 3:00 PM–" · 기호 뒤가 끊을 자리 · 이름은 원문 한 벌', () => {
      const el = document.createElement("div");
      el.innerHTML = renderToStaticMarkup(
        <>{eventLineDetailNode(multi, en, "en")}</>,
      );
      const range = el.querySelector("[data-slot=date-range-text]")!;
      expect(range.querySelector("[data-range-break]")).not.toBeNull();
      const visual = range.querySelector("[data-visual-text]")!;
      expect(visual.children[0]!.textContent).toBe(
        "Dec 15 at 3:00\u00a0PM\u2013",
      );
      expect(visual.children[2]!.textContent).toBe(
        "Dec 16 at 11:00\u00a0AM\u00a0·",
      );
      const copy = el.cloneNode(true) as HTMLElement;
      copy.querySelectorAll("[aria-hidden=true]").forEach((n) => n.remove());
      expect(copy.textContent).toBe(eventLineDetail(multi, en, "en"));
    });

    it('하루 안 시각은 시각만 — "at" 없음', () => {
      const day = event({
        isAllDay: false,
        startDate: "2026-12-15T10:00:00",
        endDate: "2026-12-15T12:00:00",
        calendarName: "My calendar",
      });
      expect(eventLineDetail(day, en, "en")).toBe(
        "10:00\u00a0AM\u201312:00\u00a0PM\u00a0· My calendar",
      );
    });
  });

  it("하루 안 시각 · 하루 종일은 구간 부품을 쓰지 않는다 — 글 그대로", () => {
    const day = event({
      isAllDay: false,
      startDate: "2026-12-15T10:00:00",
      endDate: "2026-12-15T12:00:00",
    });
    expect(eventLineDetailNode(day, t, "ko")).toBe(
      eventLineDetail(day, t, "ko"),
    );
    const allDay = event({
      startDate: "2026-12-15T00:00:00",
      endDate: "2026-12-15T23:59:59",
    });
    expect(eventLineDetailNode(allDay, t, "ko")).toBe("종일\u00a0· 내 캘린더");
  });
});

// date-picker.md "구간" · DESIGN.desk.md 날짜 — 올해(보는 날의 해)가 아닌 날이 하나라도 있으면 두 끝 모두 연도를 붙이고 줄이지 않는다
describe("여러 날 구간의 연도", () => {
  const allDay = (startDay: string, endDay: string) =>
    event({
      calendarName: null,
      startDate: `${startDay}T00:00:00`,
      endDate: `${endDay}T23:59:59`,
    });
  const timed = event({
    calendarName: null,
    isAllDay: false,
    startDate: "2026-12-30T15:00:00",
    endDate: "2027-01-02T11:00:00",
  });
  const sameMonth = allDay("2026-10-19", "2026-10-21");
  const overYear = allDay("2026-12-30", "2027-01-02");
  const sameMonthOtherYear = allDay("2026-10-19", "2027-10-21");

  const CASES: [string, number, IEvent, string, string][] = [
    [
      "올해 · 같은 달",
      2026,
      sameMonth,
      "종일\u00a0· 10월 19일~21일",
      "All day\u00a0· Oct 19–21",
    ],
    [
      "다른 해 · 같은 달",
      2027,
      sameMonth,
      "종일\u00a0· 2026년 10월 19일~2026년 10월 21일",
      "All day\u00a0· Oct 19, 2026–Oct 21, 2026",
    ],
    ...[2026, 2027].flatMap(
      (year): [string, number, IEvent, string, string][] => [
        [
          "해를 넘는 종일",
          year,
          overYear,
          "종일\u00a0· 2026년 12월 30일~2027년 1월 2일",
          "All day\u00a0· Dec 30, 2026–Jan 2, 2027",
        ],
        [
          "달은 같고 해가 다른 종일",
          year,
          sameMonthOtherYear,
          "종일\u00a0· 2026년 10월 19일~2027년 10월 21일",
          "All day\u00a0· Oct 19, 2026–Oct 21, 2027",
        ],
        [
          "해를 넘는 시각",
          year,
          timed,
          "2026년 12월 30일 오후 3:00~2027년 1월 2일 오전 11:00",
          "Dec 30, 2026 at 3:00\u00a0PM–Jan 2, 2027 at 11:00\u00a0AM",
        ],
      ],
    ),
  ];

  it.each(CASES)("%s — %i년에 볼 때 ko · en", async (_, year, e, ko, en) => {
    viewIn(year);
    expect(eventLineDetail(e, t, "ko")).toBe(ko);
    // 화면 꼴도 같은 글이고, 줄은 구간 기호 뒤에서 바꾼다(기호는 앞 날짜에 붙는다)
    const el = draw(e);
    const range = el.querySelector("[data-slot=date-range-text]")!;
    expect(range.querySelector("[data-readable-text]")!.textContent).toBe(
      ko.replace("종일\u00a0· ", ""),
    );
    expect(range.querySelector("[data-range-break]")).not.toBeNull();
    expect(
      range.querySelector("[data-visual-text]")!.children[0]!.textContent,
    ).toMatch(/~$/);
    await i18n.changeLanguage("en");
    try {
      const enT = ((k: string) =>
        k === "allDay" ? "All day" : k) as unknown as TFunction;
      expect(eventLineDetail(e, enT, "en")).toBe(en);
    } finally {
      await i18n.changeLanguage("ko");
    }
  });

  it("요일이 든 구간(일정 상세 · 빠른 추가)도 해를 넘으면 두 끝 모두 연도, 올해 안이면 없다", () => {
    const at = (y: number, m: number, d: number) => new Date(y, m - 1, d);
    for (const today of [at(2026, 12, 31), at(2027, 1, 1)])
      expect(eventDayRange(at(2026, 12, 30), at(2027, 1, 2), today)).toEqual({
        start: "2026년 12월 30일 (수)",
        end: "2027년 1월 2일 (토)",
      });
    expect(
      eventDayRange(at(2026, 10, 22), at(2026, 10, 24), at(2026, 12, 31)),
    ).toEqual({ start: "10월 22일 (목)", end: "10월 24일 (토)" });
  });
});
