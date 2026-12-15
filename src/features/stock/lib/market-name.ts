/*
 * 거래소 · 시장 이름 — 사용자 말(나스닥 · 뉴욕 · 코스피 …) 한 표.
 *
 * 종목 마스터는 시장(`marketCode` — `US` · `KOSPI` …)과 거래소(`exchangeCode` — 미국은 `NASDAQ` · `NYSE` ·
 * `NYSE_AMERICAN` · `CBOE` · `OTC` · `TXSE`, 그 밖은 시장과 같은 값)를 나란히 준다. 토스 종목 정보
 * (StockInfo.market)는 시장 이름 글(`NASDAQ` · `NYSE` · `AMEX` · `KOSPI` · `KR_ETC` · `US_ETC`)을 준다.
 * 두 갈래를 같은 사용자 말로 모은다 — 토스의 `AMEX` 만 거래소 코드 `NYSE_AMERICAN` 으로 접는다.
 * 표는 로케일 키 `stocks:market.*`(ko · en)이고 모르는 코드만 원문을 그대로 보인다 — 코드를 화면에 쓰지 않는다.
 * 출처: 토스 OpenAPI `StockInfo.market` enum · 종목 마스터 `marketCode` · `exchangeCode`.
 */

/** 시장 이름 글 → 거래소 코드(로케일 키 쪽) */
const ALIAS: Record<string, string> = {
  AMEX: "NYSE_AMERICAN",
};

/** 로케일 키(`market.*`) 에 쓸 코드 — 별칭을 거래소 코드로 접는다 */
export const marketCodeOf = (code: string): string => ALIAS[code] ?? code;

type MarketT = (key: string, opts?: { defaultValue: string }) => string;

/** 사용자 말 한 이름 — 모르는 코드는 원문. `t` 는 stocks 네임스페이스 */
export function marketName(
  t: MarketT,
  code: string | null | undefined,
): string {
  if (!code) return "";
  return t(`market.${marketCodeOf(code)}`, { defaultValue: code });
}

/**
 * 종목 마스터를 거친 종목의 시장 표시 — 거래소가 있으면 거래소(나스닥 · 뉴욕 …), 없으면 시장.
 * 미국은 시장이 `US` 하나라 거래소를 먼저 본다. 거래소를 아직 못 채운 행 · 옛 서버면 시장으로 보인다.
 */
export function exchangeName(
  t: MarketT,
  item: { exchangeCode?: string | null; marketCode?: string | null },
): string {
  return marketName(t, item.exchangeCode ?? item.marketCode);
}
