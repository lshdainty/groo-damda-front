// 자산 삭제 뒤 — 지운 자산에 딸린 질의는 다시 받지 않고 버린다(QA 12-30: 상세에서 지우면 잔액 추이 · 반복 · 거래 찾기를 다시 받아 404).
// 아직 보는 화면(떠나기 전 상세)이 있으면 그 화면이 떠난 뒤 버린다 — 보는 중에 버리면 다시 그려지며 새 질의로 곧바로 다시 받는다.
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  QueryClient,
  QueryClientProvider,
  QueryObserver,
} from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  assetKeys,
  cardKeys,
  expenseKeys,
  recurringTransactionKeys,
} from "@/shared/config";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("../api/assetApi", () => ({
  assetApi: { deleteAsset: vi.fn(async () => undefined) },
}));

const { useDeleteAsset, isAssetScopedQuery } = await import("./useAssets");

const ID = 902;
let client: QueryClient;
let container: HTMLDivElement;
let root: Root;
let del: ((id: number) => Promise<unknown>) | null = null;

function Probe({
  ready,
}: {
  ready: (del: (id: number) => Promise<unknown>) => void;
}) {
  const { mutateAsync } = useDeleteAsset();
  useEffect(() => ready(mutateAsync), [ready, mutateAsync]);
  return null;
}

const fetches: string[] = [];
const seed = (key: readonly unknown[]) => {
  client.setQueryData(key, { old: true });
  client.setQueryDefaults(key, {
    queryFn: async () => {
      fetches.push(JSON.stringify(key));
      return { fresh: true };
    },
  });
};
const watch = (key: readonly unknown[]) => {
  const o = new QueryObserver(client, {
    queryKey: key,
    queryFn: async () => {
      fetches.push(JSON.stringify(key));
      return { fresh: true };
    },
    staleTime: Infinity,
  });
  return o.subscribe(() => {});
};
const has = (key: readonly unknown[]) =>
  client.getQueryCache().find({ queryKey: key, exact: true }) !== undefined;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  fetches.length = 0;
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <Probe
          ready={(fn) => {
            del = fn;
          }}
        />
      </QueryClientProvider>,
    ),
  );
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  client.clear();
});

describe("isAssetScopedQuery — 자산 하나에 딸린 질의", () => {
  it.each([
    [assetKeys.detail(ID), true],
    [assetKeys.balanceTrend(ID, 12), true],
    [assetKeys.billing(ID), true],
    [[...assetKeys.all, "trades", ID], true],
    [cardKeys.performance(ID, "2026-12"), true],
    [recurringTransactionKeys.byAsset(ID), true],
    [expenseKeys.search({ assetId: ID, keyword: "" }), true],
    [expenseKeys.rangeSummary("2026-12-01", "2026-12-31", ID), true],
    [assetKeys.detail(901), false],
    [assetKeys.list(), false],
    [expenseKeys.search({ keyword: "점심" }), false],
    [expenseKeys.rangeSummary("2026-12-01", "2026-12-31"), false],
    [recurringTransactionKeys.list(), false],
  ])("%j → %s", (key, want) => {
    expect(isAssetScopedQuery(key, ID)).toBe(want);
  });
});

describe("useDeleteAsset — 지운 자산의 질의는 버린다", () => {
  it("보는 화면이 있는 지운 자산의 질의는 다시 받지 않고, 화면이 떠나면 버린다 · 남은 질의는 다시 받는다", async () => {
    const trend = assetKeys.balanceTrend(ID, 12);
    const byAsset = recurringTransactionKeys.byAsset(ID);
    const list = assetKeys.list();
    seed(trend);
    seed(byAsset);
    seed(list);
    const leaveTrend = watch(trend);
    const leaveByAsset = watch(byAsset);
    const leaveList = watch(list);

    await act(async () => {
      await del!(ID);
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    expect(fetches).toEqual([JSON.stringify(list)]);
    expect(has(trend)).toBe(true);

    act(() => leaveTrend());
    expect(has(trend)).toBe(false);
    expect(has(byAsset)).toBe(true);
    act(() => leaveByAsset());
    expect(has(byAsset)).toBe(false);
    expect(fetches).toEqual([JSON.stringify(list)]);
    leaveList();
  });

  it("보는 화면이 없는 지운 자산의 질의는 바로 버린다", async () => {
    const detail = assetKeys.detail(ID);
    const other = assetKeys.detail(901);
    seed(detail);
    seed(other);
    await act(async () => {
      await del!(ID);
    });
    expect(has(detail)).toBe(false);
    expect(has(other)).toBe(true);
  });
});
