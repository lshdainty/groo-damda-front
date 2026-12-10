// 고정 · 변동 월별 추이 — 받지 못했으면(실패) 지출 · 수입 고르기도 함께 숨긴다.
// 고르기는 받아 둔 이 추이만 바꾸는 컨트롤이라, 실패 안내 옆에 홀로 남으면 눌러도 바뀔 것이 없다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StatsModel } from "./stats-model";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const st = vi.hoisted(() => ({
  trend: {
    isError: false,
    isLoading: false,
    data: undefined as unknown,
    refetch: () => {},
  },
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@/features/expense", () => ({
  useMonthlyTrend: () => st.trend,
}));

const { FixedTrendSection } = await import("./fixed-parts");

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
  st.trend = {
    isError: false,
    isLoading: false,
    data: undefined,
    refetch: () => {},
  };
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const model = (rangeQ: Record<string, unknown>) =>
  ({
    rangeQ: { isError: false, isLoading: false, refetch: () => {}, ...rangeQ },
  }) as unknown as StatsModel;

const render = (m: StatsModel) =>
  act(() => root.render(<FixedTrendSection m={m} place="card" />));

const kindSwitch = () =>
  container.querySelector('[aria-label="fixed.trend.kindAria"]');

describe("고정 · 변동 월별 추이 — 실패면 지출 · 수입 고르기가 없다", () => {
  it("기간 조회(rangeQ)를 받지 못하면 실패 안내만 있고 고르기는 없다", () => {
    render(model({ isError: true, data: undefined }));
    expect(container.textContent).toContain("loadFailed.fixed");
    expect(kindSwitch()).toBeNull();
    expect(container.querySelector("[role=radiogroup]")).toBeNull();
  });

  it("한 달 기간이라 최근 6개월(trendQ)을 부르는데 그것을 받지 못해도 고르기는 없다", () => {
    st.trend = {
      isError: true,
      isLoading: false,
      data: undefined,
      refetch: () => {},
    };
    render(model({ data: { monthlyBuckets: [] } }));
    expect(container.textContent).toContain("loadFailed.fixed");
    expect(kindSwitch()).toBeNull();
  });

  it("받는 중에는 고르기가 그대로 있다(실패일 때만 숨긴다)", () => {
    render(model({ isLoading: true, data: undefined }));
    expect(kindSwitch()).not.toBeNull();
  });
});
