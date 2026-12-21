// 종목 상세(폰) — 토스 · 나무가 같은 본문(공통 상세 시세 + 기본 정보 + 보유 · 투자자별 · 캔들)을 그린다.
// 기본 정보 실패 · 전일 종가 없음 · 머리 증감 금액 · 호가 색 · 0 손익 · 오늘 봉 날짜 · 질의 게이팅
// (I-13 P 절 18 · 13-1 검수 H2 · M1 · M4 · M5 · M6 · M7 · M9 · M13 · M14 · I-13b 20 · 21 · 27 · D)
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

type Bar = {
  timestamp: string;
  openPrice: string;
  highPrice: string;
  lowPrice: string;
  closePrice: string;
  volume: string;
};

const st = vi.hoisted(() => ({
  broker: "TOSS" as "TOSS" | "NAMU",
  /** 상세 시세 질의 */
  quote: "ok" as "ok" | "error" | "empty" | "pending" | "stale-error",
  last: "15200" as string | null,
  prevClose: "15150" as string | null,
  /** 시세 응답의 통화 — null 이면 시세가 통화를 모른다 */
  priceCurrency: "KRW" as string | null,
  /** 상세 시세가 시고저 · 거래량 · 상하한가를 준다(나무) — 아니면(토스) 일봉의 오늘 봉으로 */
  quoteDay: false,
  /** 상세 시세에 호가가 실려 온다(나무) */
  quoteBook: false,
  info: "ok" as "ok" | "error" | "stale-error" | "unsupported",
  infoEmpty: false,
  tradingSuspended: false as boolean | null,
  infoExtra: false,
  /** 종목 마스터 */
  masterMarket: "KOSPI",
  /** 종목 마스터 거래소 — 미국은 NASDAQ · NYSE …, 그 밖은 시장과 같은 값. 아직 못 채운 행은 null */
  masterExchange: "KOSPI" as string | null,
  masterCountry: "KR",
  masterNoCurrency: false,
  /** 시세 · 정보 · 마스터가 아직 안 왔다 — 통화를 모르는 첫 렌더(D1) */
  currencyPending: false,
  holding: null as null | {
    pnl: string;
    rate: string | null;
    currency?: string;
    sellable?: string | null;
    daily?: string | null;
    commission?: string | null;
  },
  fx: 1385.2 as number | null,
  asks: true,
  bids: true,
  bookPending: false,
  tradesPending: false,
  bars: [] as Bar[],
  investors: [] as unknown[],
  investorsUnsupported: false,
  lang: "ko",
  masterNameEn: "Forest Road Electronics" as string | null,
  // 부른 인자
  instrumentsEnabled: [] as boolean[],
  investorsEnabled: [] as boolean[],
  candlesEnabled: [] as boolean[],
  dailyArgs: [] as [string | null, string, boolean][],
  quoteArgs: [] as [string, string | null][],
  tradesEnabled: [] as boolean[],
  orderbookEnabled: [] as boolean[],
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => {
      // 시장 이름 표(market.*) 만 진짜 글 — 모르는 코드는 원문(defaultValue)
      const names: Record<string, string> = {
        "market.US": "미국",
        "market.NASDAQ": "나스닥",
        "market.KOSPI": "코스피",
      };
      if (k in names) return names[k]!;
      return o && "defaultValue" in o ? String(o.defaultValue) : k;
    },
    i18n: { language: st.lang },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@/features/stock/model/useWatchlist", () => ({
  useWatchlist: () => ({
    groups: [],
    ready: true,
    failed: false,
    isWatched: () => false,
    toggleWatch: () => {},
  }),
}));
vi.mock("@/features/stock/model/useStockMaster", () => ({
  useStockBySymbol: () => ({
    data: st.currencyPending
      ? undefined
      : {
          nameKr: "숲길전자",
          nameEn: st.masterNameEn,
          countryCode: st.masterCountry,
          marketCode: st.masterMarket,
          exchangeCode: st.masterExchange,
          securityType: "STOCK",
          // 마스터가 늘 통화를 돌려주면 "통화를 어디서도 모른다" 를 만들 수 없다 — 코드는 마스터 통화도 쓴다(T1)
          currency: st.masterNoCurrency
            ? undefined
            : st.masterCountry === "US"
              ? "USD"
              : "KRW",
        },
  }),
}));
vi.mock("@/features/stock/model/chart-range", async (orig) => ({
  ...(await orig<typeof import("@/features/stock/model/chart-range")>()),
  useCandleAvailability: () => "no",
}));
vi.mock("@/features/stock/model/useSecurities", () => {
  const q = (data: unknown, extra = {}) => ({
    data,
    error: null,
    isLoading: false,
    isPending: false,
    isFetched: true,
    isFetching: false,
    isError: false,
    isSuccess: true,
    refetch: () => {},
    ...extra,
  });
  const pending = {
    isLoading: true,
    isPending: true,
    isFetched: false,
    isSuccess: false,
  };
  const failed = { isError: true, isSuccess: false };
  const unsupported = {
    ...failed,
    error: { response: { status: 409, data: { code: "SEC_013" } } },
  };
  const quote = () => {
    if (st.quote === "empty")
      return {
        symbol: "A1",
        marketCode: null,
        name: null,
        currency: st.priceCurrency ?? "KRW",
        price: null,
        previousClose: null,
        open: null,
        high: null,
        low: null,
        volume: null,
        upperLimit: null,
        lowerLimit: null,
        marketState: null,
        asOf: null,
        stale: false,
      };
    return {
      symbol: "A1",
      marketCode: st.masterMarket,
      exchangeCode: st.masterExchange,
      name: st.broker === "NAMU" ? "숲길전자" : null,
      // 통화는 늘 차서 온다 — 시험이 "시세가 통화를 모른다" 를 만들 때만 비운다
      currency: st.priceCurrency as string,
      price: st.last,
      previousClose: st.prevClose,
      open: st.quoteDay ? "100" : null,
      high: st.quoteDay ? "110" : null,
      low: st.quoteDay ? "95" : null,
      volume: st.quoteDay ? "12345" : null,
      upperLimit: st.quoteDay && st.priceCurrency === "KRW" ? "130" : null,
      lowerLimit: st.quoteDay && st.priceCurrency === "KRW" ? "70" : null,
      marketState: null,
      asOf: null,
      stale: false,
    };
  };
  const book = () => ({
    timestamp: null,
    currency: "KRW",
    asks: st.asks
      ? [
          { price: "15210", volume: "100" },
          { price: "15220", volume: "200" },
        ]
      : [],
    bids: st.bids
      ? [
          { price: "15190", volume: "100" },
          { price: "15180", volume: "200" },
        ]
      : [],
  });
  return {
    useSecuritiesQuote: (broker: string, symbol: string | null) => {
      st.quoteArgs.push([broker, symbol]);
      if (st.currencyPending || st.quote === "pending")
        return q(undefined, pending);
      if (st.quote === "error") return q(undefined, failed);
      return q(
        { quote: quote(), orderbook: st.quoteBook ? book() : null },
        st.quote === "stale-error" ? { isError: true } : {},
      );
    },
    useSecuritiesInstruments: (_b: string, _s: string[], enabled: boolean) => {
      st.instrumentsEnabled.push(enabled);
      if (st.currencyPending || !enabled)
        return q(undefined, { ...pending, isLoading: false });
      if (st.info === "error") return q(undefined, failed);
      if (st.info === "unsupported") return q(undefined, unsupported);
      return q(
        st.infoEmpty
          ? []
          : [
              {
                symbol: "A1",
                marketCode: st.masterMarket,
                exchangeCode: st.masterExchange,
                name: "숲길전자",
                securityType: "STOCK",
                currency: st.priceCurrency ?? "KRW",
                sector: st.infoExtra ? "전기전자" : null,
                listingDate: st.infoExtra ? "19750611" : "2010-01-04",
                sharesOutstanding: "1000000",
                marketCap: st.infoExtra ? "500000000000" : null,
                tradingSuspended: st.tradingSuspended,
                warnings: st.infoExtra
                  ? [
                      {
                        warningType: "INVESTMENT_ATTENTION",
                        exchange: null,
                        startDate: null,
                        endDate: null,
                      },
                    ]
                  : [],
              },
            ],
        st.info === "stale-error" ? { isError: true } : {},
      );
    },
    useSecuritiesHoldings: () =>
      q({
        broker: st.broker,
        accountId: "1",
        byCurrency: [],
        totalKrw: null,
        asOf: null,
        items: st.holding
          ? [
              {
                symbol: "A1",
                marketCode: null,
                name: "숲길전자",
                holdingType: "STOCK",
                currency: st.holding.currency ?? "KRW",
                quantity: "120",
                sellableQuantity: st.holding.sellable ?? null,
                avgPrice: "100",
                currentPrice: "110",
                purchaseAmount: "1000",
                evalAmount: "1000",
                profitLoss: st.holding.pnl,
                profitRate: st.holding.rate,
                dailyProfitLoss: st.holding.daily ?? null,
                dailyProfitRate: null,
                commission: st.holding.commission ?? null,
                tax: null,
              },
            ]
          : [],
      }),
    useSecuritiesExchangeRate: () =>
      q({ base: "USD", quote: "KRW", rate: st.fx, asOf: null }),
    useSecuritiesCandles: (
      _b: string,
      _s: string,
      _i: string,
      _c: number,
      opts?: { enabled?: boolean },
    ) => {
      const enabled = opts?.enabled ?? true;
      st.candlesEnabled.push(enabled);
      return enabled
        ? q({ candles: st.bars, nextBefore: null })
        : q(undefined, { ...pending, isLoading: false });
    },
    useDailyCandles: (
      symbol: string | null,
      broker: string,
      enabled = true,
    ) => {
      st.dailyArgs.push([symbol, broker, enabled]);
      return q({ candles: [], nextBefore: null });
    },
    useSecuritiesInvestors: (_b: string, _s: string, enabled: boolean) => {
      st.investorsEnabled.push(enabled);
      if (st.investorsUnsupported) return q(undefined, unsupported);
      return enabled
        ? q(st.investors)
        : q(undefined, { ...pending, isLoading: false });
    },
    useSecuritiesOrderbook: (_b: string, _s: string, enabled: boolean) => {
      st.orderbookEnabled.push(enabled);
      return st.bookPending || !enabled
        ? q(undefined, { ...pending, isLoading: false })
        : q(book());
    },
    useSecuritiesTrades: (
      _b: string,
      _s: string,
      _c: number,
      enabled: boolean,
    ) => {
      st.tradesEnabled.push(enabled);
      return st.tradesPending || !enabled
        ? q(undefined, { ...pending, isLoading: false })
        : q([
            {
              timestamp: "2026-10-29T13:00:05+09:00",
              price: "15200",
              volume: "3",
              currency: "KRW",
            },
            {
              timestamp: "2026-10-29T13:00:01+09:00",
              price: "15190",
              volume: "4",
              currency: "KRW",
            },
            {
              timestamp: "2026-10-29T12:59:58+09:00",
              price: "15195",
              volume: "2",
              currency: "KRW",
            },
          ]);
    },
  };
});

const { StockDetailView } = await import("./StockDetailView");
let container: HTMLDivElement;
let root: Root;
let qc: QueryClient;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  window.matchMedia ??= ((q: string) => ({
    matches: false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  Object.assign(st, {
    broker: "TOSS",
    quote: "ok",
    last: "15200",
    prevClose: "15150",
    priceCurrency: "KRW",
    quoteDay: false,
    quoteBook: false,
    info: "ok",
    infoEmpty: false,
    tradingSuspended: false,
    infoExtra: false,
    masterMarket: "KOSPI",
    masterExchange: "KOSPI",
    masterCountry: "KR",
    masterNoCurrency: false,
    currencyPending: false,
    holding: null,
    fx: 1385.2,
    asks: true,
    bids: true,
    bookPending: false,
    tradesPending: false,
    bars: [],
    investors: [],
    investorsUnsupported: false,
    lang: "ko",
    masterNameEn: "Forest Road Electronics",
    instrumentsEnabled: [],
    investorsEnabled: [],
    candlesEnabled: [],
    dailyArgs: [],
    quoteArgs: [],
    tradesEnabled: [],
    orderbookEnabled: [],
  });
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
const render = () =>
  act(() =>
    root.render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <StockDetailView broker={st.broker} symbol="A1" />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  );
const rerender = () => {
  act(() => root.unmount());
  root = createRoot(container);
  render();
};
const section = (name: string) =>
  container.querySelector(`[data-section=${name}]`);
const sections = () =>
  [...container.querySelectorAll("[data-section]")].map((e) =>
    e.getAttribute("data-section"),
  );
const head = () =>
  container.querySelector("#stock-name")!.closest("section")!.textContent!;
/** 나무 국내 종목 — 상세 시세에 시고저 · 상하한가 · 호가가 실려 온다 */
const namu = () => {
  st.broker = "NAMU";
  st.quoteDay = true;
  st.quoteBook = true;
  st.last = "110";
  st.prevClose = "100";
  st.tradingSuspended = null;
  st.infoExtra = true;
};
/** 미국 종목 */
const us = () => {
  st.masterCountry = "US";
  st.masterMarket = "US";
  st.masterExchange = "NASDAQ";
  st.priceCurrency = "USD";
  st.tradingSuspended = null;
};

describe("두 증권사가 같은 경로 · 같은 본문", () => {
  it("상세 시세는 그 탭의 증권사로 부른다", () => {
    render();
    expect(st.quoteArgs[st.quoteArgs.length - 1]).toEqual(["TOSS", "A1"]);
    namu();
    rerender();
    expect(st.quoteArgs[st.quoteArgs.length - 1]).toEqual(["NAMU", "A1"]);
  });
  it("띠 차례: 보유 → 오늘 시세 → 호가 · 체결 → 투자자별 → 기본 정보 → 일별 시세 (U3)", () => {
    namu();
    st.holding = { pnl: "100", rate: "10" };
    render();
    expect(sections()).toEqual([
      "holding",
      "today",
      "quotes",
      "investor",
      "info",
      "daily",
    ]);
  });
  it("미국 종목에는 투자자별 띠가 없고, 보유가 없으면 내 보유 띠도 없다", () => {
    namu();
    us();
    render();
    expect(sections()).toEqual(["today", "quotes", "info", "daily"]);
  });
  it("증권사가 투자자별을 주지 않으면(409 SEC_013) 그 띠만 접는다", () => {
    st.investorsUnsupported = true;
    render();
    expect(section("investor")).toBeNull();
    expect(section("info")).not.toBeNull();
  });
});

describe("질의 게이팅 — 처음 한꺼번에 몰리지 않게 (I-13b D)", () => {
  it("상세 시세가 끝나기 전에는 기본 정보 · 투자자별 · 일별 시세를 열지 않는다", () => {
    st.quote = "pending";
    render();
    expect(st.instrumentsEnabled.every((e) => !e)).toBe(true);
    expect(st.investorsEnabled.every((e) => !e)).toBe(true);
    expect(st.dailyArgs.every(([, , e]) => !e)).toBe(true);
  });
  it("끝나면(성공) 연다 — 일별은 그 탭의 증권사", () => {
    namu();
    render();
    expect(st.instrumentsEnabled[st.instrumentsEnabled.length - 1]).toBe(true);
    expect(st.investorsEnabled[st.investorsEnabled.length - 1]).toBe(true);
    expect(st.dailyArgs[st.dailyArgs.length - 1]).toEqual(["A1", "NAMU", true]);
  });
  it("시세가 실패로 끝나도(isFetched) 열린다 — 실패가 영원한 기다림이 되지 않는다", () => {
    st.quote = "error";
    render();
    expect(st.investorsEnabled[st.investorsEnabled.length - 1]).toBe(true);
    expect(st.dailyArgs[st.dailyArgs.length - 1]![2]).toBe(true);
    expect(section("investor")).not.toBeNull();
  });
  it("상세 시세에 호가가 실려 오면(나무) 호가를 따로 부르지 않고, 아니면(토스) 따로 받는다", () => {
    namu();
    render();
    expect(st.orderbookEnabled.every((e) => !e)).toBe(true);
    expect(section("quotes")!.textContent).toContain("15,210원");
    st.broker = "TOSS";
    st.quoteBook = false;
    st.orderbookEnabled = [];
    rerender();
    expect(st.orderbookEnabled[st.orderbookEnabled.length - 1]).toBe(true);
  });
  it("상세 시세가 오기 전에는 호가를 부르지 않는다 — 어느 쪽인지 모른다", () => {
    st.quote = "pending";
    render();
    expect(st.orderbookEnabled.every((e) => !e)).toBe(true);
  });
  it("체결 질의는 체결 탭을 고르기 전에는 꺼져 있다", async () => {
    render();
    expect(st.tradesEnabled.every((e) => !e)).toBe(true);
    const tab = [...container.querySelectorAll("[role=radio]")].find(
      (e) => e.textContent === "quotes.trades",
    ) as HTMLElement;
    await act(async () => tab.click());
    expect(st.tradesEnabled[st.tradesEnabled.length - 1]).toBe(true);
  });
});

describe("머리 이름은 화면 언어를 따른다 — 코드는 보조 줄", () => {
  const headName = () => container.querySelector("#stock-name")!.textContent;
  it("ko: 마스터 한글 이름", () => {
    render();
    expect(headName()).toBe("숲길전자");
  });
  it("en: 마스터 영문 이름", () => {
    st.lang = "en";
    render();
    expect(headName()).toBe("Forest Road Electronics");
  });
  it("en 인데 영문 이름이 없으면(국내 종목) 한글 이름", () => {
    st.lang = "en";
    st.masterNameEn = null;
    render();
    expect(headName()).toBe("숲길전자");
  });
  it("보조 줄은 코드 · 시장 · 종목 유형", () => {
    render();
    expect(head()).toContain("A1\u00a0· 코스피\u00a0· info.stock");
  });
});

describe("기본 정보 — 조회가 실패하면 '정상' 으로 보이지 않는다(H2)", () => {
  it("받았으면 거래상태 '정상'", () => {
    render();
    expect(section("info")!.textContent).toContain("info.normal");
  });
  it("실패했고 받아 둔 값이 없으면 실패 한 벌 — '정상' · 시장 · 통화 줄이 없다", () => {
    st.info = "error";
    render();
    const t = section("info")!.textContent!;
    expect(t).toContain("info.failTitle");
    expect(t).not.toContain("info.normal");
    expect(t).not.toContain("info.tradingStatus");
  });
  it("폴링 실패(받아 둔 값 있음)는 받아 둔 값을 그대로 둔다", () => {
    st.info = "stale-error";
    render();
    expect(section("info")!.textContent).toContain("info.normal");
    expect(section("info")!.textContent).not.toContain("info.failTitle");
  });
  it("증권사가 주지 않으면(409) 실패가 아니다 — 마스터로 아는 세 줄", () => {
    st.info = "unsupported";
    render();
    const t = section("info")!.textContent!;
    expect(t).not.toContain("info.failTitle");
    expect(t).toContain("info.market");
    expect(t).toContain("info.currency");
  });
});

describe("머리 증감 · 호가 가운데 — 전일 종가가 있을 때만(M4 · M5)", () => {
  it("머리 증감이 '▲ 50원 · 0.33%' — 금액이 있고 + 부호가 없다(토스 전일 종가도 서버가 채운다)", () => {
    render();
    expect(head()).toContain("▲ 50원\u00a0· 0.33%");
    expect(head()).not.toMatch(/\+50/);
  });
  it("전일 종가가 없으면 머리에 증감을 두지 않고 호가 가운데에 0.00% 를 지어내지 않는다", () => {
    st.prevClose = null;
    render();
    expect(container.textContent).not.toContain("0.00%");
    const center = section("quotes")!.querySelector("td[colspan='3']")!;
    expect(center.textContent).toBe("15,200원");
    expect(center.querySelector("span")!.className).toContain(
      "text-fg-neutral",
    );
    expect(center.querySelector("span")!.className).not.toContain(
      "text-fg-critical",
    );
  });
  it("호가 가운데 가격 색은 방향 역할 색 — 상승 critical", () => {
    render();
    const center = section("quotes")!.querySelector("td[colspan='3']")!;
    expect(center.querySelector("span")!.className).toContain(
      "text-fg-critical",
    );
  });
});

describe("호가 · 체결 색은 역할 이름(M14) · 체결 시각은 12시간 · 초 없음(M16)", () => {
  it("매도 가격 fg-informative · 매수 가격 fg-critical, 옛 변수가 없다", () => {
    render();
    const q = section("quotes")!;
    const cells = [...q.querySelectorAll("td")].filter((td) =>
      /^15,(2[12]|1[89])0원$/.test(td.textContent ?? ""),
    );
    expect(cells.length).toBe(4);
    for (const td of cells) {
      const sell = /15,2[12]0원/.test(td.textContent!);
      expect(td.className).toContain(
        sell ? "text-fg-informative" : "text-fg-critical",
      );
    }
    expect(q.innerHTML).not.toContain("--status-danger-fg");
    expect(q.innerHTML).not.toContain("--fg-brand");
  });
  it("체결 탭 — 시각은 '오후 1:00' (초 없음), 하락 체결은 fg-informative · 견줄 체결이 없는 가장 오래된 줄은 fg-neutral", async () => {
    render();
    const tab = [...container.querySelectorAll("[role=radio]")].find(
      (e) => e.textContent === "quotes.trades",
    ) as HTMLElement;
    await act(async () => tab.click());
    const q = section("quotes")!;
    expect(q.textContent).toContain("오후 1:00");
    expect(q.textContent).not.toMatch(/1:00:0\d/);
    const cell = (text: string) =>
      [...q.querySelectorAll("td")].find((td) => td.textContent === text)!;
    expect(cell("15,190원").className).toContain("text-fg-informative");
    expect(cell("15,200원").className).toContain("text-fg-critical");
    const oldest = cell("15,195원");
    expect(oldest.className).toContain("text-fg-neutral");
    expect(oldest.className).not.toContain("text-fg-critical");
    expect(oldest.className).not.toContain("text-fg-informative");
  });
});

describe("내 보유 — 0 이면 '변화 없음' (M13) · 한 줄에 하나(M12) · 수익률은 % 그대로", () => {
  const shown = (i: number) =>
    [...section("holding")!.querySelectorAll("[data-slot=kv-value]")][
      i
    ]!.querySelector("[data-slot=delta-value]")!.textContent;
  it("평가손익 0 은 화살표 없이 '변화 없음'", () => {
    st.holding = { pnl: "0", rate: "0" };
    render();
    expect(shown(1)).toBe("변화 없음");
    expect(shown(2)).toBe("변화 없음");
    expect(section("holding")!.textContent).not.toContain("▲");
  });
  it("평가손익 > 0 은 금액만 '▲ 100원' (수익률을 같이 쓰지 않는다)", () => {
    st.holding = { pnl: "100", rate: "10" };
    render();
    expect(shown(1)).toBe("▲ 100원");
    expect(shown(2)).toBe("▲ 10.00%");
  });
  it("토스 수익률 — 서버 % 문자열(10.77) 그대로 '▲ 10.77%'(예전엔 비율 0.1077 을 %로 읽어 '▲ 0.11%')", () => {
    st.holding = { pnl: "100", rate: "10.77" };
    render();
    expect(shown(2)).toBe("▲ 10.77%");
  });
  it("값이 없는 칸은 줄이 없다 — 일간 손익 · 수수료 · 매도가능은 주는 증권사만", () => {
    st.holding = { pnl: "100", rate: "10" };
    render();
    const t = section("holding")!.textContent!;
    expect(t).not.toContain("holding.dailyPnl");
    expect(t).not.toContain("holding.feesTax");
    expect(t).not.toContain("holding.sellable");
    st.holding = {
      pnl: "100",
      rate: "10",
      daily: "-3",
      commission: "1",
      sellable: "100",
    };
    rerender();
    const t2 = section("holding")!.textContent!;
    expect(t2).toContain("holding.dailyPnl");
    expect(t2).toContain("holding.feesTax");
    expect(t2).toContain("holding.sellable");
  });
  it("키-값 줄은 한 벌 — 키는 ds List 제목 그대로(자리마다 크기를 덮지 않는다) · 값 t5 700 고정폭", () => {
    st.holding = { pnl: "100", rate: "10" };
    render();
    for (const name of ["holding", "info"]) {
      const v = section(name)!.querySelector("[data-slot=kv-value]")!;
      expect(v.className).toContain("text-t5");
      expect(v.className).toContain("font-bold");
      expect(v.className).toContain("tabular-nums");
      const title = v
        .closest("[data-slot=list-content]")!
        .querySelector("[data-slot=list-title]");
      expect(title?.innerHTML).not.toContain("text-t4");
    }
  });
});

describe("시세 조회 실패는 '미지원' 이 아니다(H4) · 받아 둔 값은 남긴다(단계 4)", () => {
  it("실패(받아 둔 값 없음) → '시세를 불러오지 못했어요' + [다시 시도], 미지원 글 없음", () => {
    st.quote = "error";
    render();
    expect(head()).toContain("detail.priceFail");
    expect(head()).not.toContain("detail.priceUnavailable");
    // 가격 자리는 비운다 — "—" 를 두지 않는다(content-placeholder.md 113)
    expect(head()).not.toContain("—");
    expect(
      container
        .querySelector("#stock-name")!
        .closest("section")!
        .querySelector("button"),
    ).not.toBeNull();
  });
  it("정상 응답인데 시세가 비면 그때만 '미지원' — 글은 그 증권사의 것", () => {
    st.quote = "empty";
    render();
    expect(head()).toContain("detail.priceUnavailable");
    expect(head()).not.toContain("detail.priceFail");
    namu();
    st.quote = "empty";
    rerender();
    expect(head()).toContain("namu.priceEmpty");
  });
  it("폴링 한 번 실패(값은 남음): 받아 둔 값을 그대로 그리고, 지금 시세가 아님을 띠 한 줄로 말한다", () => {
    namu();
    st.quote = "stale-error";
    render();
    expect(container.textContent).toContain("110");
    expect(section("today")!.textContent).toContain("detail.priceStale");
    expect(container.querySelector("[data-slot=result-section]")).toBeNull();
  });
  it("값을 기다리는 동안(isPending)은 머리 · 오늘 시세가 Skeleton 이고 '없어요' 가 없다", () => {
    st.quote = "pending";
    render();
    expect(container.textContent).not.toContain("detail.priceUnavailable");
    expect(container.textContent).not.toContain("quotes.orderbookEmpty");
    expect(
      section("today")!.querySelector("[aria-busy], [data-slot=skeleton]"),
    ).not.toBeNull();
  });
});

describe("기본 정보 — 모르는 값을 '정상' 으로 말하지 않는다(M5) · 시장 이름(나스닥)", () => {
  it("정보 응답이 빈 목록이면 거래상태 줄이 없다", () => {
    st.infoEmpty = true;
    render();
    expect(section("info")!.textContent).not.toContain("info.normal");
    expect(section("info")!.textContent).not.toContain("info.tradingStatus");
  });
  it("거래정지를 모르면(미국 · null) 거래상태 줄이 없다", () => {
    us();
    render();
    expect(section("info")!.textContent).not.toContain("info.tradingStatus");
  });
  it("미국은 시장(US)이 아니라 거래소(NASDAQ)를 사용자 말 '나스닥' 으로 — 코드 그대로 보이지 않는다", () => {
    us();
    render();
    const rows = [...section("info")!.querySelectorAll("[data-slot=kv-value]")];
    expect(rows[0]!.textContent).toBe("나스닥");
    expect(document.body.textContent).toContain("A1\u00a0· 나스닥");
  });
  it("거래소를 아직 못 채운 종목(null)은 시장 '미국' 으로", () => {
    us();
    st.masterExchange = null;
    render();
    const rows = [...section("info")!.querySelectorAll("[data-slot=kv-value]")];
    expect(rows[0]!.textContent).toBe("미국");
  });
  it("상장일은 표준 날짜 '2010년 1월 4일' — 2010-01-04 를 그대로 보이지 않는다", () => {
    render();
    const t = section("info")!.textContent!;
    expect(t).toContain("2010년 1월 4일");
    expect(t).not.toContain("2010-01-04");
  });
  it("차례: 시장 · 유형 · 통화 · 업종 · 시가총액 · 상장일 · 상장주식수 (나무 국내, 거래상태 줄 없음)", () => {
    namu();
    render();
    const t = section("info")!.textContent!;
    const order = [
      "info.market",
      "info.securityType",
      "info.currency",
      "info.sector",
      "info.marketCap",
      "info.listDate",
      "info.listedShares",
    ].map((k) => t.indexOf(k));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(t).not.toContain("info.tradingStatus");
    expect(t).not.toContain("19750611");
    expect(t).toContain("1975년 6월 11일");
  });
  it("미국 시가총액: 환율이 있으면 원, 없으면 줄을 지우지 않고 달러(환율 없이 원으로 지어내지 않는다)", () => {
    namu();
    us();
    render();
    const withFx = section("info")!.textContent!;
    expect(withFx).toContain("원");
    expect(withFx).not.toContain("달러");
    st.fx = null;
    rerender();
    const noFx = section("info")!.textContent!;
    expect(noFx).toContain("info.marketCap");
    expect(noFx).toContain("달러");
    expect(noFx).not.toMatch(/조원/);
  });
  it("시가총액을 주지 않는 증권사(토스)는 현재가 × 주식 수의 원화 환산", () => {
    render();
    expect(section("info")!.textContent).toContain("info.marketCap");
  });
  it("미국은 '발행주식수', 국내는 '상장주식수'", () => {
    render();
    expect(section("info")!.textContent).toContain("info.listedShares");
    us();
    rerender();
    expect(section("info")!.textContent).toContain("info.sharesOutstanding");
  });
  it("경고 이름표(투자유의 포함)가 머리 배지로 그려진다", () => {
    namu();
    render();
    const h = container.querySelector("#stock-name")!.closest("section")!;
    expect(
      [...h.querySelectorAll("[data-slot=badge]")].some((b) =>
        b.textContent?.includes("INVESTMENT_ATTENTION"),
      ),
    ).toBe(true);
  });
});

describe("통화를 모르면 숫자만 — KRW 로 추정하지 않는다(M6)", () => {
  it("시세 응답에 통화가 있으면 그걸 쓴다(USD → $185.42)", () => {
    st.last = "185.42";
    st.priceCurrency = "USD";
    st.tradingSuspended = null;
    render();
    expect(head()).toContain("$185.42");
    expect(head()).not.toContain("185원");
  });
  it("어디서도 통화를 모르면 '185.42' 숫자만(원 · $ 없음)", () => {
    st.last = "185.42";
    st.priceCurrency = null;
    st.infoEmpty = true;
    st.masterNoCurrency = true;
    render();
    expect(head()).toContain("185.42");
    expect(head()).not.toContain("185원");
    expect(head()).not.toContain("$");
  });
});

describe("호가 — 한쪽이 비어도 있는 쪽은 보인다(M9) · 기다림은 '없어요' 가 아니다(M1)", () => {
  it("매도가 없으면(상한가) 매수 호가만 그리고 '호가 정보가 없어요' 가 아니다", () => {
    st.asks = false;
    render();
    const q = section("quotes")!;
    expect(q.textContent).not.toContain("quotes.orderbookEmpty");
    expect(q.textContent).toContain("15,190원");
    expect(q.textContent).not.toContain("15,210원");
  });
  it("둘 다 비어야 '호가 정보가 없어요'", () => {
    st.asks = false;
    st.bids = false;
    render();
    expect(section("quotes")!.textContent).toContain("quotes.orderbookEmpty");
  });
  it("호가 질의가 시작 전(isPending)이면 '호가 정보가 없어요' 를 보이지 않는다", () => {
    st.bookPending = true;
    render();
    const q = section("quotes")!;
    expect(q.textContent).not.toContain("quotes.orderbookEmpty");
    expect(q.textContent).not.toContain("quotes.orderbookFail");
    expect(q.querySelector("[aria-busy]")).not.toBeNull();
  });
  it("체결 탭도 같다 — 막 켜진 질의가 '체결 내역이 없어요' 로 비치지 않는다", async () => {
    st.tradesPending = true;
    render();
    const tab = [...container.querySelectorAll("[role=radio]")].find(
      (e) => e.textContent === "quotes.trades",
    ) as HTMLElement;
    await act(async () => tab.click());
    expect(section("quotes")!.textContent).not.toContain("quotes.tradesEmpty");
    expect(section("quotes")!.querySelector("[aria-busy]")).not.toBeNull();
  });
});

describe("오늘 시세 — 상세 시세의 값, 없으면 그 시장 거래일의 오늘 봉(M7, I-13b 20)", () => {
  const bar = (timestamp: string): Bar => ({
    timestamp,
    openPrice: "100",
    highPrice: "110",
    lowPrice: "95",
    closePrice: "105",
    volume: "12345",
  });
  afterEach(() => vi.useRealTimers());
  const at = (iso: string) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(iso));
  };
  const todayRows = () => section("today")?.textContent ?? "";

  it("상세 시세가 주면(나무) 시가 · 고가 · 저가 · 거래량 · 상한가(critical) · 하한가(informative) — 일봉을 부르지 않는다", () => {
    namu();
    render();
    const t = section("today")!;
    for (const k of [
      "today.open",
      "today.high",
      "today.low",
      "today.volume",
      "info.upperLimit",
      "info.lowerLimit",
    ])
      expect(t.textContent).toContain(k);
    expect(t.innerHTML).toContain("text-fg-critical");
    expect(t.innerHTML).toContain("text-fg-informative");
    expect(section("info")!.textContent).not.toContain("info.upperLimit");
    expect(st.candlesEnabled.every((e) => !e)).toBe(true);
  });
  it("미국: 상하한가 칸이 null 이면 줄이 없다", () => {
    namu();
    us();
    render();
    expect(section("today")!.textContent).not.toContain("info.upperLimit");
  });
  it("미국 종목: 한국 자정 뒤(뉴욕은 아직 같은 날)에도 오늘 봉이 있다 — 띠가 사라지지 않는다", () => {
    // 한국 10-30 02:00 = 뉴욕 10-29 13:00. 1d 봉은 현지 자정 고정(뉴욕 10-29)
    at("2026-10-30T02:00:00+09:00");
    st.priceCurrency = "USD";
    st.bars = [
      bar("2026-10-28T00:00:00-04:00"),
      bar("2026-10-29T00:00:00-04:00"),
    ];
    render();
    expect(todayRows()).toContain("today.open");
    expect(todayRows()).toContain("today.volume");
  });
  it("미국 종목: 어제(뉴욕) 봉만 있으면 오늘 봉 줄은 없다", () => {
    at("2026-10-30T02:00:00+09:00");
    st.priceCurrency = "USD";
    st.bars = [bar("2026-10-28T00:00:00-04:00")];
    render();
    expect(todayRows()).not.toContain("today.open");
  });
  it("국내 종목: 한국 날짜로 가른다 — 순서를 가정하지 않는다(최신이 앞이어도)", () => {
    at("2026-10-29T13:00:00+09:00");
    st.bars = [
      bar("2026-10-29T00:00:00+09:00"),
      bar("2026-10-28T00:00:00+09:00"),
    ];
    render();
    expect(todayRows()).toContain("today.open");
  });
  it("국내 종목: 어제 봉만 있으면(휴장 · 장 시작 전) 오늘 봉 네 줄이 없다", () => {
    at("2026-10-29T08:00:00+09:00");
    st.bars = [bar("2026-10-28T00:00:00+09:00")];
    render();
    expect(todayRows()).not.toContain("today.open");
  });
  it("통화를 아직 모르면(시세 · 정보 · 마스터 모두 오는 중) 한국 날짜로 오늘 봉을 가르지 않고 기다린다 — 값이 없다", () => {
    at("2026-10-30T03:00:00+09:00");
    st.currencyPending = true;
    st.bars = [bar("2026-10-29T00:00:00-04:00")];
    render();
    expect(todayRows()).not.toContain("$100.00");
    expect(todayRows()).not.toContain("100원");
  });
  it("통화가 늦게 오면(USD) 타이머를 기다리지 않고 그 렌더에서 바로 오늘 봉이 나온다 — 60초 안 보이던 결함", () => {
    at("2026-10-30T03:00:00+09:00");
    st.currencyPending = true;
    st.bars = [bar("2026-10-29T00:00:00-04:00")];
    render();
    st.currencyPending = false;
    st.priceCurrency = "USD";
    st.tradingSuspended = null;
    render();
    expect(todayRows()).toContain("today.open");
    expect(todayRows()).toContain("$100.00");
  });
  it("한국 23:00(두 시장의 날짜가 같은 시각)에서도 같다 — 늦게 온 통화로 바뀌어도 띠가 유지된다", () => {
    at("2026-10-29T23:00:00+09:00");
    st.currencyPending = true;
    st.bars = [bar("2026-10-29T00:00:00-04:00")];
    render();
    st.currencyPending = false;
    st.priceCurrency = "USD";
    st.tradingSuspended = null;
    render();
    expect(todayRows()).toContain("$100.00");
  });

  // ---- D2: 투자자별 줄 이름 칸 — 고정 폭 40 이 아니라 가장 긴 낱말 폭까지 ----------------------
  it("투자자별 라벨 칸은 고정 폭(w-10)이 아니다 — 최소 2.5rem(한국어 40 유지)에서 가장 긴 낱말 폭(max-content)까지 넓어지고, 낱말 안에서 꺾지 않는다", () => {
    st.investors = [
      {
        date: "2026-10-29",
        individual: "1",
        foreigner: "-2",
        institution: "3",
      },
    ];
    render();
    const band = section("investor")!;
    const grid = band.querySelector(".grid")!;
    expect(grid.className).toContain("minmax(2.5rem,max-content)");
    const labels = [...grid.querySelectorAll(":scope > span.text-end")];
    expect(labels.length).toBe(3);
    for (const l of labels) {
      expect(l.className).not.toContain("w-10");
      expect(l.className).not.toContain("break-all");
      expect(l.className).not.toContain("[overflow-wrap:anywhere]");
    }
    expect(grid.className).toContain("minmax(0,1fr)");
    expect(grid.className).toContain("max-w-none");
  });
});
