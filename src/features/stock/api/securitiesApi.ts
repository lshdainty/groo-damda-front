/**
 * 증권사 무관 조회 API — 백엔드 공통 경로 `/v1/securities/**`.
 *
 * **증권 화면 · 가계부 자산이 모두 이 한 벌을 부른다.** 예전엔 토스(`/v1/toss/**`) · 나무(`/v1/namu/**`)를
 * 따로 불러 화면이 증권사마다 조립했다 — 토스 상세는 다섯 경로로 짜 맞추고, 나무 보유는 원화 · 달러 두 응답을
 * 붙이고, 토스 장 상태는 화면이 세션 시각으로 셈했다. 이제 그 일을 서버가 하고(계약 정본: 백엔드
 * `SecuritiesApiController` · `securities/service/dto`), 화면은 증권사를 `broker` 인자로만 가른다.
 *
 * **숫자 규칙** — 계산에 쓰는 칸(시세 `price` · `previousClose`, 환율 `rate`)만 JSON 숫자이고 표시용 칸은
 * 문자열이다(증권사마다 소수 자릿수가 달라 숫자로 바꾸면 뒤 0 이 잘린다). **수익률은 % 문자열이다** — 토스 원문은
 * 비율인데 서버가 ×100 해서 준다. 모든 칸은 null 일 수 있다 — 값이 없으면 그 줄을 그리지 않는다.
 *
 * 증권사가 주지 않는 기능은 409(`SEC_013`)다 — 화면은 그 부분만 숨기거나 안내한다(`lib/query-state#isUnsupported`).
 * 증권사 고유 경로(토스 순위 · 시장 지표)는 `stockApi` 에 남는다.
 */
import { apiClient } from "@/shared/api";
import type { ApiResponse } from "@/shared/types";

// ---- 어휘 --------------------------------------------------------------------

/** 연동 증권사 — 서버 `SecuritiesBroker` */
export type SecuritiesBroker = "TOSS" | "NAMU";

/** 장 상태 — 서버 `SecuritiesMarketState`. 모르면 null */
export type SecuritiesMarketState =
  | "PRE"
  | "REGULAR"
  | "AFTER"
  | "DAYTIME"
  | "SINGLE_PRICE"
  | "HALTED"
  | "BEFORE_OPEN"
  | "CLOSED";

/** 장 상태를 묻는 시장 — 서버 `MarketRegion` */
export type MarketRegion = "KR" | "US";

/** 캔들 주기 — `1w`(주봉)는 나무만 그린다 */
export type CandleInterval = "1m" | "1d" | "1w";

/**
 * 임베드 차트의 `broker=toss|namu` 쿼리(대소문자 무시). 없거나 모르는 값이면 `undefined` —
 * 서버가 사용자의 기본 증권사로 고른다(쿼리를 모르는 옛 앱이 그렇게 돈다).
 */
export const brokerFromParam = (
  v: string | null,
): SecuritiesBroker | undefined => {
  const u = v?.toUpperCase();
  return u === "TOSS" || u === "NAMU" ? u : undefined;
};

// ---- 응답 모양(서버 공통 DTO 미러) -------------------------------------------

/** 현재가 — 서버 `PriceQuote`. 계산 칸(`price` · `previousClose`)은 숫자다 */
export interface PriceQuote {
  symbol: string;
  price: number;
  currency: string;
  /** 전일 종가. 못 구하면 null — 등락 표시에만 쓰인다(토스도 서버가 채운다) */
  previousClose: number | null;
  marketCode: string | null;
  /** 종목 마스터 거래소 — 미국은 NASDAQ · NYSE …, 그 밖은 시장코드와 같은 값. 모르면 null */
  exchangeCode: string | null;
  marketState: SecuritiesMarketState | null;
  /** 서버가 상류에서 받은 시각(오프셋 ISO-8601) */
  asOf: string | null;
  /** 새로 못 받아 지난 값을 냈다 */
  stale: boolean;
}

/** 환율 — `base` 1단위가 `quote` 로 얼마인가. 못 구하면 rate 가 null */
export interface ExchangeRate {
  base: string;
  quote: string;
  rate: number | null;
  asOf: string | null;
}

/**
 * 캔들 한 봉 — 서버 `SecuritiesCandle`. 금액은 문자열(파싱은 차트가 한다).
 * `timestamp` 는 오프셋이 붙은 ISO-8601(거래소 현지 시각)이다.
 */
export interface SecuritiesCandle {
  timestamp: string;
  openPrice: string;
  highPrice: string;
  lowPrice: string;
  closePrice: string;
  volume: string;
  currency: string;
}

/** 백엔드 원형 — groo-core `CursorResponse<SecuritiesCandle>` */
export interface CandleCursorPage {
  content: SecuritiesCandle[];
  meta: { size: number; hasNext: boolean; nextCursor: string | null };
}

/** 클라 내부 정규화 (content→candles, meta.nextCursor→nextBefore) */
export interface CandlePage {
  candles: SecuritiesCandle[];
  nextBefore: string | null;
}

/** 호가 한 칸 */
export interface OrderbookLevel {
  price: string | null;
  volume: string | null;
}

/** 호가 — `asks` · `bids` 는 비어도 빈 목록이다 */
export interface Orderbook {
  timestamp: string | null;
  currency: string | null;
  asks: OrderbookLevel[];
  bids: OrderbookLevel[];
}

/** 종목 상세 시세 — 칸마다 null 일 수 있다(토스는 이름 · 시고저 · 거래량 · 장 상태가 없다) */
export interface QuoteDetail {
  symbol: string;
  marketCode: string | null;
  /** 종목 마스터 거래소 — 미국은 NASDAQ · NYSE …, 그 밖은 시장코드와 같은 값. 모르면 null */
  exchangeCode: string | null;
  name: string | null;
  currency: string;
  price: string | null;
  previousClose: string | null;
  open: string | null;
  high: string | null;
  low: string | null;
  volume: string | null;
  upperLimit: string | null;
  lowerLimit: string | null;
  marketState: SecuritiesMarketState | null;
  asOf: string | null;
  stale: boolean;
}

/** 상세 + 호가 — 호가가 같은 응답에 오지 않는 증권사(토스)면 `orderbook` 이 null */
export interface QuoteBundle {
  quote: QuoteDetail | null;
  orderbook: Orderbook | null;
}

/** 최근 체결 한 건 */
export interface SecuritiesTrade {
  price: string | null;
  volume: string | null;
  timestamp: string | null;
  currency: string | null;
}

/**
 * 투자자별 순매수(주) 하루 — 최신이 먼저. 토스는 당일 잠정 기록의 개인이 null 이다 — 그대로 둔다("—").
 */
export interface InvestorTradingDay {
  date: string;
  individual: string | null;
  foreigner: string | null;
  institution: string | null;
}

/** 한 시장의 지금 장 상태 */
export interface MarketStatus {
  market: MarketRegion;
  /** 모르면 null */
  state: SecuritiesMarketState | null;
  /** 상태를 정한 거래일(`yyyy-MM-dd`). 모르면 null */
  date: string | null;
  /** 그 거래일 정규장 시작(오프셋 ISO-8601) — 휴장이거나 증권사가 장 일정을 안 주면 null */
  regularOpen: string | null;
  regularClose: string | null;
  nextBusinessDay: string | null;
  asOf: string | null;
}

/** 투자 경고 이름표 하나 */
export interface InstrumentWarning {
  warningType: string;
  exchange: string | null;
  startDate: string | null;
  endDate: string | null;
}

/** 종목 기본 정보 — 토스엔 업종 · 시가총액이 없다(null) */
export interface InstrumentInfo {
  symbol: string;
  marketCode: string | null;
  /** 종목 마스터 거래소 — 미국은 NASDAQ · NYSE …, 그 밖은 시장코드와 같은 값. 모르면 null */
  exchangeCode: string | null;
  name: string | null;
  securityType: string | null;
  currency: string | null;
  sector: string | null;
  /** `yyyy-MM-dd` 또는 `yyyyMMdd` */
  listingDate: string | null;
  sharesOutstanding: string | null;
  /** 시가총액 — 거래 통화 기준 */
  marketCap: string | null;
  /** 거래정지 — 모르면(해외 등) null. 모르는 것을 "정상" 으로 말하지 않는다 */
  tradingSuspended: boolean | null;
  warnings: InstrumentWarning[];
}

/** 보유 한 종목. 수치는 표시용 문자열, 수익률은 % 문자열 */
export interface Holding {
  symbol: string;
  marketCode: string | null;
  name: string | null;
  holdingType: "STOCK" | "GOLD";
  currency: string;
  quantity: string | null;
  /** 매도 가능 수량 — 주는 증권사만(나무 미국) */
  sellableQuantity: string | null;
  avgPrice: string | null;
  currentPrice: string | null;
  purchaseAmount: string | null;
  evalAmount: string | null;
  profitLoss: string | null;
  profitRate: string | null;
  dailyProfitLoss: string | null;
  dailyProfitRate: string | null;
  commission: string | null;
  tax: string | null;
}

/** 통화 하나의 보유 요약. 수익률은 % 문자열 */
export interface HoldingSummary {
  currency: string;
  purchaseAmount: string | null;
  evalAmount: string | null;
  profitLoss: string | null;
  profitRate: string | null;
  dailyProfitLoss: string | null;
  dailyProfitRate: string | null;
  count: number;
}

/** 계좌 보유 전체 — 통화별 요약과 원화 환산 합계(환율이 없으면 null)는 서버가 낸다 */
export interface HoldingsOverview {
  broker: SecuritiesBroker;
  accountId: string | null;
  items: Holding[];
  byCurrency: HoldingSummary[];
  totalKrw: HoldingSummary | null;
  asOf: string | null;
}

/** 예수금 — 증권사가 주지 않는 칸은 null(토스는 `orderable` 만, 나무 달러는 `orderable` 이 없다) */
export interface CashBalance {
  broker: SecuritiesBroker;
  accountId: string | null;
  currency: string;
  deposit: string | null;
  depositD2: string | null;
  orderable: string | null;
  withdrawable: string | null;
  asOf: string | null;
}

// ---- 클라이언트 --------------------------------------------------------------

const BASE = "/v1/securities";

/**
 * 한 페이지의 봉 수 상한. 서버도 같은 값으로 자르므로 넘겨 봐야 잘린다 —
 * 더 필요하면 `nextBefore` 로 이어 받는다(차트가 그렇게 동작한다).
 */
export const CANDLE_PAGE_MAX = 200;

/** 캔들 응답 원형 → 클라 내부 페이지 */
export const toCandlePage = (
  page: CandleCursorPage | null | undefined,
): CandlePage => ({
  candles: page?.content ?? [],
  nextBefore: page?.meta?.nextCursor ?? null,
});

/** 캔들 경로의 질의 인자 — 임베드 차트(Bearer client)도 같은 모양으로 부른다 */
export const candleParams = (
  symbol: string,
  interval: CandleInterval,
  opts?: {
    count?: number;
    before?: string;
    adjusted?: boolean;
    broker?: SecuritiesBroker | null;
  },
) => ({
  symbol,
  interval,
  size: opts?.count ? Math.min(opts.count, CANDLE_PAGE_MAX) : undefined,
  cursor: opts?.before,
  adjusted: opts?.adjusted,
  broker: opts?.broker ?? undefined,
});

export const CANDLES_PATH = `${BASE}/candles`;

export const securitiesApi = {
  /**
   * 종목 다건 현재가(상한 50). 못 구한 종목은 결과에서 빠진다.
   * `broker` 를 안 주면 서버가 사용자의 기본 증권사로 고른다(가계부 자산).
   */
  getPrices: async (
    symbols: string[],
    broker?: SecuritiesBroker,
  ): Promise<PriceQuote[]> => {
    if (symbols.length === 0) return [];
    const resp: ApiResponse<PriceQuote[]> = await apiClient.get(
      `${BASE}/prices`,
      { params: { symbols: symbols.join(","), broker } },
    );
    return resp.data ?? [];
  },

  /** 환율 — 못 구하면 rate 가 null(호출부가 외화 환산을 접는다) */
  getExchangeRate: async (
    base = "USD",
    quote = "KRW",
    broker?: SecuritiesBroker,
  ): Promise<ExchangeRate> => {
    const resp: ApiResponse<ExchangeRate> = await apiClient.get(
      `${BASE}/exchange-rate`,
      { params: { base, quote, broker } },
    );
    return resp.data;
  },

  /**
   * 캔들 한 페이지. 커서(= 직전 응답의 `nextBefore`)의 **뜻은 증권사가 정한다** — 받은 것을 그대로 돌려준다.
   * `broker` 가 없으면 서버가 그릴 수 있는 연결 증권사로 고른다.
   */
  getCandles: async (
    symbol: string,
    interval: CandleInterval,
    opts?: {
      count?: number;
      before?: string;
      adjusted?: boolean;
      broker?: SecuritiesBroker | null;
    },
  ): Promise<CandlePage> => {
    const resp: ApiResponse<CandleCursorPage> = await apiClient.get(
      CANDLES_PATH,
      { params: candleParams(symbol, interval, opts) },
    );
    return toCandlePage(resp.data);
  },

  /** 종목 상세 시세 + (같은 응답에 오면) 호가 */
  getQuote: async (
    symbol: string,
    broker: SecuritiesBroker,
  ): Promise<QuoteBundle> => {
    const resp: ApiResponse<QuoteBundle> = await apiClient.get(
      `${BASE}/quote`,
      { params: { symbol, broker } },
    );
    return resp.data;
  },

  /** 호가 — 상류가 비워 보내면 null */
  getOrderbook: async (
    symbol: string,
    broker: SecuritiesBroker,
  ): Promise<Orderbook | null> => {
    const resp: ApiResponse<Orderbook | null> = await apiClient.get(
      `${BASE}/orderbook`,
      { params: { symbol, broker } },
    );
    return resp.data ?? null;
  },

  /** 최근 체결 — 최신이 먼저 */
  getTrades: async (
    symbol: string,
    broker: SecuritiesBroker,
    count?: number,
  ): Promise<SecuritiesTrade[]> => {
    const resp: ApiResponse<SecuritiesTrade[]> = await apiClient.get(
      `${BASE}/trades`,
      { params: { symbol, count, broker } },
    );
    return resp.data ?? [];
  },

  /** 투자자별 매매동향(국내 종목만 — 해외면 서버가 빈 목록) */
  getInvestorTrading: async (
    symbol: string,
    broker: SecuritiesBroker,
    count = 5,
  ): Promise<InvestorTradingDay[]> => {
    const resp: ApiResponse<InvestorTradingDay[]> = await apiClient.get(
      `${BASE}/investor-trading`,
      { params: { symbol, count, broker } },
    );
    return resp.data ?? [];
  },

  /** 지금 장 상태 */
  getMarketStatus: async (
    market: MarketRegion,
    broker: SecuritiesBroker,
  ): Promise<MarketStatus> => {
    const resp: ApiResponse<MarketStatus> = await apiClient.get(
      `${BASE}/market-status`,
      { params: { market, broker } },
    );
    return resp.data;
  },

  /** 종목 기본 정보(업종 · 상장일 · 주식 수 · 시가총액 · 경고). 못 받은 종목은 빠진다 */
  getInstruments: async (
    symbols: string[],
    broker: SecuritiesBroker,
  ): Promise<InstrumentInfo[]> => {
    if (symbols.length === 0) return [];
    const resp: ApiResponse<InstrumentInfo[]> = await apiClient.get(
      `${BASE}/instruments`,
      { params: { symbols: symbols.join(","), broker } },
    );
    return resp.data ?? [];
  },

  /** 보유 전체 — 계좌를 안 주면 서버가 첫 사용 가능 계좌를 쓴다 */
  getHoldings: async (
    broker: SecuritiesBroker,
    accountId?: string,
  ): Promise<HoldingsOverview> => {
    const resp: ApiResponse<HoldingsOverview> = await apiClient.get(
      `${BASE}/holdings`,
      { params: { broker, accountId } },
    );
    return resp.data;
  },

  /** 예수금 — `KRW` · `USD` */
  getCash: async (
    broker: SecuritiesBroker,
    currency: "KRW" | "USD",
    accountId?: string,
  ): Promise<CashBalance> => {
    const resp: ApiResponse<CashBalance> = await apiClient.get(`${BASE}/cash`, {
      params: { broker, currency, accountId },
    });
    return resp.data;
  },
};
