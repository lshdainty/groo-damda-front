// 종목 상세 차트 실패 — 빈 차트가 아니라 차트 자리 실패 한 벌 + [다시 시도], 실패면 기간 칩을 걷고 다시 열면 돌아온다.
// 토스 · 나무 상세가 같은 머리(HeadBand → ChartBlock)를 쓴다. 증권 구독 없이 돌도록 캔들 조회 · 연결 여부 · 차트 엔진을 흉내 낸다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

// 증권사가 연결돼 있다 — 차트를 그리는 경우
vi.mock("@/features/stock/model/chart-range", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/features/stock/model/chart-range")
  >()),
  useCandleAvailability: () => "yes",
}));

const getCandles = vi.fn();
vi.mock("@/features/stock/api/securitiesApi", () => ({
  securitiesApi: {
    getCandles: (...args: unknown[]) => getCandles(...args),
  },
}));

// 차트 엔진(캔버스)은 jsdom 에서 그릴 수 없다 — 부르는 모양만 받아 준다
vi.mock("lightweight-charts", () => {
  const series = () => ({ setData: () => {}, applyOptions: () => {} });
  const timeScale = {
    subscribeVisibleLogicalRangeChange: () => {},
    unsubscribeVisibleLogicalRangeChange: () => {},
    setVisibleLogicalRange: () => {},
  };
  return {
    createChart: () => ({
      addSeries: series,
      priceScale: () => ({ applyOptions: () => {} }),
      applyOptions: () => {},
      subscribeCrosshairMove: () => {},
      unsubscribeCrosshairMove: () => {},
      timeScale: () => timeScale,
      remove: () => {},
    }),
    CandlestickSeries: {},
    HistogramSeries: {},
    LineSeries: {},
    ColorType: { Solid: "solid" },
    CrosshairMode: { Normal: 0 },
    LineStyle: { Dashed: 2 },
    TickMarkType: { Year: 0 },
  };
});

const { HeadBand } = await import("./detail-parts");

/** 받기가 끝난 질의 — 실패 자리가 아닐 때 넘기는 질의 */
const idleQuery = {
  data: {},
  isError: false,
  isFetching: false,
  isFetchedAfterMount: true,
  refetch: async () => {},
};

let host: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  getCandles.mockReset();
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  host = null;
  root = null;
});

function mount() {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() =>
    root!.render(
      <HeadBand
        name="삼성전자"
        detail="005930"
        priceText="70,000원"
        pct={0.5}
        symbol="005930"
        isUs={false}
        broker="TOSS"
        query={idleQuery}
      />,
    ),
  );
  return host;
}

/** 걸린 약속(캔들 조회)이 풀린 뒤까지 그린다 */
async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

const failure = (el: HTMLElement) =>
  el.querySelector<HTMLElement>("[data-slot=result-section]");
const rangeChips = (el: HTMLElement) =>
  el.querySelector('[aria-label="chart.rangeAria"]');

const page = {
  candles: [
    {
      time: "2026-12-11T00:00:00Z",
      open: 1,
      high: 2,
      low: 1,
      close: 2,
      volume: 10,
    },
  ],
  nextBefore: null,
};

describe("종목 상세 차트 — 실패를 빈 차트로 보이지 않는다", () => {
  it("받는 중엔 차트 자리에 스켈레톤(모서리 16) · 빈 축은 숨김 · 기간 칩은 그대로", async () => {
    getCandles.mockReturnValue(new Promise(() => {}));
    const el = mount();
    await flush();
    const skeleton = el.querySelector<HTMLElement>(
      "[data-testid=stock-chart-skeleton]",
    );
    expect(skeleton).not.toBeNull();
    expect(skeleton!.getAttribute("data-radius")).toBe("16");
    expect(
      el.querySelector<HTMLElement>("[data-testid=stock-chart-canvas]")!.style
        .visibility,
    ).toBe("hidden");
    expect(failure(el)).toBeNull();
    expect(rangeChips(el)).not.toBeNull();
  });

  it("캔들을 받지 못하면 차트 자리에 실패 한 벌 + [다시 시도], 기간 칩은 걷는다", async () => {
    getCandles.mockRejectedValue(new Error("500"));
    const el = mount();
    await flush();
    const box = failure(el);
    expect(box).not.toBeNull();
    expect(box!.getAttribute("data-kind")).toBe("failure");
    expect(box!.textContent).toContain("chart.loadFailed");
    // 실패 꼬리 — "잠시 뒤 다시 시도해주세요." (common:loadFailedDesc)
    expect(box!.textContent).toContain("loadFailedDesc");
    expect(box!.querySelector("button")).not.toBeNull();
    // 빈 차트 · 스켈레톤을 남기지 않는다
    expect(el.querySelector("[data-testid=stock-chart-canvas]")).toBeNull();
    expect(el.querySelector("[data-testid=stock-chart-skeleton]")).toBeNull();
    expect(rangeChips(el)).toBeNull();
  });

  it("[다시 시도] 로 차트를 다시 받는 동안 실패 그대로 + 버튼 로딩, 받으면 실패가 걷히고 기간 칩이 돌아온다", async () => {
    getCandles.mockRejectedValueOnce(new Error("500"));
    const el = mount();
    await flush();
    expect(rangeChips(el)).toBeNull();

    // 다시 받는 동안 — 실패 그대로 + [다시 시도] 로딩, 차트 스켈레톤 · 기간 칩은 아직 없다(skeleton.md "다시 시도")
    let answer: (v: typeof page) => void = () => {};
    getCandles.mockReturnValueOnce(
      new Promise<typeof page>((resolve) => (answer = resolve)),
    );
    act(() => failure(el)!.querySelector("button")!.click());
    await flush();
    expect(getCandles).toHaveBeenCalledTimes(2);
    expect(failure(el)).not.toBeNull();
    expect(
      failure(el)!.querySelector("button")!.getAttribute("aria-busy"),
    ).toBe("true");
    expect(rangeChips(el)).toBeNull();

    await act(async () => answer(page));
    await flush();

    expect(getCandles).toHaveBeenCalledTimes(2);
    expect(failure(el)).toBeNull();
    expect(el.querySelector("[data-testid=stock-chart-canvas]")).not.toBeNull();
    expect(el.querySelector("[data-testid=stock-chart-skeleton]")).toBeNull();
    expect(rangeChips(el)).not.toBeNull();
  });

  it("[다시 시도] 가 또 실패하면 실패 그대로 — 버튼 로딩만 끝난다", async () => {
    getCandles.mockRejectedValue(new Error("500"));
    const el = mount();
    await flush();
    act(() => failure(el)!.querySelector("button")!.click());
    await flush();
    expect(getCandles).toHaveBeenCalledTimes(2);
    expect(failure(el)).not.toBeNull();
    expect(
      failure(el)!.querySelector("button")!.getAttribute("aria-busy"),
    ).toBeNull();
    expect(el.querySelector("[data-testid=stock-chart-canvas]")).toBeNull();
  });
});
