import {
  format,
  parseISO,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addMonths,
  subMonths,
  addWeeks,
  subWeeks,
  addDays,
  subDays,
  isToday,
  isSameDay,
  isSameMonth,
} from "date-fns";
import { ko, enUS } from "date-fns/locale";
import { i18n } from "@/shared/i18n/config";
import {
  formatRangeValue,
  rangeParts,
} from "@/shared/ds/date-picker/date-picker-dates";
import { dsText } from "@/shared/ds/i18n";

// 로케일 소스 = i18n.language(SoT). ko('ko'/'ko-KR'/미정) → ko, en → enUS.
const isEnLocale = (): boolean => (i18n.language ?? "").startsWith("en");

const getLocale = () => (isEnLocale() ? enUS : ko);

export const formatDate = (
  date: Date | string,
  formatStr: string = "yyyy-MM-dd",
) => {
  const d = typeof date === "string" ? parseISO(date) : date;
  return format(d, formatStr, { locale: getLocale() });
};

// ── 로케일 대응 날짜 헬퍼 ──────────────────────────────────────────────────
// ko 는 기존 인라인과 100% 바이트 동일한 literal 을 그대로 유지하고, en 만 date-fns 로
// 분기한다(ko 회귀0). 페이지/다이얼로그 인라인 요일·월일 포맷 중복 제거용 허브.

const DOW_KO = ["일", "월", "화", "수", "목", "금", "토"];
const DOW_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** 'YYYY-MM-DD'(또는 datetime) 문자열 / Date → 로컬 Date. 문자열은 TZ shift 없이 파싱. */
const toDate = (input: Date | string): Date => {
  if (input instanceof Date) return input;
  const [y, m, d] = input.slice(0, 10).split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
};

/** 로케일 단축 요일 배열(일~토 / Sun~Sat). 캘린더 헤더 등. */
export const getWeekDays = (): string[] => (isEnLocale() ? DOW_EN : DOW_KO);

/** 단일 요일 라벨 — ko "수" / en "Wed". */
export const weekdayShort = (input: Date | string): string =>
  getWeekDays()[toDate(input).getDay()] ?? "";

/** ko "M월 D일"(0 을 채우지 않는다) / en "Jul 8". */
export const formatMonthDay = (input: Date | string): string => {
  const d = toDate(input);
  if (isEnLocale()) return format(d, "MMM d", { locale: enUS });
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
};

/**
 * ko "M월 D일 (수)" / en "Jul 8 (Wed)".
 *
 * <p>올해가 아니면 연도를 붙인다 — 반복거래는 내년치를 미리 만들어 두는데, 연도가
 * 없으면 2027-01-01 이 그냥 "1월 1일" 로 보여 올해 것과 구분되지 않는다.
 */
/**
 * 표준 날짜 — 한국어 "2026년 9월 30일" · 영어 "Sep 30, 2026"(DESIGN.md International Design 날짜 "표준").
 * 화면에 `2026-09-30` 을 그대로 보이지 않는다(입력칸 값 · 내보내기 · API 는 그대로).
 */
export const formatDateLong = (input: Date | string): string => {
  // 읽을 수 없는 글은 원문 그대로(날짜를 지어내지 않는다)
  if (typeof input === "string" && !/^\d{4}-\d{2}-\d{2}/.test(input))
    return input;
  const d = toDate(input);
  if (isEnLocale()) return format(d, "MMM d, yyyy", { locale: enUS });
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
};

/**
 * 올해 날짜는 줄임("9월 30일"), 다른 해면 표준("2025년 9월 30일") — International Design 의 날짜 규칙.
 * `now` 는 시험용(올해를 고정한다).
 */
export const formatDateSmart = (
  input: Date | string,
  now: Date = new Date(),
): string =>
  toDate(input).getFullYear() === now.getFullYear()
    ? formatMonthDay(input)
    : formatDateLong(input);

/**
 * 요일 형식 — International Design 날짜 표 "요일": ko "10월 25일 (일)" / en "Sun, Oct 25"(`E, MMM d`).
 * 다른 해면 표준에 요일을 붙인다 — ko "2025년 10월 25일 (토)" / en "Sat, Oct 25, 2025". `now` 는 시험용(올해를 고정한다).
 */
export const formatMonthDayDow = (
  input: Date | string,
  now: Date = new Date(),
): string => {
  const d = toDate(input);
  const otherYear = d.getFullYear() !== now.getFullYear();
  if (isEnLocale())
    return format(d, otherYear ? "EEE, MMM d, yyyy" : "EEE, MMM d", {
      locale: enUS,
    });
  const md = `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW_KO[d.getDay()]})`;
  return otherYear ? `${d.getFullYear()}년 ${md}` : md;
};

/**
 * ko "M월 D일 수요일" / en "Jul 8, Wednesday". 다이얼로그 타이틀 등 전체 요일명.
 * 올해가 아니면 연도를 붙인다(formatMonthDayDow 와 같은 이유).
 */
export const formatMonthDayWeekday = (input: Date | string): string => {
  const d = toDate(input);
  const otherYear = d.getFullYear() !== new Date().getFullYear();
  if (isEnLocale())
    return format(d, otherYear ? "MMM d, yyyy, EEEE" : "MMM d, EEEE", {
      locale: enUS,
    });
  const md = `${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW_KO[d.getDay()]}요일`;
  return otherYear ? `${d.getFullYear()}년 ${md}` : md;
};

/** ko "Y년 M월" / en "MMM yyyy"(예: "Jul 2026"). */
export const formatYearMonth = (input: Date | string): string => {
  const d = toDate(input);
  if (isEnLocale()) return format(d, "MMM yyyy", { locale: enUS });
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월`;
};

/**
 * 점 표기 연·월 — ko "2026. 1."(0 을 채우지 않고 마지막 [월] 뒤에도 점, DESIGN.md International 날짜 "점") / en "Jan 2026"(점 표기는 한국어 전용).
 * 표 · 목록 끝처럼 좁은 칸의 연월(저축 목표 마감 등).
 */
export const formatYearMonthDot = (input: Date | string): string => {
  const d = toDate(input);
  if (isEnLocale()) return format(d, "MMM yyyy", { locale: enUS });
  return `${d.getFullYear()}. ${d.getMonth() + 1}.`;
};

/**
 * 기간 줄 — ko "11월 2일~11월 8일" / en "Nov 2–8"(올해 줄임, 0 채움 없음, 구간 기호는 앞뒤를 붙인다). 구간 기호는 로케일 문구
 * (`ds` datePicker.rangeSeparator)에서 읽는다 — 코드에 직접 쓰지 않는다(DESIGN.desk.md 구간).
 * 두 끝 중 하나라도 올해가 아니면 두 끝 모두 연도를 붙인다("2025년 12월 29일~2026년 1월 4일"). ds 날짜 고르기 칸 값
 * ([formatRangeValue])과 같은 한 벌이다 — 앱 `dateRange` 와 같다. `now` 는 시험용(올해를 고정한다).
 */
export const formatDateRange = (
  from: Date | string,
  to: Date | string,
  now: Date = new Date(),
): string => formatRangeValue({ start: toDate(from), end: toDate(to) }, now);

/** 구간에 올해가 아닌 날이 하나라도 있나 — 있으면 두 끝 모두 연도를 붙인다([formatDateRange] 와 같은 규칙). `now` 는 시험용 */
export const rangeNeedsYear = (
  from: Date | string,
  to: Date | string,
  now: Date = new Date(),
): boolean =>
  [from, to].some((d) => toDate(d).getFullYear() !== now.getFullYear());

/** 기간의 세 조각(앞 · 구간 기호 · 뒤) — 구간 기호 뒤에서만 줄을 바꿀 때. [formatDateRange] 와 같은 규칙 */
export const formatDateRangeParts = (
  from: Date | string,
  to: Date | string,
  now: Date = new Date(),
) => rangeParts({ start: toDate(from), end: toDate(to) }, now);

/**
 * 해가 다른 직접 기간의 한 줄 — 두 자리 연도(결정 7C, 2026-11-10): ko "25. 11. 10.~26. 11. 10." / en "Nov 10, '25–Nov 10, '26"(앱과 같은 꼴).
 * 구간 기호는 로케일 문구(`ds` datePicker.rangeSeparator) · 날짜 꼴은 로케일별 — 둘을 따로 둔다.
 * 날짜 안 공백은 줄바꿈 금지(NBSP). 쓰는 곳(통계 기간 버튼)은 한 줄 라벨이라 끊을 자리를 두지 않는다 — 넘치면 버튼이 끝을 "…" 로
 * 줄인다(button.md "긴 라벨"). 글에 U+200B 를 넣지 않는다(이름 · 고른 글에 섞인다 — 끊을 자리는 ds breakPoint 로만).
 * 같은 해 기간은 이 함수를 쓰지 않는다([formatDateRange] 의 올해 줄임 그대로).
 */
export const formatDateRangeShortYear = (
  from: Date | string,
  to: Date | string,
): string => {
  const one = (input: Date | string) => {
    const d = toDate(input);
    if (isEnLocale())
      return format(d, "MMM d, ''yy", { locale: enUS }).replace(/ /g, "\u00a0");
    return `${format(d, "yy")}.\u00a0${d.getMonth() + 1}.\u00a0${d.getDate()}.`;
  };
  return `${one(from)}${dsText("datePicker.rangeSeparator")}${one(to)}`;
};

/**
 * 월 눈금 — 월만(ko "1월" · en "Jan", 0 을 채우지 않는다). 눈금 사이에 해가 바뀌면 **해가 바뀌는 첫 눈금에만** 연월
 * (ko "2026. 1." · en "Jan 2026") — 스펙 chart.md "날짜 · 시각 눈금". 통계 추이 · 순자산 추이 같은 월별 차트의 가로 눈금.
 * 예전엔 해가 섞이면 눈금마다 연도를 붙여 글이 길어지고 "2026. 10. 2026. 11." 처럼 맞붙었다(QA B5-2).
 */
export const formatMonthTicks = (
  rows: readonly { year: number; month: number }[],
): string[] =>
  rows.map((r, i) =>
    i > 0 && r.year !== rows[i - 1]!.year
      ? formatYearMonthDot(new Date(r.year, r.month - 1, 1))
      : formatMonthShort(r.month),
  );

/**
 * 월 가로 눈금 — 차트가 **보이는 눈금**에 연도를 붙이도록 월 글 · 연월 글 · 해를 함께 넘긴다(ds `chartXAxisProps`).
 * 눈금이 촘촘해 사이 눈금을 건너뛰면 해가 바뀌는 칸이 빠질 수 있어, 연도는 차트가 남긴 눈금 목록을 보고 붙인다.
 */
export const monthAxisTicks = (
  rows: readonly { year: number; month: number }[],
): { label: string; yearLabel: string; year: number }[] =>
  rows.map((r) => ({
    label: formatMonthShort(r.month),
    yearLabel: formatYearMonthDot(new Date(r.year, r.month - 1, 1)),
    year: r.year,
  }));

/**
 * 일별 눈금 — 점 표기(연도 없이, 0 을 채우지 않는다): ko "11. 5." / en "Nov 5".
 * `withYear` 는 해가 바뀌는 첫 눈금에만 준다: ko "2026. 1. 1." / en "Jan 1, 2026". 앱과 같다.
 */
export const formatDailyTick = (
  input: Date | string,
  withYear = false,
): string => {
  const d = toDate(input);
  if (isEnLocale())
    return format(d, withYear ? "MMM d, yyyy" : "MMM d", { locale: enUS });
  const md = `${d.getMonth() + 1}. ${d.getDate()}.`;
  return withYear ? `${d.getFullYear()}. ${md}` : md;
};

/** 일별 가로 눈금 하나 — 날 글 · 연도 붙은 날 글 · 해(ds `chartXAxisProps` 가 보이는 눈금에만 연도를 붙인다) */
export const dailyAxisTick = (
  d: Date,
): { label: string; yearLabel: string; year: number } => ({
  label: formatDailyTick(d),
  yearLabel: formatDailyTick(d, true),
  year: d.getFullYear(),
});

/**
 * 요일 · 시각 — International Design 날짜 표 "요일 · 시각": ko "11월 7일 (토) 오전 9:05" / en "Sat, Nov 7 at 9:05 AM".
 * 다른 해면 연도를 붙인다 — ko "2025년 11월 7일 (금) 오전 9:05" / en "Fri, Nov 7, 2025 at 9:05 AM". `now` 는 시험용.
 */
export const formatDateDowTime = (
  input: Date,
  now: Date = new Date(),
): string => {
  if (isEnLocale()) {
    const otherYear = input.getFullYear() !== now.getFullYear();
    return format(
      input,
      // 시각과 AM/PM 사이는 U+00A0(joinDayPeriod 와 같은 묶음)
      otherYear
        ? "EEE, MMM d, yyyy 'at' h:mm\u00a0a"
        : "EEE, MMM d 'at' h:mm\u00a0a",
      { locale: enUS },
    );
  }
  return `${formatMonthDayDow(input, now)} ${format(input, "a h:mm", { locale: ko })}`;
};

/**
 * 날짜 글 + 시각 글을 한 값으로 — International Design 날짜 표 "요일 · 시각"(`E, MMM d 'at' h:mm a`)의 이음.
 * en 은 "Sat, Dec 5 at 6:05 PM" — "at" 앞뒤는 보통 띄어쓰기(U+00A0 은 시각과 AM/PM 사이만, 시각 글이 이미 묶어 온다).
 * ko 는 띄어 붙인다 "12월 5일 (토) 오후 6:05". 날짜 · 시각 글은 부르는 쪽이 로케일 포맷터로 만든다.
 * `en` 은 언어를 인자로 받는 쪽(일정 줄 eventLineParts)이 그 언어로 고를 때만 준다 — 기본은 i18n 현재 언어.
 */
export const joinDateTime = (
  date: string,
  time: string,
  en: boolean = isEnLocale(),
): string => (en ? `${date} at ${time}` : `${date} ${time}`);

/** 서버 `[UTC]` 시각 → [formatDateDowTime]. 못 읽으면 null(부르는 쪽이 원문으로 폴백). */
export const formatServerDateDowTime = (
  iso: string | null | undefined,
  now: Date = new Date(),
): string | null => {
  const d = parseServerUtc(iso);
  return d ? formatDateDowTime(d, now) : null;
};

/** ko "Y년" / en "Y". 연도 number 직접 허용. */
export const formatYear = (input: Date | string | number): string => {
  const y = typeof input === "number" ? input : toDate(input).getFullYear();
  return isEnLocale() ? String(y) : `${y}년`;
};

/** ko "Y년 Q분기" / en "Q{q} yyyy"(예: "Q3 2026"). */
export const formatYearQuarter = (input: Date | string): string => {
  const d = toDate(input);
  const q = Math.floor(d.getMonth() / 3) + 1;
  return isEnLocale()
    ? `Q${q} ${d.getFullYear()}`
    : `${d.getFullYear()}년 ${q}분기`;
};

/** 단월 라벨 — ko "M월"(0 을 채우지 않는다) / en "MMM"(Jul). 월 number(1~12) 직접 허용. */
export const formatMonthShort = (input: Date | string | number): string => {
  if (isEnLocale()) {
    const d =
      typeof input === "number" ? new Date(2000, input - 1, 1) : toDate(input);
    return format(d, "MMM", { locale: enUS });
  }
  const m = typeof input === "number" ? input : toDate(input).getMonth() + 1;
  return `${m}월`;
};

/**
 * 서버가 준 `[UTC]` 시각을 [Date] 로 읽는다.
 *
 * 백엔드는 `LocalDateTime` 을 시간대 없이 직렬화한다 — `2026-08-24T10:30:00`.
 * JS 는 시간대 표시가 없는 date-time 문자열을 **로컬**로 읽으므로(ES2015+),
 * 그대로 `new Date(s)` 하면 UTC 값이 로컬 시각으로 둔갑해 KST(+9)에서는 방금
 * 일어난 일이 "9시간 전" 으로 보인다. 그래서 UTC 로 못 박고 읽는다.
 *
 * 이미 `Z` 나 오프셋이 붙어 오면 그대로 존중한다 — 서버가 나중에 형식을 바꿔도
 * 이 함수가 두 번 보정하지 않는다.
 *
 * **시각이 있는 입력 전용이다.** 서버 `LocalDateTime` 필드(`...T10:30:00`)만 넣는다 —
 * `'2026-08-24'` 같은 날짜만 문자열은 이 함수 대상이 아니다. 웹 V8 은 `'2026-08-24Z'` 를
 * UTC 자정으로 받아 주지만 앱의 `DateTime.tryParse` 는 같은 값을 거부해 `null` 을 낸다.
 * 같은 데이터가 웹에선 날짜로, 앱에선 빈칸으로 갈리므로 계약을 여기서 닫는다.
 *
 * 날짜만 필드(`expenseDate`·`transferDate`·캘린더 `startDate`/`endDate`)는 사용자가 입력한
 * **벽시계**라 애초에 UTC 변환 대상이 아니다 — `slice(0, 10)` 으로 그대로 쓴다.
 * '지금이 며칠인가' 가 필요하면 [todayLocalKey] 를 쓴다.
 */
/**
 * `'YYYY-MM-DD'` · `'YYYYMMDD'` — Java `LocalDate`. 시간대가 없는 벽시계 날짜다.
 * 앱 `date.dart` 의 `_dateOnly` 와 **같은 정규식**이어야 한다.
 */
const DATE_ONLY = /^[+-]?\d{4,6}-?\d{2}-?\d{2}$/;

export const parseServerUtc = (iso: string | null | undefined): Date | null => {
  if (!iso) return null;
  // 날짜만 오면 거부한다. V8 은 `'2026-08-24Z'` 를 UTC 자정으로 받아 주는데, 그걸 로컬로
  // 옮기면 KST(+9)에서는 날짜가 그대로라 멀쩡해 보이고 UTC 뒤쪽(-05:00)에서만 하루 밀린다.
  // 개발 기기에서 안 드러나는 종류의 오차라 여기서 끊는다. 앱은 같은 입력에 null 을 낸다.
  if (DATE_ONLY.test(iso)) return null;
  const hasZone = iso.endsWith("Z") || /[+-]\d{2}:?\d{2}$/.test(iso);
  const d = new Date(hasZone ? iso : `${iso}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
};

const pad2 = (n: number): string => String(n).padStart(2, "0");

/**
 * 서버가 준 `[UTC]` 시각 → **로컬** 'YYYY-MM-DD'. 못 읽으면 null.
 *
 * 문자열을 `slice(0, 10)` 으로 자르면 UTC 날짜가 그대로 나온다 — KST(+9) 새벽 0~9시에
 * 일어난 일이 전날로 찍혀, 로컬 달력으로 만든 '오늘'·요일 칸과 하루씩 어긋난다.
 * 그래서 [parseServerUtc] 로 읽고 로컬 달력으로 다시 조립한다.
 *
 * 자르기 대신 파싱이라 낙관적 업데이트가 캐시에 넣는 `Z` 붙은 문자열
 * (`new Date().toISOString()`)도 같은 값으로 읽힌다 — 낙관적 렌더와 재조회 렌더가
 * 갈리지 않는다.
 *
 * [parseServerUtc] 의 계약을 그대로 물려받는다 — **시각이 있는 입력 전용**이다.
 */
export const toLocalDateKey = (
  iso: string | null | undefined,
): string | null => {
  const d = parseServerUtc(iso);
  if (!d) return null;
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

/**
 * **로컬** 달력 기준 오늘 'YYYY-MM-DD'.
 *
 * `new Date().toISOString().slice(0, 10)` 은 UTC 날짜라 KST(+9) 00:00~09:00 에는 어제가
 * 나온다. 앱은 '오늘' 을 전부 `DateTime.now()`(로컬)로 잡으므로 그 9시간 동안 앱과 웹의
 * '오늘' 이 갈린다 — 기본 거래일이 하루 이르게 **저장되고**(벽시계 필드라 서버가 안
 * 고쳐 준다), 전일 종가로 어제 봉 대신 그제 봉을 집는다.
 *
 * 서버가 준 시각을 로컬 날짜로 읽는 [toLocalDateKey] 와 짝이다 — 이쪽은 '지금이 며칠인가'
 * 를 묻고, 저쪽은 '이 값이 며칠인가' 를 묻는다. 둘 다 로컬 달력 한 벌만 본다.
 */
export const todayLocalKey = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

/**
 * `'YYYY-MM-DD'`(벽시계 LocalDate) → **로컬** 자정 Date. 못 읽으면 null.
 *
 * `new Date('YYYY-MM-DD')` 는 스펙상 UTC 자정 파싱이라, 이어지는 로컬 getter
 * (getDay/getDate/setDate)와 축이 어긋난다 — UTC 뒤쪽 타임존에서 하루 밀리고
 * KST 에서만 우연히 맞는다. 벽시계 날짜 문자열을 Date 로 읽을 때는 이걸 쓴다.
 */
export const parseLocalDate = (iso: string | null | undefined): Date | null => {
  if (!iso) return null;
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  const dt = new Date(y, m - 1, d);
  return Number.isNaN(dt.getTime()) ? null : dt;
};

/** Date → 로컬 달력 'YYYY-MM-DD'. [todayLocalKey] 의 임의 시점 판. */
export const localDateKey = (d: Date): string =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export {
  format,
  parseISO,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addMonths,
  subMonths,
  addWeeks,
  subWeeks,
  addDays,
  subDays,
  isToday,
  isSameDay,
  isSameMonth,
};
