// 관심 시세 훅 본체(I-13 22 · I-13b 16) — 그 탭의 증권사로 공통 시세를 부르고(50 씩 묶음), 받은 값은 안 보이게 돼도 남긴다.
// 전일 종가는 시세에 실려 온다 — 토스도 서버가 채운다(예전 토스 탭은 종목마다 일봉을 따로 불렀다)
import { act, useEffect, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { waitUntil } from "@/shared/lib/wait-until.test-utils";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const getPrices = vi.hoisted(() => vi.fn());
const getCandles = vi.hoisted(() => vi.fn());
vi.mock("../api/securitiesApi", async (orig) => ({
  ...(await orig<typeof import("../api/securitiesApi")>()),
  securitiesApi: { getPrices, getCandles },
}));

const { useWatchQuotes } = await import("./useWatchQuotes");

let root: Root;
let container: HTMLDivElement;
const holder: { current: ReturnType<typeof useWatchQuotes> | null } = {
  current: null,
};
let broker: "TOSS" | "NAMU" = "NAMU";
function Probe({ symbols }: { symbols: string[] }) {
  const v = useWatchQuotes(broker, symbols);
  useEffect(() => {
    holder.current = v;
  });
  return null;
}
const mount = (symbols: string[], wrap?: ReactNode) =>
  act(async () => {
    root.render(
      <QueryClientProvider client={qc}>
        <Probe symbols={symbols} />
        {wrap}
      </QueryClientProvider>,
    );
  });
let qc: QueryClient;
/** 받기를 마치고 [cond] 가 설 때까지 — 정해 둔 시간(옛 20ms)을 자지 않는다 */
const until = async (cond: () => boolean) => {
  await waitUntil(() => qc.isFetching() === 0 && cond());
  expect(cond()).toBe(true);
};
/** 부정 대기 — "아무것도 부르지 않는다 · 값이 그대로 남는다" 는 설 조건이 없어 잠깐 자고 본다 */
const quiet = () =>
  act(async () => void (await new Promise((r) => setTimeout(r, 20))));

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  getPrices.mockReset();
  getCandles.mockReset();
  broker = "NAMU";
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  holder.current = null;
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("관심 시세", () => {
  it("그 탭의 증권사로 부른다(기본 증권사가 아니다) — 토스 · 나무 같은 경로", async () => {
    getPrices.mockResolvedValue([
      {
        symbol: "A",
        price: 110,
        currency: "KRW",
        previousClose: 100,
        marketState: "REGULAR",
      },
    ]);
    await mount(["A"]);
    await until(() => getPrices.mock.calls.length > 0);
    expect(getPrices).toHaveBeenCalledTimes(1);
    expect(getPrices).toHaveBeenCalledWith(["A"], "NAMU");
    // 토스 탭도 같은 경로 · 같은 모양 — 전일 종가를 위해 일봉을 따로 부르지 않는다
    act(() => root.unmount());
    root = createRoot(container);
    qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    broker = "TOSS";
    await mount(["A"]);
    await until(() => holder.current?.priceOf("A").price === 110);
    expect(getPrices).toHaveBeenLastCalledWith(["A"], "TOSS");
    expect(holder.current!.priceOf("A")).toEqual({ price: 110, changePct: 10 });
    expect(getCandles).not.toHaveBeenCalled();
  });
  it("등락률은 전일 종가에서 센다(+10%), 전일 종가가 없거나 0 이면 null", async () => {
    getPrices.mockResolvedValue([
      {
        symbol: "A",
        price: 110,
        currency: "KRW",
        previousClose: 100,
        marketState: null,
      },
      {
        symbol: "B",
        price: 5,
        currency: "KRW",
        previousClose: null,
        marketState: null,
      },
      {
        symbol: "C",
        price: 5,
        currency: "KRW",
        previousClose: 0,
        marketState: null,
      },
    ]);
    await mount(["A", "B", "C"]);
    await until(() => holder.current?.priceOf("A").price === 110);
    expect(holder.current!.priceOf("A")).toEqual({ price: 110, changePct: 10 });
    expect(holder.current!.priceOf("B").changePct).toBeNull();
    expect(holder.current!.priceOf("C").changePct).toBeNull();
    expect(holder.current!.priceOf("없는종목")).toEqual({
      price: null,
      changePct: null,
    });
  });
  it("51개는 두 묶음(50 + 1)으로 나눠 부른다", async () => {
    getPrices.mockResolvedValue([]);
    const symbols = Array.from({ length: 51 }, (_, i) => `S${i}`);
    await mount(symbols);
    await until(() => getPrices.mock.calls.length >= 2);
    expect(getPrices).toHaveBeenCalledTimes(2);
    const sizes = getPrices.mock.calls
      .map((c) => (c[0] as string[]).length)
      .sort((a, b) => a - b);
    expect(sizes).toEqual([1, 50]);
  });
  it("받은 값은 심볼 목록에서 빠져도(그룹이 화면 밖으로 나가도) 남는다", async () => {
    getPrices.mockResolvedValue([
      {
        symbol: "A",
        price: 110,
        currency: "KRW",
        previousClose: 100,
        marketState: null,
      },
    ]);
    await mount(["A"]);
    await until(() => holder.current?.priceOf("A").price === 110);
    await mount([]);
    await quiet();
    expect(holder.current!.priceOf("A").price).toBe(110);
  });
  it("심볼이 없으면 아무것도 부르지 않는다", async () => {
    await mount([]);
    await quiet();
    expect(getPrices).not.toHaveBeenCalled();
  });
  it("모든 묶음이 실패하면 isError", async () => {
    getPrices.mockRejectedValue(new Error("x"));
    await mount(["A"]);
    await until(() => holder.current?.isError === true);
    expect(holder.current!.isError).toBe(true);
  });

  it("값 없이 처음 실패한 묶음이 있으면 load(Result Section), 받아 둔 값이 있는 채 실패면 stale(Callout) — 검수 2차 L4", async () => {
    getPrices.mockRejectedValue(new Error("down"));
    await mount(["A"]);
    await until(() => holder.current?.failed === "load");
    expect(holder.current!.failed).toBe("load");
    getPrices.mockReset();
    getPrices.mockResolvedValue([
      { symbol: "A", price: 110, currency: "KRW", previousClose: 100 },
    ]);
    await act(async () => {
      await qc.refetchQueries();
    });
    await until(() => holder.current?.failed === null);
    expect(holder.current!.failed).toBeNull();
    getPrices.mockRejectedValue(new Error("down"));
    await act(async () => {
      await qc.refetchQueries().catch(() => undefined);
    });
    await until(() => holder.current?.failed === "stale");
    expect(holder.current!.failed).toBe("stale");
  });
});
