// 카드 이용 내역 — 받지 못했으면(실패) 정렬(최근 · 금액 · 카테고리)도 함께 숨긴다.
// 정렬은 받아 둔 이용 내역만 다시 늘어놓는 컨트롤이라, 실패 안내 옆에 홀로 남으면 눌러도 바뀔 것이 없다.
// 화면 길인 "전체 보기" 는 남는다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Asset } from "@/entities/asset";
import type { CardDetail } from "./use-card-detail";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("./use-asset-detail", () => ({ useViewAll: () => () => {} }));
vi.mock("./LedgerGroups", () => ({
  LedgerGroups: () => <div data-stub="ledger-groups" />,
  PlainExpenseRows: () => <div data-stub="plain-rows" />,
}));

const { CardUsage } = await import("./CardUsage");

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const detail = (o: Partial<CardDetail>) =>
  ({
    usageGroups: [],
    sorted: [],
    sort: "recent",
    setSort: () => {},
    usageFailed: false,
    usageQ: {
      data: undefined,
      isError: true,
      isFetching: false,
      isFetchedAfterMount: true,
      refetch: async () => {},
    },
    ...o,
  }) as unknown as CardDetail;

const render = (c: CardDetail) =>
  act(() =>
    root.render(
      <CardUsage
        asset={{ rowId: 7 } as Asset}
        c={c}
        onExpense={() => {}}
        first
      />,
    ),
  );

const sortControl = () =>
  container.querySelector('[aria-label="assetDetail.sortAria"]');

describe("카드 이용 내역 — 실패면 정렬이 없다", () => {
  it("이용 내역을 받지 못하면 실패 안내만 있고 정렬은 없다 — 전체 보기는 남는다", () => {
    render(detail({ usageFailed: true }));
    expect(container.textContent).toContain("assetDetail.txLoadFailed");
    expect(sortControl()).toBeNull();
    expect(container.querySelector("[role=radiogroup]")).toBeNull();
    expect(container.textContent).toContain("assetDetail.viewAll");
  });

  it("받았으면(0건이어도) 정렬이 그대로 있다", () => {
    render(detail({}));
    expect(sortControl()).not.toBeNull();
  });
});
