/**
 * 매매 하한 — 자산을 만든 시각(시작 잔액 INIT 앵커)보다 이른 매매는 적을 수 없다(사용자 결정 2026-12-03).
 *
 * 그 앞의 예수금 흐름은 시작 잔액 앵커에 가려 잔액에 안 잡힌다(QA — 19:13 에 만든 계좌에 같은 날 10:00 매매를 넣으니
 * 예수금이 0 으로 남았다). 그래서 서버는 생성 · 미리보기를 400(AST_046)으로 막고, 미리보기가 하한(`earliestTradeAt`)을 준다.
 * 같은 시각은 된다. 시각은 모두 사용자 시계 `yyyy-MM-ddTHH:mm` 라 글자 그대로 견준다(자산의 `createAt` 은 UTC 라 쓰지 않는다).
 */

/** 자산을 만든 시각보다 이른 매매 — 서버가 요청 언어로 만든 문구(`message`)를 날짜 칸 오류 글로 그대로 보인다 */
export const TRADE_BEFORE_ASSET_CREATED = "AST_046";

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

/** 오류가 AST_046 이면 서버 문구, 아니면 null */
export function tradeBeforeCreatedMessage(error: unknown): string | null {
  const data = (error as { response?: { data?: unknown } } | null | undefined)
    ?.response?.data as { code?: unknown; message?: unknown } | undefined;
  return data?.code === TRADE_BEFORE_ASSET_CREATED &&
    typeof data.message === "string" &&
    data.message.trim().length > 0
    ? data.message
    : null;
}
