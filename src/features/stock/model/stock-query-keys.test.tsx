// 받는 개수가 다른 질의는 캐시를 나눠 쓰지 않는다 — 개수(limit · count)도 질의 키에 든다
//   · 종목 검색: 종목 추가(8) · 종목 찾기(20)가 같은 검색어면 한 키를 썼다 → 종목 추가에서 받은 8건이 종목 찾기에 그대로 보였다
//   · 체결 · 랭킹도 같은 꼴(개수가 키에 빠짐)이라 함께 막는다
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { waitUntil } from "@/shared/lib/wait-until.test-utils";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const api = vi.hoisted(() => ({
  searchStocks: vi.fn(),
  getTrades: vi.fn(),
  getRankings: vi.fn(),
}));
vi.mock("../api/stockApi", async (orig) => ({
  ...(await orig<typeof import("../api/stockApi")>()),
  stockApi: { searchStocks: api.searchStocks, getRankings: api.getRankings },
}));
vi.mock("../api/securitiesApi", async (orig) => ({
  ...(await orig<typeof import("../api/securitiesApi")>()),
  securitiesApi: { getTrades: api.getTrades },
}));

const { useStockSearch } = await import("./useStockMaster");
const { useTossRankings } = await import("./useTossStocks");
const { useSecuritiesTrades } = await import("./useSecurities");

let root: Root;
let container: HTMLDivElement;
let qc: QueryClient;
const seen: Record<string, number | undefined> = {};

const item = (i: number) => ({
  rowId: i,
  countryCode: "KR",
  marketCode: "KOSPI",
  symbol: String(i).padStart(6, "0"),
  nameKr: `삼성${i}`,
  nameEn: null,
  securityType: "STOCK",
  currency: "KRW",
});

// 받은 줄 수를 그린 뒤에 적는다 — 그리는 중에 바깥 값을 고치지 않는다
function useSeen(key: string, data: unknown) {
  const n = (data as unknown[] | undefined)?.length;
  useEffect(() => {
    seen[key] = n;
  });
}
function Search({ limit }: { limit: number }) {
  useSeen(`search:${limit}`, useStockSearch("삼성", limit).data);
  return null;
}
function Trades({ count }: { count: number }) {
  useSeen(`trades:${count}`, useSecuritiesTrades("TOSS", "005930", count).data);
  return null;
}
function Rankings({ count }: { count: number }) {
  useSeen(
    `rankings:${count}`,
    useTossRankings("SURGE" as never, "KR", "1d" as never, { count }).data,
  );
  return null;
}

const show = (node: React.ReactNode) =>
  act(async () => {
    root.render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
  });
/** [key] 의 질의를 다 받고 그린 뒤까지 — 정해 둔 시간(옛 20ms)이 아니라 "받는 중 0 + 그 줄 수가 적힘" 을 본다 */
const settled = async (key: string) => {
  await waitUntil(() => qc.isFetching() === 0 && seen[key] !== undefined);
  expect(seen[key]).toBeDefined();
};

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  for (const k of Object.keys(seen)) delete seen[k];
  api.searchStocks.mockReset();
  api.searchStocks.mockImplementation(
    async (_kw: string, opts?: { size?: number }) => ({
      content: Array.from({ length: opts?.size ?? 0 }, (_, i) => item(i + 1)),
      meta: {},
    }),
  );
  api.getTrades.mockReset();
  api.getTrades.mockImplementation(
    async (_s: string, _b: string, count: number) =>
      Array.from({ length: count }, (_, i) => ({ i })),
  );
  api.getRankings.mockReset();
  api.getRankings.mockImplementation(
    async (_t: string, _m: string, _d: string, o: { count: number }) =>
      Array.from({ length: o.count }, (_, i) => ({ i })),
  );
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("받는 개수가 다른 질의는 캐시를 나눠 쓰지 않는다", () => {
  it("종목 추가(8건)에서 받은 결과가 같은 검색어의 종목 찾기(20건)에 그대로 보이지 않는다", async () => {
    await show(<Search limit={8} />);
    await settled("search:8");
    expect(seen["search:8"]).toBe(8);
    // 종목 찾기를 연다 — 같은 검색어, 20건
    await show(
      <>
        <Search limit={8} />
        <Search limit={20} />
      </>,
    );
    await settled("search:20");
    expect(api.searchStocks).toHaveBeenCalledTimes(2);
    expect(api.searchStocks.mock.calls[1]?.[1]).toEqual({ size: 20 });
    expect(seen["search:20"]).toBe(20);
    // 종목 추가 쪽은 제 8건 그대로
    expect(seen["search:8"]).toBe(8);
  });

  it("체결 — 개수가 다르면 따로 받는다", async () => {
    await show(<Trades count={20} />);
    await settled("trades:20");
    await show(
      <>
        <Trades count={20} />
        <Trades count={50} />
      </>,
    );
    await settled("trades:50");
    expect(api.getTrades).toHaveBeenCalledTimes(2);
    expect(seen["trades:50"]).toBe(50);
    expect(seen["trades:20"]).toBe(20);
  });

  it("랭킹 — 개수가 다르면 따로 받는다", async () => {
    await show(<Rankings count={10} />);
    await settled("rankings:10");
    await show(
      <>
        <Rankings count={10} />
        <Rankings count={20} />
      </>,
    );
    await settled("rankings:20");
    expect(api.getRankings).toHaveBeenCalledTimes(2);
    expect(seen["rankings:20"]).toBe(20);
    expect(seen["rankings:10"]).toBe(10);
  });
});
