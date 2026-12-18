import { dsLanguage } from "@/shared/ds/i18n";
import { formatTimeValue } from "@/shared/ds/time-picker";
import { formatMonthDayDow, joinDateTime } from "@/shared/lib/date";

/**
 * 매매 상세의 "거래 일시" 값 — ko 는 지금 그대로 "2026-12-05 18:05", en 은 거래 상세 머리와 같은 꼴 "Sat, Dec 5 at 6:05 PM"
 * (다른 해면 "Sat, Dec 5, 2025 at 6:05 PM" — International Design 날짜 표 `E, MMM d 'at' h:mm a`). en 시각은 12시간 · 숫자와 AM/PM 사이 U+00A0 — 공용 formatTimeValue
 * (디자인시스템 판정 2026-12-16, #759 가 가계부 줄에 적용). 매매 시각은 폼에서 고른 값이라 00:00 도 그대로 보인다.
 */
export function tradeDateLabel(raw: string, now: Date = new Date()): string {
  const plain = raw.slice(0, 16).replace("T", " ");
  if (!dsLanguage().startsWith("en")) return plain;
  const day = raw.slice(0, 10);
  if (day.length !== 10) return plain;
  const date = formatMonthDayDow(day, now);
  const time = raw.length >= 16 ? raw.slice(11, 16) : "";
  if (!/^\d{2}:\d{2}$/.test(time)) return date;
  return joinDateTime(
    date,
    formatTimeValue({
      hour: Number(time.slice(0, 2)),
      minute: Number(time.slice(3, 5)),
    }),
  );
}
