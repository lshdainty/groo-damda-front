import { formatTimeValue } from "@/shared/ds/time-picker";
import type { MarketStatus } from "../api/securitiesApi";

/*
 * 장 상태 줄(폰 시장 띠 · 데스크톱 상태 줄)의 글 — 서버 장 상태(`/v1/securities/market-status`)를 글로 옮긴다.
 *
 * 예전엔 토스 장 일정(세션 시각)을 화면이 지금 시각과 견줘 셈했고, 나무는 대표 종목 시세에 딸려 온 상태를 읽었다.
 * 이제 두 증권사 모두 서버가 같은 어휘(`SecuritiesMarketState`)로 판정해 준다 — 화면은 글만 고른다.
 * 보이는 시각은 한국 시각이다(이 제품의 사용자는 한국에 있다).
 */

/**
 * 'HH:MM' → 오전 · 오후 12시간 글("오후 1:00" · en "1:00 PM"). 시각은 모든 화면에서 12시간이고 초는 쓰지 않는다
 * (DESIGN.md International Design — 체결 시각도 분까지, 같은 분 체결은 줄 차례가 순서다). 읽지 못하면 받은 글 그대로.
 */
export function clock12(t: string): string {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(t);
  if (!m) return t;
  return formatTimeValue({ hour: Number(m[1]), minute: Number(m[2]) });
}

/**
 * 체결 시각 → "오후 12:59". 오프셋이 붙어 오면(`…+09:00` · `…-04:00` · `Z`) 그 순간을 한국 시각으로 읽는다 — 장 상태와 같은
 * 기준이라 거래소 현지 시각(나무 미국 `-04:00`)이 "오전 10:30" 으로 보이지 않는다. 오프셋이 없으면 쓰인 벽시계 그대로
 * (한국 시각이라고 보는 것 — 서버 응답으로 확정 못 한 값은 결과표에 "미확인"). 읽지 못하면 원문.
 */
export function tradeClock(ts: string | null | undefined): string {
  if (!ts) return "";
  if (/(Z|[+-]\d{2}:?\d{2})$/.test(ts)) {
    const d = new Date(ts);
    if (!Number.isNaN(d.getTime())) return clock12(clockAt(d));
  }
  const m = /(\d{2}:\d{2})(?::\d{2})?/.exec(ts);
  return m ? clock12(m[1]!) : ts;
}

/** 보이는 시각의 기준 — 이 제품의 사용자는 한국에 있고 토스 달력도 한국 시각이다 */
export const DISPLAY_TZ = "Asia/Seoul";

/** 어느 순간의 tz 시각 'HH:MM' */
export function clockAt(at: Date, tz: string = DISPLAY_TZ): string {
  const p = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(at);
  const h = p.find((x) => x.type === "hour")?.value ?? "00";
  const m = p.find((x) => x.type === "minute")?.value ?? "00";
  return `${h}:${m}`;
}

/** 장 상태 줄 한 칸의 글 — 열림(점 fg-positive)은 정규장뿐이다 */
export type MarketLine = { open: boolean; labelKey: string; time?: string };

/**
 * 서버 장 상태 → 장 상태 줄 글(I-13b 17).
 * - REGULAR → "장중 · {지금 시각}"
 * - BEFORE_OPEN → 정규장 시작 시각을 알면 "개장 {시각}", 모르면 "개장 전"
 * - CLOSED → 그 거래일에 정규장이 없으면(휴장 — 장 일정을 받았는데 세션이 없다) "휴장", 아니면 "장마감"
 * - 나머지(프리 · 애프터 · 주간 · 단일가 · 일시 마감) → 그 상태의 글
 * 상태를 모르면(null) null — 호출부가 그 시장을 그리지 않는다(상태를 지어내지 않는다). `now` 는 시험용.
 */
export function marketLineOf(
  status:
    Pick<MarketStatus, "state" | "date" | "regularOpen"> | null | undefined,
  now: Date = new Date(),
): MarketLine | null {
  switch (status?.state) {
    case "REGULAR":
      return {
        open: true,
        labelKey: "market.live",
        time: clock12(clockAt(now)),
      };
    case "BEFORE_OPEN": {
      const open = status.regularOpen ? new Date(status.regularOpen) : null;
      return open && !Number.isNaN(open.getTime())
        ? {
            open: false,
            labelKey: "market.preopen",
            time: clock12(clockAt(open)),
          }
        : { open: false, labelKey: "market.state.BEFORE_OPEN" };
    }
    case "CLOSED":
      return status.date && !status.regularOpen
        ? { open: false, labelKey: "market.holiday" }
        : { open: false, labelKey: "market.afterClose" };
    case "PRE":
    case "AFTER":
    case "DAYTIME":
    case "SINGLE_PRICE":
    case "HALTED":
      return { open: false, labelKey: `market.state.${status.state}` };
    default:
      return null;
  }
}

/** 장 상태 줄 한 칸 — 아직 못 받았으면(pending) 자리에 Skeleton, 못 받았거나 모르면(null) 그 시장을 뺀다 */
export type MarketLookup =
  (MarketLine & { pending?: false }) | { pending: true } | null;

/**
 * 장 상태 질의 하나 → 줄 한 칸.
 * - 받았다 → 글(상태를 모르면 null)
 * - 아직이다 → pending
 * - 실패했고 받아 둔 값도 없다 → null (그 시장만 줄에서 뺀다 — "휴장" 으로 지어내지 않는다)
 */
export function marketLookup(q: {
  data?: MarketStatus;
  isError: boolean;
}): MarketLookup {
  if (q.data !== undefined) return marketLineOf(q.data);
  return q.isError ? null : { pending: true };
}
