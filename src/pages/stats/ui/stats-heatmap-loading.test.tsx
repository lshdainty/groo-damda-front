// 통계 열지도의 기다리는 모습 — 시간대 라벨(이름 · 시간) · 요일 머리는 서버 값이 아닌 고정 글이라 기다리는 동안에도 그대로 그리고,
// 7 × 6 칸만 스켈레톤으로 둔다("스켈레톤은 서버 데이터 자리에만"). 결함 — 라벨 없는 56 고정 열 + 라벨 · 요일 자리까지 스켈레톤이라,
// 영어에서 값이 오면 라벨 열이 56 → 62 로 밀렸다. 열 틀 · 라벨 글이 값이 온 뒤와 같은지 본다(실제 폭은 브라우저 캡처로 잰다).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { StatsModel } from "./stats-model";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      o ? `${k}${JSON.stringify(o)}` : k,
    i18n: { language: "en", resolvedLanguage: "en" },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("react-router-dom", () => ({
  useNavigate: () => () => {},
  useLocation: () => ({ pathname: "/desk/stats", state: null }),
}));

const { HeatmapSection } = await import("./stats-parts");

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const matrix = Array.from({ length: 6 }, (_, r) =>
  Array.from({ length: 7 }, (_, c) => (r + c) * 1000),
);
const model = (loading: boolean) =>
  ({
    heatmapQ: {
      data: loading ? undefined : [],
      isLoading: loading,
      isError: false,
      refetch: vi.fn(),
    },
    heatmapMatrix: loading ? [] : matrix,
    heatmapTotal: loading ? 0 : 1_000_000,
    periodLbl: "December 2026",
    periodNowInline: "this month",
  }) as unknown as StatsModel;

const show = (loading: boolean) =>
  act(() => root.render(<HeatmapSection m={model(loading)} place="band" />));

const heat = () =>
  container.querySelector<HTMLElement>("[data-slot=chart-heatmap]");
/** 라벨 열 · 요일 머리의 글과 꼴 — 값이 온 뒤와 같아야 열 폭이 같다 */
const frame = () => {
  const box = heat()!;
  return {
    grid: box.style.gridTemplateColumns,
    rows: [...box.querySelectorAll("[data-slot=chart-heatmap-row]")].map(
      (r) => ({ html: r.outerHTML }),
    ),
    heads: [...box.querySelectorAll("[data-slot=chart-heatmap-column]")].map(
      (h) => h.textContent,
    ),
  };
};

describe("통계 열지도 — 기다리는 동안 라벨 · 요일은 실제 글, 칸만 스켈레톤", () => {
  it("라벨 · 요일 글이 보이고 열 틀이 값이 온 뒤와 같다", () => {
    show(true);
    expect(heat()).not.toBeNull();
    const loading = frame();
    // 라벨 여섯 줄(이름 + 시간) · 요일 일곱
    expect(loading.rows).toHaveLength(6);
    for (const row of heat()!.querySelectorAll(
      "[data-slot=chart-heatmap-row]",
    )) {
      expect(row.querySelector("[data-slot=skeleton]")).toBeNull();
      expect(row.textContent).toMatch(/^heatRow\.\w+heatRow\.\w+Sub$/);
    }
    expect(loading.heads).toHaveLength(7);
    expect(loading.heads.every((h) => h)).toBe(true);
    // 칸 마흔둘만 스켈레톤(모서리 4) — 값 칸 · 툴팁은 없다
    const skels = heat()!.querySelectorAll("[data-slot=skeleton]");
    expect(skels).toHaveLength(42);
    for (const s of skels) expect(s.getAttribute("data-radius")).toBe("4");
    expect(
      heat()!.querySelectorAll("[data-slot=chart-heatmap-cell]"),
    ).toHaveLength(0);
    expect(heat()!.getAttribute("aria-hidden")).toBe("true");
    expect(heat()!.hasAttribute("role")).toBe(false);
    expect(heat()!.hasAttribute("aria-label")).toBe(false);
    expect(heat()!.hasAttribute("tabindex")).toBe(false);
    // 범례 Less · More · 합계 이름은 실제 글, 금액만 스켈레톤(groo-design #306) — 아래 it 에서 자세히 본다
    expect(container.textContent).toContain("heatmap.less");
    expect(container.textContent).toContain("heatmap.total");
    // 기다리는 영역 — aria-busy(skeleton.md "알리기"), 다 오면 푼다
    const region = heat()!.closest("[data-slot=loading-region]");
    expect(region?.getAttribute("aria-busy")).toBe("true");

    show(false);
    const loaded = frame();
    expect(loaded.grid).toContain("max-content");
    expect(loading).toEqual(loaded);
    expect(
      heat()!.querySelectorAll("[data-slot=chart-heatmap-cell]"),
    ).toHaveLength(42);
    expect(heat()!.getAttribute("role")).toBe("img");
    expect(heat()!.tabIndex).toBe(0);
    expect(container.textContent).toContain("heatmap.total");
    expect(container.querySelector("[aria-busy]")).toBeNull();
  });

  it("범례 Less · 단계 색 · More · 합계 이름은 기다리는 동안에도 그리고 금액만 t2(16) 글 높이 스켈레톤 — 줄 틀이 값이 온 뒤와 같다", () => {
    const legend = () =>
      container.querySelector<HTMLElement>("[data-slot=stats-heat-legend]");
    show(true);
    const l = legend();
    expect(l).not.toBeNull();
    // 고정 글 · 고정 색 — 실제로 그린다(합계 이름 "Total" 도 실제 글)
    expect(l!.textContent).toBe("heatmap.lessheatmap.moreheatmap.total");
    const swatches = l!.querySelectorAll("span[style]");
    expect(swatches).toHaveLength(5);
    // 금액 자리만 스켈레톤 — 합계 줄 안, 범례 글(t2) 줄 높이
    const total = l!.querySelector(
      "[data-slot=stats-heat-total] [data-slot=skeleton]",
    );
    expect(total).not.toBeNull();
    expect(total!.getAttribute("data-text")).toBe("t2");
    expect(l!.querySelectorAll("[data-slot=skeleton]")).toHaveLength(1);
    // 열지도처럼 보조 기술에 숨기고, 기다리는 영역 안에 있다
    expect(l!.getAttribute("aria-hidden")).toBe("true");
    expect(l!.closest("[data-slot=loading-region]")).not.toBeNull();
    const loadingClass = l!.className;
    const loadingSwatches = [...swatches].map((s) => s.outerHTML);

    show(false);
    const r = legend()!;
    // 같은 줄 틀(여백 · 글자 · 줄 높이)과 같은 단계 색 — 금액 글만 들어온다
    expect(r.className).toBe(loadingClass);
    expect(
      [...r.querySelectorAll("span[style]")].map((s) => s.outerHTML),
    ).toEqual(loadingSwatches);
    expect(r.querySelector("[data-slot=skeleton]")).toBeNull();
    expect(
      r.querySelector("[data-slot=stats-heat-total]")!.textContent,
    ).toMatch(/^heatmap\.total .*1,000,000/);
    expect(r.hasAttribute("aria-hidden")).toBe(false);
  });
});
