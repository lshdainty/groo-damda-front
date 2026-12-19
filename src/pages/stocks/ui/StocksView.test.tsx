// 증권 화면(폰) — 토스 · 나무가 같은 컴포넌트로 같은 모양(공통 보유 · 예수금 · 장 상태 · 환율)을 받는다.
// 띠 차례 · 금액 줄바꿈 · 부호 · 지수 이름 · 칩 글 · 출처 줄 · 실패/비었음 갈래 · 장 상태 글 · 주문 가능 줄
// (I-13 P 절 5 ~ 12 · I-13b 17 · 18 · 28 · 검수 H4 · M1 · 단계 4)
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { stripInvisibleBreaks } from "@/shared/lib/copy-clean";

/** 보이는 글 — 잇기 · 끊을 자리 글자(U+2060 · U+200B)를 걷은 글(복사한 글과 같다) */
const shown = (el: Element) => stripInvisibleBreaks(el.textContent ?? "");

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

type Q = "ok" | "error" | "null" | "unsupported";
const st = vi.hoisted(() => ({
  holdings: "ok" as
    "ok" | "error" | "empty" | "stale-error" | "loading" | "unsupported",
  /** 원화 · 달러 보유가 섞였다(서버가 원화 환산 합계를 낸다) */
  mixed: false,
  /** 증권사가 일간 손익을 주지 않는다(나무) */
  noDaily: false,
  cashKrw: "ok" as Q,
  cashUsd: "ok" as Q,
  /** 장 상태 — 시장마다 */
  market: "ok" as "ok" | "error" | "pending",
  mstate: { kr: "REGULAR", us: "BEFORE_OPEN" } as Record<string, string | null>,
  /** 장 일정을 주는 증권사(토스)는 날짜 · 정규장 시각이 온다 */
  schedule: true,
  idx: "ok" as "ok" | "error",
  fx: "ok" as "ok" | "null" | "error" | "stale",
  hide: false,
  watch: [] as { symbol: string; countryCode: string }[],
  indexEnabled: [] as boolean[],
  watchBroker: [] as string[],
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => {
      const names: Record<string, string> = {
        "market.KOSPI": "코스피",
        "market.KOSDAQ": "코스닥",
      };
      if (k in names) return names[k];
      if (o && "time" in o) return `${k}|${o.time}`;
      if (k.startsWith("market.") && o && "defaultValue" in o)
        return String(o.defaultValue);
      return k;
    },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

const q = (data: unknown, extra = {}) => ({
  data,
  error: null,
  isLoading: false,
  isPending: false,
  isFetching: false,
  isError: false,
  refetch: () => {},
  ...extra,
});
const failed = { isError: true };
const unsupported = {
  isError: true,
  error: { response: { status: 409, data: { code: "SEC_013" } } },
};
const summary = (
  currency: string,
  evalAmount: string,
  purchase: string,
  pl: string,
  rate: string,
  daily: string,
  count: number,
) => ({
  currency,
  purchaseAmount: purchase,
  evalAmount,
  profitLoss: pl,
  profitRate: rate,
  dailyProfitLoss: st.noDaily ? null : daily,
  dailyProfitRate: st.noDaily ? null : "-0.67",
  count,
});
const holding = (symbol: string, name: string, cur: string, v: string) => ({
  symbol,
  marketCode: null,
  name,
  holdingType: "STOCK",
  currency: cur,
  quantity: "10",
  sellableQuantity: null,
  avgPrice: "1",
  currentPrice: "1",
  purchaseAmount: "1",
  evalAmount: v,
  profitLoss: "5",
  profitRate: "12.34",
  dailyProfitLoss: null,
  dailyProfitRate: null,
  commission: null,
  tax: null,
});
const overview = () => {
  if (st.holdings === "empty")
    return {
      broker: "TOSS",
      accountId: "1",
      items: [],
      byCurrency: [],
      totalKrw: null,
      asOf: null,
    };
  const krw = summary(
    "KRW",
    "1834567890",
    "1500000000",
    "334567890",
    "22.30",
    "-12345678",
    1,
  );
  const usd = summary("USD", "6185.55", "5000", "1185.55", "23.71", "-3", 1);
  return {
    broker: "TOSS",
    accountId: "1",
    items: st.mixed
      ? [
          holding("U1", "미국종목", "USD", "6185.55"),
          holding("K1", "한국종목", "KRW", "8760000"),
        ]
      : [holding("K1", "한국종목", "KRW", "8760000")],
    byCurrency: st.mixed ? [krw, usd] : [krw],
    totalKrw: st.mixed
      ? summary(
          "KRW",
          "3302659766",
          "2900000000",
          "402659766",
          "13.88",
          "-12349833",
          2,
        )
      : krw,
    asOf: null,
  };
};

vi.mock("@/features/stock/model/useSecurities", () => ({
  useSecuritiesHoldings: () =>
    st.holdings === "loading"
      ? q(undefined, { isLoading: true, isPending: true })
      : st.holdings === "error"
        ? q(undefined, failed)
        : st.holdings === "unsupported"
          ? q(undefined, unsupported)
          : q(overview(), st.holdings === "stale-error" ? failed : {}),
  useSecuritiesExchangeRate: () =>
    st.fx === "error"
      ? q(undefined, failed)
      : q(
          {
            base: "USD",
            quote: "KRW",
            rate: st.fx === "null" ? null : 1385.2,
            asOf: null,
          },
          st.fx === "stale" ? failed : {},
        ),
  useSecuritiesCash: (_b: string, currency: "KRW" | "USD") => {
    const mode = currency === "KRW" ? st.cashKrw : st.cashUsd;
    if (mode === "error") return q(undefined, failed);
    if (mode === "unsupported") return q(undefined, unsupported);
    const v =
      mode === "null" ? null : currency === "KRW" ? "200000000" : "12345.67";
    // 토스는 주문 가능 금액(orderable)만, 나무 달러는 예수금(deposit)만 준다
    return q({
      broker: "TOSS",
      accountId: "1",
      currency,
      deposit: v,
      depositD2: null,
      orderable: v,
      withdrawable: null,
      asOf: null,
    });
  },
  useMarketStatus: (_b: string, market: "KR" | "US") =>
    st.market === "error"
      ? q(undefined, failed)
      : st.market === "pending"
        ? q(undefined, { isLoading: true, isPending: true })
        : q({
            market,
            state: market === "KR" ? st.mstate.kr : st.mstate.us,
            date: st.schedule ? "2026-10-29" : null,
            regularOpen: st.schedule
              ? market === "KR"
                ? "2026-10-29T09:00:00+09:00"
                : "2026-10-29T22:30:00+09:00"
              : null,
            regularClose: null,
            nextBusinessDay: null,
            asOf: null,
          }),
  useSecuritiesInstruments: () => q([]),
}));
vi.mock("@/features/stock/model/useTossStocks", () => ({
  useTossIndicatorPrices: (_s: string[], enabled: boolean) => {
    st.indexEnabled.push(enabled);
    if (!enabled) return q(undefined);
    return st.idx === "error"
      ? q(undefined, failed)
      : q([
          { symbol: "KOSPI", timestamp: null, lastPrice: "2651.12" },
          { symbol: "KR3Y", timestamp: null, lastPrice: "3.1" },
        ]);
  },
  useTossIndicatorCandles: () => new Map<string, number[]>(),
  useTossRankings: () => q({ rankings: [] }),
}));
vi.mock("@/shared/lib/groo/money-text", async (orig) => ({
  ...(await orig<typeof import("@/shared/lib/groo/money-text")>()),
  // 가리기 켬이면 지금 가리는 자리가 전부 "••••" 가 되는지 본다(P 절 7)
  useMasked: () => (text: string) => (st.hide ? "••••" : text),
}));
vi.mock("@/features/stock/api/watchlistApi", () => ({
  useWatchGroups: () => ({
    data: [{ rowId: 1, groupName: "g", sortOrder: 1, items: st.watch }],
    isLoading: false,
    isError: false,
    refetch: () => {},
  }),
  useCreateWatchGroup: () => ({ isPending: false, mutate: () => {} }),
  useRenameWatchGroup: () => ({ isPending: false, mutate: () => {} }),
  useDeleteWatchGroup: () => ({ isPending: false, mutateAsync: () => {} }),
}));
vi.mock("@/features/stock/model/useWatchQuotes", () => ({
  useWatchQuotes: (broker: string) => {
    st.watchBroker.push(broker);
    return {
      isLoading: false,
      isError: false,
      failed: null,
      retrying: false,
      retry: () => {},
      priceOf: () => ({ price: null, changePct: null }),
    };
  },
}));
vi.mock("@/features/stock/ui/phone/stock-search", () => ({
  StockSearchEntry: () => <button data-slot="stock-search-entry" />,
}));

const { StocksView } = await import("./StocksView");
let container: HTMLDivElement;
let root: Root;
let broker: "TOSS" | "NAMU" = "TOSS";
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
    holdings: "ok",
    mixed: false,
    noDaily: false,
    cashKrw: "ok",
    cashUsd: "ok",
    market: "ok",
    mstate: { kr: "REGULAR", us: "BEFORE_OPEN" },
    schedule: true,
    idx: "ok",
    fx: "ok",
    hide: false,
    watch: [],
    indexEnabled: [],
    watchBroker: [],
  });
  broker = "TOSS";
  // 2026-10-29 13:00 한국 — "장중 · 지금 시각" 이 벽시계를 타지 않게 고정한다
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-29T04:00:00Z"));
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  vi.useRealTimers();
  act(() => root.unmount());
  container.remove();
});
const render = (layout: "phone" | "desk" = "phone", path?: string) =>
  act(() =>
    root.render(
      <MemoryRouter
        initialEntries={[path ?? `/desk/stocks/${broker.toLowerCase()}`]}
      >
        <StocksView broker={broker} layout={layout} />
      </MemoryRouter>,
    ),
  );
const rerender = () => {
  act(() => root.unmount());
  root = createRoot(container);
  render();
};
const section = (name: string) =>
  container.querySelector(`[data-section=${name}]`)!;
const rowNames = () =>
  [...section("invest").querySelectorAll("li")].map(
    (li) => li.textContent ?? "",
  );
const inOrder = (keys: string[]) => {
  const names = rowNames();
  const idx = keys.map((k) => names.findIndex((n) => n.includes(k)));
  expect(idx.every((i) => i >= 0)).toBe(true);
  expect([...idx].sort((a, b) => a - b)).toEqual(idx);
};
/** 나무 — 장 일정 · 일간 손익을 주지 않고 원화 · 달러 보유가 섞인 계좌 */
const namu = () => {
  broker = "NAMU";
  st.schedule = false;
  st.noDaily = true;
  st.mixed = true;
};

describe("두 증권사 같은 틀", () => {
  for (const b of ["TOSS", "NAMU"] as const)
    it(`${b}: 띠 차례는 내 투자 → 시장 → 종목, 머리는 TopNavigation(← + 증권)`, () => {
      broker = b;
      render();
      const secs = [...container.querySelectorAll("[data-band]")].map((e) =>
        e.getAttribute("data-section"),
      );
      expect(secs).toEqual(["invest", "market", "stocks"]);
      expect(
        container.querySelector("header[data-slot=top-navigation]"),
      ).not.toBeNull();
      expect(container.querySelector("h1")!.textContent).toBe("nav.title");
    });
  it("관심 시세는 그 탭의 증권사로 부른다", () => {
    render();
    expect(st.watchBroker[st.watchBroker.length - 1]).toBe("TOSS");
    broker = "NAMU";
    rerender();
    expect(st.watchBroker[st.watchBroker.length - 1]).toBe("NAMU");
  });
  it("토스: 칩 글에 숫자가 없고(보유 · 관심 · 발견) 토스 출처 줄", () => {
    render();
    const chips = [...container.querySelectorAll("[role=tab]")].map(
      (e) => e.textContent,
    );
    expect(chips).toEqual([
      "segments.holdings",
      "segments.watch",
      "segments.discover",
    ]);
    expect(chips.join("")).not.toMatch(/\d/);
    expect(container.textContent).toContain("market.dataNotice");
  });
  it("나무: 지수 줄 · 발견 · 일간 손익 · 다른 증권사 권유 글이 없고 지수를 부르지 않는다", () => {
    namu();
    render();
    const all = container.textContent!;
    expect(all).not.toContain("holding.dailyPnl");
    expect(all).not.toContain("segments.discover");
    expect(all).not.toContain("코스피");
    expect(all).not.toContain("connect.");
    expect(all).toContain("namu.dataNotice");
    expect(st.indexEnabled.every((e) => !e)).toBe(true);
    // 시장 띠의 줄 = 환율 하나뿐(지수 줄 없음)
    expect(
      section("market").querySelectorAll("[data-slot=list-item]").length,
    ).toBe(1);
  });
});

describe("내 투자 — 서버가 낸 통화별 요약 · 원화 환산 합계", () => {
  it("한 통화: 지표는 '내 투자 평가금액', 키-값 차례 매입금액 → 일간 손익 → 주문 가능 원화 → 주문 가능 달러 → 보유 종목 (I-13b 18)", () => {
    render();
    expect(section("invest").textContent).toContain("summary.title");
    inOrder([
      "holding.purchaseAmount",
      "holding.dailyPnl",
      "invest.orderableKrw",
      "invest.orderableUsd",
      "summary.holdingsCount",
    ]);
    const text = shown(section("invest"));
    expect(text).toContain("200,000,000");
    expect(text).toContain("$12,345.67");
    // 수익률은 % 문자열 그대로 — 22.30% (비율로 읽어 0.22% 가 되지 않는다)
    expect(text).toContain("22.30%");
  });
  it("섞이면(나무): 원화 환산 합계 + 적용 환율 · 국내 평가 · 해외 평가 다음 매입 → 주문 가능 원화 → 예수금 달러 → 보유 종목", () => {
    namu();
    render();
    const text = section("invest").textContent!;
    expect(text).toContain("namu.krwTotal");
    expect(text).toContain("≈");
    expect(text).toContain("namu.fxApplied");
    inOrder([
      "namu.domesticValue",
      "namu.overseasValue",
      "holding.purchaseAmount",
      "invest.orderableKrw",
      "invest.depositUsd",
      "summary.holdingsCount",
    ]);
    expect(text).toContain("namu.countSplit");
    // 나무에는 '주문 가능 · 달러' 가 아니라 '예수금 · 달러' 다
    expect(text).not.toContain("invest.orderableUsd");
  });
  it("섞이면 보유 목록 위에 통화 거르기, 한 통화면 없다", () => {
    render();
    expect(
      container.querySelector("[aria-label='namu.filterAria']"),
    ).toBeNull();
    st.mixed = true;
    rerender();
    expect(
      container.querySelector("[aria-label='namu.filterAria']"),
    ).not.toBeNull();
  });
  it("예수금 값이 비어 오면(null) 그 줄을 그리지 않는다 · 증권사가 주지 않으면(409) 줄이 없다", () => {
    st.cashKrw = "null";
    st.cashUsd = "unsupported";
    render();
    const t = section("invest").textContent!;
    expect(t).not.toContain("invest.orderableKrw");
    expect(t).not.toContain("invest.orderableUsd");
  });
  it("예수금 질의가 실패하면 이름만 두고 값 자리를 비운다 — '—' 를 두지 않는다(content-placeholder.md 113)", () => {
    st.cashKrw = "error";
    st.cashUsd = "error";
    render();
    const rows = rowNames();
    expect(rows.find((n) => n.includes("invest.orderableKrw"))).toBe(
      "invest.orderableKrw",
    );
    expect(rows.find((n) => n.includes("invest.orderableUsd"))).toBe(
      "invest.orderableUsd",
    );
    expect(section("invest").textContent).not.toContain("invest.failTitle");
  });
  it("지표 금액은 쉼표 뒤에서만 줄바꿈하고(끊을 자리 상자), 증감에 +/− 부호가 없다", () => {
    render();
    const v = container.querySelector("[data-slot=card-stat-value]")!;
    expect(v.querySelectorAll("[data-comma-break]").length).toBeGreaterThan(0);
    const delta = container.querySelector("[data-slot=delta-value]")!;
    expect(delta.textContent).toMatch(/^▲/);
    expect(delta.textContent).not.toMatch(/[+−-]/);
  });
  it("미국 보유는 달러 표기(원 없음)", () => {
    st.mixed = true;
    render();
    const rows = shown(section("stocks"));
    expect(rows).toContain("$6,185.55");
    expect(rows).toContain("한국종목");
  });
  it("보유 질의 실패는 '불러오지 못했어요' 한 벌이고 연결 안내가 아니다 — 지표 값 자리는 비운다", () => {
    st.holdings = "error";
    render();
    expect(container.textContent).toContain("invest.failTitle");
    expect(container.textContent).toContain("holdings.failTitle");
    expect(container.textContent).not.toContain("connect.");
  });
  it("보유가 없으면 빈 상태(지표 0 · '보유 중인 종목이 없어요')", () => {
    st.holdings = "empty";
    render();
    expect(container.textContent).not.toContain("invest.failTitle");
    expect(container.textContent).toContain("holdings.empty");
    const value = section("invest").querySelector(
      "[data-slot=card-stat-value]",
    )!;
    expect(value.textContent).toMatch(/^0/);
  });
  it("증권사가 보유를 주지 않으면(409) 실패가 아니라 안내", () => {
    st.holdings = "unsupported";
    render();
    expect(container.textContent).not.toContain("holdings.failTitle");
    expect(container.textContent).toContain("unsupported.feature");
  });
  it("보유가 폴링에서 실패해도 받아 둔 내 투자 · 보유 목록이 그대로다 — 섹션 첫 줄에 Callout", () => {
    st.holdings = "stale-error";
    st.mixed = true;
    render();
    expect(container.textContent).not.toContain("invest.failTitle");
    expect(container.textContent).not.toContain("holdings.failTitle");
    expect(shown(container)).toContain("$6,185.55");
    expect(container.textContent).toContain("한국종목");
    const bands = container.querySelectorAll("[data-slot=price-stale-callout]");
    expect(bands.length).toBeGreaterThanOrEqual(1);
    expect(bands[0]!.textContent).toContain("detail.priceFail");
    expect(bands[0]!.textContent).toContain("detail.priceStale");
    expect(container.querySelector("[data-slot=price-fail-band]")).toBeNull();
    const invest = section("invest");
    const callout = invest.querySelector("[data-slot=price-stale-callout]")!;
    const label = [...invest.querySelectorAll("*")].find(
      (e) => e.children.length === 0 && e.textContent === "namu.krwTotal",
    )!;
    expect(
      callout.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
  it("폴링이 모두 정상이면 시세 실패 Callout · 띠가 없다", () => {
    render();
    expect(container.querySelector("[data-slot=price-fail-band]")).toBeNull();
    expect(
      container.querySelector("[data-slot=price-stale-callout]"),
    ).toBeNull();
  });
  it("금액 가리기를 켜면 내 투자 · 보유 줄의 금액이 모두 가려진다", () => {
    st.hide = true;
    st.mixed = true;
    render();
    const t = container.textContent!;
    expect(t).not.toContain("3,302,659,766");
    expect(t).not.toContain("1,834,567,890");
    expect(t).not.toContain("$6,185.55");
    expect(t).not.toContain("8,760,000");
    expect(t).toContain("••••");
  });
});

describe("시장 띠 — 장 상태 · 지수 · 환율은 구역마다 따로 실패한다(검수 H4)", () => {
  const states = () =>
    container.querySelector("[data-slot=market-states]")?.textContent ?? "";

  it("두 시장 모두 판정한다 — 국내 장중 · 미국 개장 전(오후 10:30) · 점은 정규장만 열림", () => {
    render();
    expect(states()).toContain("market.live|");
    expect(states()).toContain("market.preopen|오후 10:30");
    const dots = container.querySelectorAll(
      "[data-slot=market-states] li > span[aria-hidden]",
    );
    expect(dots).toHaveLength(2);
    expect(dots[0]!.className).toContain("bg-fg-positive");
    expect(dots[1]!.className).toContain("bg-stroke-neutral-solid");
  });
  it("장 상태가 아직이면 '휴장' 이 아니라 Skeleton 이다", () => {
    st.market = "pending";
    render();
    expect(states()).not.toContain("market.holiday");
    expect(
      container.querySelectorAll("[data-slot=market-state-pending]"),
    ).toHaveLength(2);
  });
  it("장 상태가 실패하면 그 시장 칸을 줄에서 뺀다 — '휴장' 으로 지어내지 않고, 지수 · 환율은 그대로", () => {
    st.market = "error";
    render();
    expect(container.querySelector("[data-slot=market-states]")).toBeNull();
    expect(container.textContent).not.toContain("market.holiday");
    expect(container.textContent).not.toContain("market.failTitle");
    const m = section("market").textContent!;
    expect(m).toContain("코스피");
    expect(m).toContain("1,385.20");
  });
  it("장 일정을 받았는데 그날 정규장이 없을 때만 휴장이다", () => {
    st.mstate = { kr: "CLOSED", us: "CLOSED" };
    render();
    expect(states()).toContain("market.afterClose");
    expect(states()).not.toContain("market.holiday");
  });
  it("여덟 가지 상태 글이 모두 그려진다(장 일정을 주지 않는 나무)", () => {
    namu();
    const cases: [string, string][] = [
      ["PRE", "market.state.PRE"],
      ["AFTER", "market.state.AFTER"],
      ["DAYTIME", "market.state.DAYTIME"],
      ["SINGLE_PRICE", "market.state.SINGLE_PRICE"],
      ["HALTED", "market.state.HALTED"],
      ["BEFORE_OPEN", "market.state.BEFORE_OPEN"],
      ["CLOSED", "market.afterClose"],
      ["REGULAR", "market.live"],
    ];
    for (const [state, label] of cases) {
      st.mstate = { kr: state, us: state };
      rerender();
      expect(section("market").textContent).toContain(label);
    }
  });
  it("장 상태를 모르면(null) 그 시장을 그리지 않는다 — 환율 줄은 남는다", () => {
    st.mstate = { kr: null, us: null };
    render();
    expect(container.querySelector("[data-slot=market-states]")).toBeNull();
    expect(section("market").textContent).toContain("summary.fxRate");
  });
  it("모르는 지수 심볼(KR3Y)은 코스닥으로 접히지 않고 그리지 않는다", () => {
    render();
    const m = section("market").textContent!;
    expect(m).toContain("코스피");
    expect(m).not.toContain("코스닥");
    expect(m).not.toContain("3.1");
  });
  it("지수만 실패하면 지수 줄만 비고 상태 줄 · 환율은 남는다(띠 전체 실패 아님)", () => {
    st.idx = "error";
    render();
    const m = section("market").textContent!;
    expect(m).not.toContain("market.failTitle");
    expect(m).not.toContain("코스피");
    expect(states()).toContain("market.live");
    expect(m).toContain("1,385.20");
  });
  it("환율을 못 구하면 값 자리에 '환율 없음'", () => {
    st.fx = "null";
    render();
    expect(section("market").textContent).toContain("namu.fxUnavailableShort");
  });
  it("받아 둔 환율이 있으면 폴링 한 번의 실패로 실패 한 벌을 띄우지 않는다", () => {
    namu();
    st.fx = "stale";
    st.market = "error";
    render();
    expect(section("market").textContent).not.toContain("market.failTitle");
    expect(section("market").textContent).toContain("1,385.20");
  });
  it("구역이 전부 실패할 때만 '시장 정보를 불러오지 못했어요' 한 벌 — 토스(지수 포함) · 나무", () => {
    st.market = "error";
    st.idx = "error";
    st.fx = "error";
    render();
    expect(section("market").textContent).toContain("market.failTitle");
    namu();
    st.market = "error";
    st.fx = "error";
    rerender();
    expect(section("market").textContent).toContain("market.failTitle");
  });
});

// 폭이 768 을 넘나들어도(phone ↔ desk) 쓰던 관심 그룹 이름이 남는다 — "폼은 갈림 밖"(I-wrap-b1 ε 9).
describe("폭이 바뀌어도 관심 그룹 폼이 남는다 (I-wrap-b1 ε 9)", () => {
  const renderAt = (layout: "phone" | "desk") =>
    render(layout, "/desk/stocks/namu?tab=watch");
  const nameInput = () =>
    document.body.querySelector<HTMLInputElement>("[role=dialog] input");
  it("폰에서 쓰던 이름이 넓은 화면 · 다시 폰에서도 그대로다", () => {
    broker = "NAMU";
    renderAt("phone");
    const add = [...container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("watch.groupAdd"),
    );
    if (!add) throw new Error("그룹 추가 줄을 찾지 못했다");
    act(() => add.click());
    const input = nameInput();
    if (!input) throw new Error("그룹 이름 칸을 찾지 못했다");
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value",
    )?.set;
    act(() => {
      setter?.call(input, "배당주 모음");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });

    renderAt("desk");
    expect(nameInput()?.value).toBe("배당주 모음");
    renderAt("phone");
    expect(nameInput()?.value).toBe("배당주 모음");
  });
});
