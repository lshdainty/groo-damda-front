export const authKeys = {
  all: ["auth"] as const,
  check: () => [...authKeys.all, "check"] as const,
};

/**
 * 담다 챗봇 — 상태(`GET /users/me/assistant`) · 대화 목록(`GET /assistant/conversations`). 대화 하나(턴 · 질문 · 답)는
 * 캐시하지 않는다 — 열 때마다 받아 대화 화면의 메모리에만 둔다(④-b).
 * 키 원문은 어떤 쿼리 · 뮤테이션에도 싣지 않는다 — 상태는 등록 여부와 시각만 든다.
 */
export const assistantKeys = {
  all: ["assistant"] as const,
  status: () => [...assistantKeys.all, "status"] as const,
  conversations: () => [...assistantKeys.all, "conversations"] as const,
};

export const oauthKeys = {
  all: ["oauth"] as const,
  providers: () => [...oauthKeys.all, "providers"] as const,
};

export const deviceSessionKeys = {
  all: ["deviceSessions"] as const,
};

export const todoKeys = {
  all: ["todos"] as const,
  list: <T = Record<string, unknown>>(filters?: T) =>
    [...todoKeys.all, "list", filters] as const,
  detail: (id: number) => [...todoKeys.all, "detail", id] as const,
  subtasks: (parentId: number) =>
    [...todoKeys.all, "subtasks", parentId] as const,
  stats: () => [...todoKeys.all, "stats"] as const,
};

export const todoTagKeys = {
  all: ["todo-tags"] as const,
  list: () => [...todoTagKeys.all, "list"] as const,
};

export const calendarKeys = {
  all: ["calendar"] as const,
  events: <T = Record<string, unknown>>(params?: T) =>
    [...calendarKeys.all, "events", params] as const,
};

export const holidayKeys = {
  all: ["holidays"] as const,
  list: <T = Record<string, unknown>>(params?: T) =>
    [...holidayKeys.all, "list", params] as const,
};

export const userCalendarKeys = {
  all: ["user-calendars"] as const,
  list: () => [...userCalendarKeys.all, "list"] as const,
};

export const eventLabelKeys = {
  all: ["event-labels"] as const,
  list: () => [...eventLabelKeys.all, "list"] as const,
};

export const memoKeys = {
  all: ["memos"] as const,
  list: <T = Record<string, unknown>>(filters?: T) =>
    [...memoKeys.all, "list", filters] as const,
  detail: (id: number) => [...memoKeys.all, "detail", id] as const,
};

export const memoTagKeys = {
  all: ["memo-tags"] as const,
  list: () => [...memoTagKeys.all, "list"] as const,
};

export const expenseKeys = {
  all: ["expenses"] as const,
  list: <T = Record<string, unknown>>(filters?: T) =>
    [...expenseKeys.all, "list", filters] as const,
  categories: () => [...expenseKeys.all, "categories"] as const,
  budgets: <T = Record<string, unknown>>(params?: T) =>
    [...expenseKeys.all, "budgets", params] as const,
  budgetCompliance: (months: number) =>
    [...expenseKeys.all, "budget-compliance", months] as const,
  templates: () => [...expenseKeys.all, "templates"] as const,
  // assetId 를 키에 넣는다 — 안 넣으면 자산 필터를 걸었다 풀어도 캐시가 그대로다.
  rangeSummary: (startDate: string, endDate: string, assetId?: number | null) =>
    [
      ...expenseKeys.all,
      "range-summary",
      startDate,
      endDate,
      assetId ?? null,
    ] as const,
  monthlyTrend: (months: number) =>
    [...expenseKeys.all, "monthly-trend", months] as const,
  merchantSummary: <T = Record<string, unknown>>(params?: T) =>
    [...expenseKeys.all, "merchant-summary", params] as const,
  heatmap: (startDate: string, endDate: string) =>
    [...expenseKeys.all, "heatmap", startDate, endDate] as const,
  search: <T = Record<string, unknown>>(params?: T) =>
    [...expenseKeys.all, "search", params] as const,
};

export const assetKeys = {
  all: ["assets"] as const,
  list: () => [...assetKeys.all, "list"] as const,
  detail: (id: number) => [...assetKeys.all, "detail", id] as const,
  summary: (year?: number, month?: number) =>
    [...assetKeys.all, "summary", year ?? null, month ?? null] as const,
  netWorthTrend: (months: number) =>
    [...assetKeys.all, "net-worth-trend", months] as const,
  balanceTrend: (assetId: number, weeks: number) =>
    [...assetKeys.all, "balance-trend", assetId, weeks] as const,
  transfers: <T = Record<string, unknown>>(params?: T) =>
    [...assetKeys.all, "transfers", params] as const,
  billing: (id: number) => [...assetKeys.all, "billing", id] as const,
};

export const savingGoalKeys = {
  all: ["saving-goals"] as const,
  list: () => [...savingGoalKeys.all, "list"] as const,
  detail: (id: number) => [...savingGoalKeys.all, "detail", id] as const,
};

export const cardKeys = {
  all: ["cards"] as const,
  catalogs: <T = Record<string, unknown>>(params?: T) =>
    [...cardKeys.all, "catalogs", params] as const,
  catalogsInfinite: <T = Record<string, unknown>>(params?: T) =>
    [...cardKeys.all, "catalogs-infinite", params] as const,
  catalogDetail: (id: number) => [...cardKeys.all, "catalog", id] as const,
  performance: (assetRowId: number, yearMonth: string) =>
    [...cardKeys.all, "performance", assetRowId, yearMonth] as const,
};

export const recurringTransactionKeys = {
  all: ["recurring-transactions"] as const,
  list: (params?: { upcoming?: boolean; limit?: number }) =>
    [...recurringTransactionKeys.all, "list", params ?? {}] as const,
  /** 이 자산을 쓰는 켜 둔 반복 — 자산 삭제 확인창이 연다 */
  byAsset: (assetId: number) =>
    [...recurringTransactionKeys.all, "by-asset", assetId] as const,
};

export const notificationKeys = {
  all: ["notifications"] as const,
  list: () => [...notificationKeys.all, "list"] as const,
  unreadCount: () => [...notificationKeys.all, "unread-count"] as const,
};

export const dutchPayKeys = {
  all: ["dutch-pay"] as const,
  list: () => [...dutchPayKeys.all, "list"] as const,
  detail: (id: number) => [...dutchPayKeys.all, "detail", id] as const,
};

export const expenseSplitKeys = {
  all: ["expense-splits"] as const,
  list: (expenseId: number) =>
    [...expenseSplitKeys.all, "list", expenseId] as const,
};

export const dashboardKeys = {
  all: ["dashboard"] as const,
  summary: () => [...dashboardKeys.all, "summary"] as const,
};

export const subscriptionKeys = {
  all: ["subscription"] as const,
  myFeatures: () => [...subscriptionKeys.all, "features"] as const,
  mySubscription: () => [...subscriptionKeys.all, "me"] as const,
  brokerConnections: () =>
    [...subscriptionKeys.all, "securities-credentials"] as const,
  apiTokens: () => [...subscriptionKeys.all, "api-tokens"] as const,
};

export const stockKeys = {
  all: ["stocks"] as const,
  // 받는 개수(limit)도 키에 — 종목 추가(8) · 종목 찾기(20)가 같은 검색어로 남의 캐시를 받지 않게
  search: (keyword: string, limit: number) =>
    [...stockKeys.all, "search", keyword, limit] as const,
  symbolName: (symbol: string) =>
    [...stockKeys.all, "symbol-name", symbol] as const,
  /** 시장 하나의 종목 전부 — 금현물 상품(KRX_GOLD) 목록 */
  market: (marketCode: string) =>
    [...stockKeys.all, "market", marketCode] as const,
  rankings: (type: string, market: string, duration: string, count: number) =>
    [...stockKeys.all, "rankings", type, market, duration, count] as const,
  indicators: (symbols: string[]) =>
    [...stockKeys.all, "indicators", symbols] as const,
  indicatorCandles: (symbol: string) =>
    [...stockKeys.all, "indicator-candles", symbol] as const,
  watchGroups: () => [...stockKeys.all, "watch-groups"] as const,
};

/**
 * 증권사 무관 조회(`/v1/securities/**`) 키. **증권사를 늘 키에 넣는다** — 같은 종목도 토스 탭 · 나무 탭이 서로 다른
 * 값을 받는다. 증권사를 안 고른 조회(가계부 자산 — 서버가 기본 증권사로 고른다)는 `"default"` 다.
 */
type BrokerKey = string | null | undefined;
const brokerKey = (broker: BrokerKey) => broker ?? "default";

export const securitiesKeys = {
  all: ["securities"] as const,
  prices: (broker: BrokerKey, symbols: string[]) =>
    [
      ...securitiesKeys.all,
      "prices",
      brokerKey(broker),
      [...symbols].sort(),
    ] as const,
  exchangeRate: (broker: BrokerKey, base: string, quote: string) =>
    [
      ...securitiesKeys.all,
      "exchange-rate",
      brokerKey(broker),
      base,
      quote,
    ] as const,
  candles: (
    broker: BrokerKey,
    symbol: string,
    interval: string,
    count: number,
  ) =>
    [
      ...securitiesKeys.all,
      "candles",
      brokerKey(broker),
      symbol,
      interval,
      count,
    ] as const,
  quote: (broker: string, symbol: string) =>
    [...securitiesKeys.all, "quote", broker, symbol] as const,
  orderbook: (broker: string, symbol: string) =>
    [...securitiesKeys.all, "orderbook", broker, symbol] as const,
  // 받는 개수도 키에 — 개수가 다른 화면이 남의 캐시를 받지 않게
  trades: (broker: string, symbol: string, count: number) =>
    [...securitiesKeys.all, "trades", broker, symbol, count] as const,
  investors: (broker: string, symbol: string) =>
    [...securitiesKeys.all, "investors", broker, symbol] as const,
  marketStatus: (broker: string, market: string) =>
    [...securitiesKeys.all, "market-status", broker, market] as const,
  instruments: (broker: string, symbols: string[]) =>
    [
      ...securitiesKeys.all,
      "instruments",
      broker,
      [...symbols].sort(),
    ] as const,
  holdings: (broker: string) =>
    [...securitiesKeys.all, "holdings", broker] as const,
  cash: (broker: string, currency: string) =>
    [...securitiesKeys.all, "cash", broker, currency] as const,
};

export const constellationKeys = {
  all: ["constellation"] as const,
  today: () => [...constellationKeys.all, "today"] as const,
  sky: (days: number) => [...constellationKeys.all, "sky", days] as const,
  collection: () => [...constellationKeys.all, "collection"] as const,
};
