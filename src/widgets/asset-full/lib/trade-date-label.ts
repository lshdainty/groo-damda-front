import { formatTimeValue } from "@/shared/ds/time-picker";
import { formatMonthDayDow, joinDateTime } from "@/shared/lib/date";

/**
 * 매매 상세의 "거래 일시" 값 — 거래 상세 머리(dateTimeLabel)와 같은 꼴, International Design 날짜 표 "요일 · 시각":
 * ko "12월 5일 (토) 오후 6:05"(다른 해면 "2025년 12월 5일 (금) 오전 9:05") · en "Sat, Dec 5 at 6:05 PM"(다른 해면
 * "Sat, Dec 5, 2025 at 6:05 PM" — `E, MMM d 'at' h:mm a`). 시각은 모든 화면에서 12시간 — 공용 formatTimeValue(en 은 숫자와
 * AM/PM 사이 U+00A0). 매매 시각은 폼에서 고른 값이라 00:00 도 그대로("오전 12:00") 보인다. 못 읽는 값은 원문 그대로.
 */
export function tradeDateLabel(raw: string, now: Date = new Date()): string {
  const day = raw.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return raw;
  const date = formatMonthDayDow(day, now);
  const time = raw.slice(11, 16);
  if (!/^\d{2}:\d{2}$/.test(time)) return date;
  return joinDateTime(
    date,
    formatTimeValue({
      hour: Number(time.slice(0, 2)),
      minute: Number(time.slice(3, 5)),
    }),
  );
}
