/**
 * 매매 하한 — 자산을 만든 시각(시작 잔액 INIT 앵커)보다 이른 매매는 적을 수 없다(사용자 결정 2026-12-03).
 *
 * 그 앞의 예수금 흐름은 시작 잔액 앵커에 가려 잔액에 안 잡힌다(QA — 19:13 에 만든 계좌에 같은 날 10:00 매매를 넣으니
 * 예수금이 0 으로 남았다). 그래서 서버는 생성 · 미리보기를 400(AST_046)으로 막고, 미리보기가 하한(`earliestTradeAt`)을 준다.
 * 같은 시각은 된다. 시각은 모두 사용자 시계 `yyyy-MM-ddTHH:mm` 라 글자 그대로 견준다(자산의 `createAt` 은 UTC 라 쓰지 않는다).
 */

import { parseISO } from "date-fns";
import type { TFunction } from "i18next";
import { minuteKey } from "@/shared/hooks/use-minute-key";
import { formatDateDowTime } from "@/shared/lib/date";

/** 자산을 만든 시각보다 이른 매매 — 코드로만 가른다. 서버 문구(`message`)는 화면에 쓰지 않는다(시각이 "2026-12-22 14:00" 꼴이다) */
export const TRADE_BEFORE_ASSET_CREATED = "AST_046";

/** 서버의 지금보다 5분 넘게 늦은 매매 — 폼은 지금 뒤를 고르지 못하게 하므로 기기 시계가 빠를 때만 온다 */
export const TRADE_IN_FUTURE = "AST_047";

/** `earliestTradeAt`("2026-12-03T19:13:00") → 폼의 거래일시와 같은 꼴 "2026-12-03T19:13". 없거나 꼴이 다르면 null(제한 없음) */
export function tradeFloorKey(earliest?: string | null): string | null {
  if (!earliest) return null;
  const key = earliest.slice(0, 16);
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(key) ? key : null;
}

/** 하한보다 이른 거래일시는 하한으로 올린다 — 같은 시각 · 이후는 그대로(같은 시각은 허용) */
export function liftToTradeFloor(
  tradeDate: string,
  floorKey: string | null,
): string {
  return floorKey != null && tradeDate < floorKey ? floorKey : tradeDate;
}

/**
 * 지금(기기 시계)보다 늦은 거래일시는 지금으로 내린다 — 지금 · 이전은 그대로(QA 12-30 1번 — 매매 일시는 지금까지만).
 *
 * 아직 하지 않은 매매라 적을 일이 없고, 받으면 보유는 바로 바뀌는데 예수금은 그 시각에야 빠져 그 사이 순자산이 부푼다.
 * 서버도 지금 뒤를 400(AST_047)으로 거절한다 — 기기 시계가 조금(5분 안) 빠른 몫은 서버가 지금으로 받는다.
 * 꼴은 폼의 거래일시와 같은 "yyyy-MM-ddTHH:mm" 이라 글자 그대로 견준다. `now` 는 시험용.
 */
export function capToTradeNow(
  tradeDate: string,
  now: Date = new Date(),
): string {
  const nowKey = minuteKey(now);
  return tradeDate > nowKey ? nowKey : tradeDate;
}

function errorCode(error: unknown): unknown {
  const data = (error as { response?: { data?: unknown } } | null | undefined)
    ?.response?.data as { code?: unknown } | undefined;
  return data?.code;
}

/** 오류가 AST_046(자산을 만든 시각보다 이른 매매)인가 */
export function isTradeBeforeCreated(error: unknown): boolean {
  return errorCode(error) === TRADE_BEFORE_ASSET_CREATED;
}

/**
 * AST_046 의 날짜 칸 오류 글 — 화면이 직접 쓴다(디자인시스템 판정 2026-12-22). AST_046 이 아니면 null.
 *
 * 하한이 있으면 그 시각을 "요일 · 시각" 표기로(ko "12월 22일 (화) 오후 2:00" · en "Tue, Dec 22 at 2:00 PM", 다른 해면 연도) —
 * 하한은 사용자 시계라 시간대를 옮기지 않고 읽는다. 하한이 없으면 고정 문구 — 서버 글로 되돌아가지 않는다.
 * `now` 는 시험용(올해를 고정한다).
 */
export function tradeFloorErrorText(
  error: unknown,
  floorKey: string | null,
  t: TFunction,
  now: Date = new Date(),
): string | null {
  if (!isTradeBeforeCreated(error)) return null;
  if (floorKey == null) return t("trade.floorErrorNoTime");
  return t("trade.floorError", {
    when: formatDateDowTime(parseISO(floorKey), now),
  });
}

/**
 * 거래 일시 짝 아래에 설 오류 글 — 하한보다 이른 매매(AST_046)와 지금보다 늦은 매매(AST_047). 둘 다 아니면 null.
 * AST_047 도 화면이 직접 쓴다(디자인시스템 판정 2026-12-30) — 지금 뒤는 고를 수 없으니 기기의 날짜와 시각을 보라고 한다.
 */
export function tradeDateErrorText(
  error: unknown,
  floorKey: string | null,
  t: TFunction,
  now: Date = new Date(),
): string | null {
  return errorCode(error) === TRADE_IN_FUTURE
    ? t("trade.futureError")
    : tradeFloorErrorText(error, floorKey, t, now);
}
