/*
 * 시장 날짜 — "오늘" 은 그 시장의 거래일이다(미국은 뉴욕 날짜).
 *
 * 1d 봉은 현지 자정 고정이라 미국 종목은 America/New_York 로 가른다 — 한국 날짜로 가르면 한국 새벽(미국 장중)에
 * 오늘 봉이 "오늘 아님" 이 된다(상세 "오늘 시세" 띠가 한국 자정 뒤에 사라지던 결함, 검수 M7).
 */

const HAS_OFFSET = /(Z|[+-]\d{2}:?\d{2})$/;

/** 그 시각의 tz 날짜 'YYYY-MM-DD' — 오프셋이 있으면 순간을 tz 로, 없으면 쓰인 날짜 그대로 */
export function dateKeyIn(ts: string, tz: string): string {
  if (!HAS_OFFSET.test(ts)) return ts.slice(0, 10);
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts.slice(0, 10);
  return d.toLocaleDateString("sv-SE", { timeZone: tz });
}

/** 지금 tz 의 오늘 'YYYY-MM-DD' */
export const todayKeyIn = (tz: string, now: Date = new Date()): string =>
  now.toLocaleDateString("sv-SE", { timeZone: tz });

export const KR_TZ = "Asia/Seoul";
export const US_TZ = "America/New_York";
