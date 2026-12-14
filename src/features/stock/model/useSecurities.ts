/**
 * 증권사 무관 조회 훅 — 증권 화면(토스 · 나무 탭) · 가계부 자산이 같은 훅으로 같은 모양을 받는다.
 *
 * 화면 탭은 `broker` 인자로 가른다. 응답 모양은 증권사와 무관하고, **증권사마다 다른 것은 되풀이 주기뿐**이다 —
 * 서버 시세 캐시의 신선 기간이 증권사마다 달라서다(나무 20초 · 토스 5초, 백엔드 `SecuritiesCacheProperties`).
 * 서버 캐시보다 짧게 조르면 캐시에 맞고 되돌아오는 요청만 늘고 상류 호출은 안 줄어든다.
 *
 * 되풀이 호출은 화면이 보일 때만 돈다 — react-query 의 `refetchIntervalInBackground` 기본값(false)이 그 일을 한다.
 * 모든 질의는 `retry: false` — 실패는 그 자리가 말하고 다시 시도는 사용자가 누른다.
 */
import { POLL_META } from "@/shared/api";
import { useQuery } from "@tanstack/react-query";
import { securitiesKeys } from "@/shared/config";
import {
  securitiesApi,
  type CandleInterval,
  type MarketRegion,
  type SecuritiesBroker,
} from "../api/securitiesApi";

const COMMON = { retry: false, refetchOnWindowFocus: false } as const;

/**
 * 증권사별 되풀이 주기(ms). `false` 는 되풀이하지 않는다.
 * - 관심 시세 — 나무는 서버 캐시(20초)보다 긴 30초, 토스는 10초.
 * - 보유 — 나무는 원화 · 달러 잔고 두 콜이라(사용자당 초당 4건) 되풀이하지 않고, 토스는 평가액을 10초마다.
 * - 예수금 — 토스 주문 가능 금액은 60초마다, 나무는 들어올 때 한 번.
 */
export const POLL: Record<
  SecuritiesBroker,
  { watch: number; holdings: number | false; cash: number | false }
> = {
  TOSS: { watch: 10_000, holdings: 10_000, cash: 60_000 },
  NAMU: { watch: 30_000, holdings: false, cash: false },
};

// ---- 시세 · 환율 --------------------------------------------------------------

/**
 * 시세 다건 질의 한 벌 — 관심 그룹(50 씩 묶음)과 자산 화면이 같은 키 규칙을 쓴다.
 * `broker` 를 안 주면 서버가 사용자의 기본 증권사로 고른다(가계부 자산).
 */
export const securitiesPricesQuery = (
  symbols: string[],
  opts: { broker?: SecuritiesBroker; refetchInterval: number },
) => ({
  queryKey: securitiesKeys.prices(opts.broker, symbols),
  queryFn: () => securitiesApi.getPrices(symbols, opts.broker),
  ...COMMON,
  refetchInterval: opts.refetchInterval,
  // 되풀이해 받는 시세 — 다시 받기 실패는 공용 스낵바가 아니라 그 자리가 알린다
  meta: POLL_META,
});

/**
 * 시세 다건. 기본 10초 폴링 — 자산 화면이 라이브로 갱신된다. 전일 종가는 응답에 실려 온다(토스도 서버가 채운다).
 */
export const useSecuritiesPrices = (
  symbols: string[],
  opts?: { broker?: SecuritiesBroker; refetchInterval?: number },
) =>
  useQuery({
    ...securitiesPricesQuery(symbols, {
      broker: opts?.broker,
      refetchInterval: opts?.refetchInterval ?? 10_000,
    }),
    enabled: symbols.length > 0,
  });

/**
 * 환율 질의 한 벌. **폴링하지 않는다** — 환율은 초 단위로 볼 값이 아니고 서버도 10분 기억한다
 * (`app.securities.cache.fx-ttl-seconds`). `gcTime` 을 늘려 화면 사이를 오가도 다시 안 묻는다.
 * 자산 화면의 통화별 조회(`useLivePrices`)와 증권 화면이 같은 설정을 쓰게 여기 한 곳에 둔다.
 */
export const securitiesExchangeRateQuery = (
  currency: string,
  broker?: SecuritiesBroker,
) => ({
  queryKey: securitiesKeys.exchangeRate(broker, currency, "KRW"),
  queryFn: () => securitiesApi.getExchangeRate(currency, "KRW", broker),
  ...COMMON,
  // 평가 환율 — 실패는 그 자리 띠가 말한다(단계 4). 공용 새로 고침 스낵바와 겹치지 않게 같은 표식
  meta: POLL_META,
  staleTime: 10 * 60_000,
  gcTime: 30 * 60_000,
});

/** 원화 환산 환율(USD). 못 구하면 rate 가 null 로 온다 */
export const useSecuritiesExchangeRate = (
  broker?: SecuritiesBroker,
  enabled = true,
) =>
  useQuery({
    ...securitiesExchangeRateQuery("USD", broker),
    enabled,
  });

/**
 * 캔들 한 페이지. 일별 표(252봉 ≈ 1년)는 차트의 1년 탭과 **같은 요청**이라 캐시가 겹친다 — 하루에 한 번 바뀌는
 * 값이라 길게 기억한다. 오늘 봉을 보려고 부르는 짧은 질의는 `refetchInterval` 로 되풀이한다.
 */
export const useSecuritiesCandles = (
  broker: SecuritiesBroker,
  symbol: string | null,
  interval: CandleInterval,
  count: number,
  opts?: { enabled?: boolean; refetchInterval?: number },
) =>
  useQuery({
    queryKey: securitiesKeys.candles(broker, symbol ?? "", interval, count),
    queryFn: () =>
      securitiesApi.getCandles(symbol!, interval, { count, broker }),
    enabled: !!symbol && (opts?.enabled ?? true),
    ...COMMON,
    staleTime: opts?.refetchInterval ? 15_000 : 5 * 60_000,
    refetchInterval: opts?.refetchInterval,
    // 되풀이해 받는 시세 — 다시 받기 실패는 공용 스낵바가 아니라 그 자리가 알린다
    meta: opts?.refetchInterval ? POLL_META : undefined,
  });

/** 일별 시세 표가 쓰는 일봉(252봉) — 차트 1년 탭과 같은 키 */
export const useDailyCandles = (
  symbol: string | null,
  broker: SecuritiesBroker,
  enabled = true,
) => useSecuritiesCandles(broker, symbol, "1d", 252, { enabled });

// ---- 종목 상세 -----------------------------------------------------------------

/** 종목 상세 시세(+ 같은 응답에 오면 호가) — 10초마다. 상세가 보일 때만 */
export const useSecuritiesQuote = (
  broker: SecuritiesBroker,
  symbol: string | null,
) =>
  useQuery({
    queryKey: securitiesKeys.quote(broker, symbol ?? ""),
    queryFn: () => securitiesApi.getQuote(symbol!, broker),
    enabled: !!symbol,
    ...COMMON,
    staleTime: 5_000,
    refetchInterval: 10_000,
    // 되풀이해 받는 시세 — 다시 받기 실패는 공용 스낵바가 아니라 그 자리가 알린다
    meta: POLL_META,
  });

/**
 * 호가 · 체결은 **고른 탭의 질의만** 켠다(`enabled`, I-13b 21) — 둘 다 늘 5초로 부르면 본인 키 호출이 두 배다.
 */
export const useSecuritiesOrderbook = (
  broker: SecuritiesBroker,
  symbol: string | null,
  enabled = true,
) =>
  useQuery({
    queryKey: securitiesKeys.orderbook(broker, symbol ?? ""),
    queryFn: () => securitiesApi.getOrderbook(symbol!, broker),
    enabled: !!symbol && enabled,
    ...COMMON,
    staleTime: 3_000,
    refetchInterval: 5_000,
    meta: POLL_META,
  });

export const useSecuritiesTrades = (
  broker: SecuritiesBroker,
  symbol: string | null,
  count = 20,
  enabled = true,
) =>
  useQuery({
    queryKey: securitiesKeys.trades(broker, symbol ?? "", count),
    queryFn: () => securitiesApi.getTrades(symbol!, broker, count),
    enabled: !!symbol && enabled,
    ...COMMON,
    staleTime: 3_000,
    refetchInterval: 5_000,
    meta: POLL_META,
  });

/** 투자자별 매매동향 — 상세를 열 때 한 번, 5분 안에는 다시 안 묻는다(일별 값 · 폴링 없음) */
export const useSecuritiesInvestors = (
  broker: SecuritiesBroker,
  symbol: string | null,
  enabled = true,
) =>
  useQuery({
    queryKey: securitiesKeys.investors(broker, symbol ?? ""),
    queryFn: () => securitiesApi.getInvestorTrading(symbol!, broker, 5),
    enabled: !!symbol && enabled,
    ...COMMON,
    staleTime: 5 * 60_000,
  });

/** 종목 기본 정보(업종 · 상장일 · 주식 수 · 시가총액 · 경고 · 거래정지). 서버가 6시간 기억한다 */
export const useSecuritiesInstruments = (
  broker: SecuritiesBroker,
  symbols: string[],
  enabled = true,
) =>
  useQuery({
    queryKey: securitiesKeys.instruments(broker, symbols),
    queryFn: () => securitiesApi.getInstruments(symbols, broker),
    enabled: enabled && symbols.length > 0,
    ...COMMON,
    staleTime: 5 * 60_000,
  });

/** 지금 장 상태 — 분 단위로 보면 된다(서버도 60초 기억한다) */
export const useMarketStatus = (
  broker: SecuritiesBroker,
  market: MarketRegion,
) =>
  useQuery({
    queryKey: securitiesKeys.marketStatus(broker, market),
    queryFn: () => securitiesApi.getMarketStatus(market, broker),
    ...COMMON,
    staleTime: 30_000,
    refetchInterval: 60_000,
    meta: POLL_META,
  });

// ---- 계좌 ---------------------------------------------------------------------

/**
 * 보유 전체(첫 사용 가능 계좌). 통화별 요약 · 원화 환산 합계는 서버가 낸다 — 나무의 원화 · 달러 잔고도 서버가 합친다.
 */
export const useSecuritiesHoldings = (broker: SecuritiesBroker) =>
  useQuery({
    queryKey: securitiesKeys.holdings(broker),
    queryFn: () => securitiesApi.getHoldings(broker),
    ...COMMON,
    staleTime: POLL[broker].holdings ? 5_000 : 30_000,
    refetchInterval: POLL[broker].holdings,
    // 실패를 그 자리 띠가 말한다(단계 4) — 공용 새로 고침 스낵바와 겹치지 않게 같은 표식
    meta: POLL_META,
  });

/** 예수금 — 주문 가능 · 예수금 줄(I-13b 18) */
export const useSecuritiesCash = (
  broker: SecuritiesBroker,
  currency: "KRW" | "USD",
) =>
  useQuery({
    queryKey: securitiesKeys.cash(broker, currency),
    queryFn: () => securitiesApi.getCash(broker, currency),
    ...COMMON,
    staleTime: 30_000,
    refetchInterval: POLL[broker].cash,
    meta: POLL_META,
  });
