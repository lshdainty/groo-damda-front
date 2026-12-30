import { createElement, type ReactNode } from "react";
import { format, isSameDay, isSameMonth, parseISO } from "date-fns";
import { enUS, ko } from "date-fns/locale";
import type { TFunction } from "i18next";

import {
  DateRangeText,
  dsText,
  joinMeta,
  joinMetaNodes,
} from "@/shared/ds/i18n";
import {
  formatDateLong,
  formatDateRangeParts,
  formatMonthDay,
  joinDateTime,
  rangeNeedsYear,
} from "@/shared/lib/date";
import { formatDateValue } from "@/shared/ds/date-picker";
import type { IEvent } from "@/widgets/calendar/model/interfaces";

const REPEAT_KEY: [string, string][] = [
  ["FREQ=DAILY", "recurrence.daily"],
  ["FREQ=WEEKLY", "recurrence.weekly"],
  ["FREQ=MONTHLY", "recurrence.monthly"],
  ["FREQ=YEARLY", "recurrence.yearly"],
];

/** 일정 줄 설명의 조각 — 앞말("종일") · 여러 날 구간(앞 · 뒤) · 구간 아닌 시각 글 · 뒷말(캘린더 · 라벨 · 반복) */
type LineParts = {
  lead: string | null;
  range: { start: string; end: string } | null;
  when: string | null;
  rest: string[];
};

function eventLineParts(
  event: IEvent,
  t: TFunction,
  language: string,
): LineParts | null {
  if (event.sourceType === "holiday") return null;
  const isKo = language.startsWith("ko");
  const locale = isKo ? ko : enUS;
  const start = parseISO(event.startDate);
  const end = parseISO(event.endDate);
  // 영어는 시각과 AM/PM 사이를 U+00A0 으로 묶는다("10:00 AM" 이 두 줄로 갈리지 않게)
  const clock = (d: Date) =>
    format(d, isKo ? "a h:mm" : "h:mm\u00a0a", { locale });
  const repeat = REPEAT_KEY.find(([k]) => event.rrule?.includes(k))?.[1];
  const rest = [
    event.calendarName,
    event.labelName,
    repeat ? t(repeat) : null,
  ].filter((s): s is string => Boolean(s));
  const withYear = rangeNeedsYear(start, end);
  if (event.isAllDay) {
    if (isSameDay(start, end))
      return { lead: null, range: null, when: t("allDay"), rest };
    const range = formatDateRangeParts(start, end)!;
    return {
      lead: t("allDay"),
      range: {
        start: range.start,
        // 둘 다 올해이고 같은 달일 때만 뒤 달을 뺀다 — "10월 19일~21일"(영어 "Oct 19–21" 은 공용 구간이 이미 그렇게 낸다)
        end:
          isKo && !withYear && isSameMonth(start, end)
            ? `${end.getDate()}일`
            : range.end,
      },
      when: null,
      rest,
    };
  }
  if (isSameDay(start, end))
    return {
      lead: null,
      range: null,
      // 구간 기호는 로케일 문구 — 앞뒤를 붙여 쓴다(DESIGN.desk.md 구간)
      when: `${clock(start)}${dsText("datePicker.rangeSeparator")}${clock(end)}`,
      rest,
    };
  // 구간에 올해가 아닌 날이 있으면 두 끝 모두 연도 — 종일 구간(formatDateRangeParts)과 같은 규칙
  const day = withYear ? formatDateLong : formatMonthDay;
  return {
    lead: null,
    // 날짜 + 시각은 공용 joinDateTime 으로 잇는다 — en "Dec 15 at 3:00 PM"(DESIGN.md 날짜 표 `E, MMM d 'at' h:mm a`, 앱
    // eventTimeText 와 한 벌). 언어는 이 함수가 받은 language 로 고른다
    range: {
      start: joinDateTime(day(start), clock(start), !isKo),
      end: joinDateTime(day(end), clock(end), !isKo),
    },
    when: null,
    rest,
  };
}

/**
 * 일정 줄의 설명 글 — "{시각} · {캘린더} · {라벨} · {반복}", 없는 조각은 뺀다(I-09 공통 값). 글 값(aria-label)에 쓴다 — 화면에는
 * {@link eventLineDetailNode}.
 * 시각: 종일 "종일"(이어지는 종일은 "종일 · 10월 10일~11일"), 그 밖 "오전 10:00~오후 12:00". 여러 날 구간에 올해가 아닌
 * 날이 있으면 두 끝 모두 연도("종일 · 2026년 12월 30일~2027년 1월 2일"). 공휴일은 "공휴일".
 */
export function eventLineDetail(
  event: IEvent,
  t: TFunction,
  language: string,
): string {
  const parts = eventLineParts(event, t, language);
  if (!parts) return t("source.holiday");
  const { lead, range, when, rest } = parts;
  const sep = dsText("datePicker.rangeSeparator");
  return joinMeta([
    lead,
    range ? `${range.start}${sep}${range.end}` : when,
    ...rest,
  ]);
}

/**
 * 일정 줄의 설명 — 화면에 그리는 꼴. 글은 {@link eventLineDetail} 과 같고, 여러 날 구간("10월 10일~12일" · "11월 29일~12월 2일" ·
 * "12월 15일 오후 3:00~12월 16일 오전 11:00")만 ds {@link DateRangeText} 로 그린다 — 줄은 구간 기호 뒤에서 먼저 바뀐다(DESIGN.md 2859).
 */
export function eventLineDetailNode(
  event: IEvent,
  t: TFunction,
  language: string,
): ReactNode {
  const parts = eventLineParts(event, t, language);
  if (!parts?.range) return eventLineDetail(event, t, language);
  const { lead, range, rest } = parts;
  // ds joinMetaNodes 로 잇는다 — 구간 뒤 "·" 가 다음 줄 맨 앞에 오거나 칸 밖으로 넘치지 않게 뒤 날짜 상자 안 끝에 붙는다(groo-design #326)
  return joinMetaNodes([lead, createElement(DateRangeText, range), ...rest]);
}

/**
 * 요일이 든 날짜 구간의 두 끝 — "10월 22일 (목)" · "10월 24일 (토)"(일정 상세 · 빠른 추가). 올해가 아닌 날이 하나라도 있으면 두 끝 모두
 * 연도를 붙인다. 올해 기준을 1900 으로 밀어 formatDateValue 가 두 날짜 모두에 연도를 붙이게 한다
 */
export function eventDayRange(
  start: Date,
  end: Date,
  today: Date,
): { start: string; end: string } {
  const base = rangeNeedsYear(start, end, today) ? new Date(1900, 0, 1) : today;
  return {
    start: formatDateValue(start, base),
    end: formatDateValue(end, base),
  };
}
