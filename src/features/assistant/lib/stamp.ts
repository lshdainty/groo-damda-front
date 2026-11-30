import { formatTimeValue } from "@/shared/ds/time-picker";
import {
  formatDateLong,
  formatMonthDay,
  parseServerUtc,
} from "@/shared/lib/date";

/**
 * 동의 · 키 등록 시각 — 올해는 "11월 30일 오후 2:02", 다른 해는 표준 날짜(메모 수정 시각과 같은 규칙 · 앱과 한 벌).
 * 서버가 오프셋 없는 `[UTC]` 로 주므로 [parseServerUtc] 로 읽는다. 못 읽으면 "".
 */
export function formatAssistantStamp(
  iso: string | null | undefined,
  now: Date = new Date(),
): string {
  const d = parseServerUtc(iso);
  if (!d) return "";
  if (d.getFullYear() !== now.getFullYear()) return formatDateLong(d);
  return `${formatMonthDay(d)} ${formatTimeValue(d)}`;
}
