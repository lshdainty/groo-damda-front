/**
 * 종목 마스터 · 관심목록 · 토스증권 고유 경로(순위 · 시장 지표) 클라이언트.
 *
 * 두 증권사가 같이 주는 조회(시세 · 상세 · 호가 · 체결 · 보유 · 예수금 · 장 상태 · 캔들 · 환율)는
 * `securitiesApi`(`/v1/securities/**`)가 맡는다. 여기 남은 `/v1/toss/**` 는 토스에만 있는 기능이다.
 * 가격·수량·금액은 백엔드가 정밀도 보존을 위해 String 으로 내려주므로 그대로 string 으로 받는다.
 */
import { apiClient, silentConfig, type SilentOpts } from "@/shared/api";
import type { ApiResponse } from "@/shared/types";
import { whileDeletingRow } from "@/shared/lib/deleted-rows";
import { runningById } from "@/shared/lib/running-by-id";

// ---- 종목 마스터 (서버 stock_master, KIS daily 동기화) ----------------------

/** COMMODITY — KRX 금시장 금현물(시장 `KRX_GOLD`). 시장을 지정해야만 내려온다(주식 검색에는 섞이지 않는다) */
export type StockSecurityType =
  "STOCK" | "ETF" | "INDEX" | "WARRANT" | "COMMODITY";

/** 종목 마스터 1건 — 백엔드 StockApiDto.StockResponse 미러 */
export interface StockMasterItem {
  rowId: number;
  /** KR, US, CN, JP, HK, VN */
  countryCode: string;
  /** KOSPI, KOSDAQ, KONEX, KRX_IDX, US, SHS, SHI, SZS, SZI, TSE, HKS, HNX, HSX, ASX, GER, LSE, JKT, KRX_GOLD */
  marketCode: string;
  /**
   * 거래소 — 미국은 NASDAQ · NYSE · NYSE_AMERICAN · CBOE · OTC · TXSE, 그 밖은 `marketCode` 와 같은 값.
   * 아직 못 채운 행은 null(다음 동기화가 채운다). 화면 표시는 이 값을 먼저 본다(`exchangeName`)
   */
  exchangeCode: string | null;
  symbol: string;
  standardCode: string | null;
  nameKr: string;
  nameEn: string | null;
  securityType: StockSecurityType;
  currency: string;
}

/** groo-core PageResponse 미러 */
export interface StockSearchPage {
  content: StockMasterItem[];
  meta: {
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
    first: boolean;
    last: boolean;
    hasNext: boolean;
    hasPrevious: boolean;
  };
}

// ---- 랭킹 / 시장 지표 -------------------------------------------------------

export type TossRankingType =
  | "MARKET_TRADING_AMOUNT"
  | "MARKET_TRADING_VOLUME"
  | "TOP_GAINERS"
  | "TOP_LOSERS"
  | "TOSS_SECURITIES_TRADING_AMOUNT"
  | "TOSS_SECURITIES_TRADING_VOLUME";

export type TossRankingDuration =
  "realtime" | "1d" | "1w" | "1mo" | "3mo" | "6mo" | "1y";

export interface TossRankingItem {
  rank: number;
  symbol: string;
  currency: string;
  /** changeRate 는 소수 비율(0.0125 = 1.25%). TOP_GAINERS/LOSERS 는 기간, 나머지는 전일 대비 */
  price: { lastPrice: string; basePrice: string; changeRate: string | null };
  tradingVolume: string;
  tradingAmount: string;
}

export interface TossRankingResponse {
  rankedAt: string | null;
  rankings: TossRankingItem[];
}

/** 시장 지표 현재가 (지수: 포인트, 국채: 수익률 %). 토스 카탈로그 8종만 지원 */
export interface TossIndicatorPrice {
  symbol: string;
  timestamp: string | null;
  lastPrice: string;
}

/**
 * 시장 지표 캔들 한 봉. 금액이 문자열인 이유는 종목 캔들과 같다 — 지표마다 소수 자릿수가
 * 다르다(지수 2자리 · 국채 수익률 3자리). 숫자로 받으면 뒤 0 이 잘린다.
 */
export interface TossIndicatorCandle {
  timestamp: string;
  openPrice: string;
  highPrice: string;
  lowPrice: string;
  closePrice: string;
  volume: string;
}

// ---- 관심목록 (서버 stock-watch) -------------------------------------------

export interface WatchItem {
  rowId: number;
  stockMasterRowId: number;
  countryCode: string;
  marketCode: string;
  /** 거래소 — `StockMasterItem.exchangeCode` 와 같은 뜻. 못 채운 행은 null */
  exchangeCode: string | null;
  symbol: string;
  nameKr: string;
  nameEn: string | null;
  securityType: StockSecurityType;
  currency: string;
}

export interface WatchGroup {
  rowId: number;
  groupName: string;
  sortOrder: number;
  items: WatchItem[];
}

// ---- 클라이언트 ------------------------------------------------------------

const BASE = "/v1/toss";

const adding = runningById();
/** 도는 종목 담기가 끝날 때까지 기다린다 — 그룹을 지우기 전에 담긴 종목을 다시 볼 때 먼저 부른다 */
export const watchItemAddsSettled = () => adding.settled(0);

export const stockApi = {
  // 종목 마스터 검색 (구독 게이트 없음 — 로그인만 필요)
  searchStocks: async (
    keyword: string,
    opts?: {
      countryCode?: string;
      /** 시장 한정 — 금현물(`KRX_GOLD`)은 이걸 줘야만 나온다 */
      marketCode?: string;
      securityType?: StockSecurityType;
      page?: number;
      size?: number;
    },
    req?: { silent?: boolean },
  ): Promise<StockSearchPage> => {
    const resp: ApiResponse<StockSearchPage> = await apiClient.get(
      "/v1/stocks",
      {
        params: { keyword: keyword || undefined, ...opts },
        ...(req?.silent ? { silent: true } : {}),
      },
    );
    return resp.data;
  },

  // 랭킹 / 시장 지표
  getRankings: async (
    type: TossRankingType,
    marketCountry: "KR" | "US",
    duration: TossRankingDuration,
    opts?: { excludeInvestmentCaution?: boolean; count?: number },
  ): Promise<TossRankingResponse> => {
    const resp: ApiResponse<TossRankingResponse> = await apiClient.get(
      `${BASE}/rankings`,
      {
        params: { type, marketCountry, duration, ...opts },
      },
    );
    return resp.data;
  },

  getIndicatorPrices: async (
    symbols: string[],
  ): Promise<TossIndicatorPrice[]> => {
    const resp: ApiResponse<TossIndicatorPrice[]> = await apiClient.get(
      `${BASE}/market-indicators/prices`,
      { params: { symbols: symbols.join(",") } },
    );
    return resp.data;
  },

  /**
   * 시장 지표 캔들 — 상단 지수 타일의 추이선이 쓴다.
   *
   * **백엔드엔 예전부터 있었고 프론트만 안 부르고 있었다**(`TossApiController#getMarketIndicatorCandles`).
   * 응답 봉투는 종목 캔들과 같은 `CursorResponse` 라 여기서도 `content` 를 편다.
   */
  getIndicatorCandles: async (
    symbol: string,
    interval: "1m" | "1d",
    count?: number,
  ): Promise<TossIndicatorCandle[]> => {
    const resp: ApiResponse<{ content: TossIndicatorCandle[] }> =
      await apiClient.get(`${BASE}/market-indicators/${symbol}/candles`, {
        params: { interval, size: count },
      });
    return resp.data?.content ?? [];
  },

  // 관심목록 (게이트 없음 — 로그인만 필요)
  getWatchGroups: async (): Promise<WatchGroup[]> => {
    const resp: ApiResponse<WatchGroup[]> = await apiClient.get(
      "/v1/stock-watch/groups",
    );
    return resp.data;
  },

  createWatchGroup: async (
    groupName: string,
    opts?: SilentOpts,
  ): Promise<WatchGroup> => {
    const resp: ApiResponse<WatchGroup> = await apiClient.post(
      "/v1/stock-watch/groups",
      { groupName },
      silentConfig(opts),
    );
    return resp.data;
  },

  renameWatchGroup: async (
    groupId: number,
    groupName: string,
    opts?: SilentOpts,
  ): Promise<WatchGroup> => {
    const resp: ApiResponse<WatchGroup> = await apiClient.put(
      `/v1/stock-watch/groups/${groupId}`,
      { groupName },
      silentConfig(opts),
    );
    return resp.data;
  },

  deleteWatchGroup: (groupId: number, opts?: SilentOpts): Promise<void> =>
    whileDeletingRow(["watch-group", groupId], async () => {
      await apiClient.delete(
        `/v1/stock-watch/groups/${groupId}`,
        silentConfig(opts),
      );
    }),

  addWatchItem: (
    groupId: number,
    symbol: string,
    marketCode?: string,
    opts?: SilentOpts,
  ): Promise<WatchItem> =>
    adding.run([0], async () => {
      const resp: ApiResponse<WatchItem> = await apiClient.post(
        `/v1/stock-watch/groups/${groupId}/items`,
        { symbol, marketCode },
        silentConfig(opts),
      );
      return resp.data;
    }),

  removeWatchItem: async (itemId: number, opts?: SilentOpts): Promise<void> => {
    await apiClient.delete(
      `/v1/stock-watch/items/${itemId}`,
      silentConfig(opts),
    );
  },
};
