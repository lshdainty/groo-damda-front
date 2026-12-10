// 폰 포트폴리오 구성 — 결과만 남은 화면(result-section.md "결과만 남은 화면 — 흰 면 위에", 디자인시스템 판정 4).
// 실패 · 환율 없음 · 보유 0 이면 띠 하나 + 회색 바닥이 아니라 띠가 남은 높이를 채우고 결과(large)는 그 세로 가운데.
// 도넛이 있으면 띠는 내용만큼(지금 그대로).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@/shared/ds/top-navigation", () => ({
  TopNavigation: ({ children }: { children: unknown }) => (
    <header>{children as never}</header>
  ),
  TopNavigationBackButton: () => <button type="button">back</button>,
  TopNavigationTitle: ({ children }: { children: unknown }) => (
    <h1>{children as never}</h1>
  ),
}));

const q = (data: unknown, extra: object = {}) => ({
  data,
  isLoading: false,
  isFetching: false,
  isError: false,
  refetch: vi.fn(),
  ...extra,
});
const state = {
  accounts: q([{ accountSeq: 1 }]) as ReturnType<typeof q>,
  holdings: q({ items: [] }) as ReturnType<typeof q>,
};
vi.mock("@/features/stock/model/useTossStocks", () => ({
  useTossAccounts: () => state.accounts,
  useTossHoldings: () => state.holdings,
  useTossExchangeRate: () => q({ rate: "1380" }),
}));
vi.mock("@/features/stock/model/useNamu", () => ({
  useNamuHoldings: () => q(undefined),
  useNamuExchangeRate: () => q(undefined),
}));
vi.mock("../../model/invest", () => ({
  composition: (lines: { key: string }[]) => ({
    items: lines.map((l) => ({ ...l, name: l.key, pct: 100, krwValue: 1 })),
    fxMissing: false,
  }),
  tossHoldingLines: (items: { key: string }[]) => items,
  namuHoldingLines: () => [],
}));
vi.mock("@/features/stock/ui/phone/price-fail-band", () => ({
  PriceStaleCallout: () => null,
}));

const { PortfolioMobile } = await import("./PortfolioMobile");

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
  state.accounts = q([{ accountSeq: 1 }]);
  state.holdings = q({ items: [] });
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
const cls = (el: Element | null | undefined) =>
  (el?.getAttribute("class") ?? "").split(/\s+/);
const render = () => act(() => root.render(<PortfolioMobile broker="TOSS" />));

const expectFilled = () => {
  const bands = container.querySelector(".screen-bands")!;
  expect(cls(bands)).toContain("flex-1");
  expect(bands.children).toHaveLength(1);
  expect(cls(bands.firstElementChild)).toEqual(
    expect.arrayContaining(["flex", "flex-1", "flex-col"]),
  );
  const rs = container.querySelector("[data-slot=result-section]")!;
  expect(rs.getAttribute("data-size")).toBe("large");
  expect(cls(rs.parentElement)).toEqual(
    expect.arrayContaining(["flex", "flex-1", "flex-col"]),
  );
  return rs;
};

describe("폰 포트폴리오 구성 — 결과만 남으면 흰 면이 남은 높이를 채운다", () => {
  it("실패: 띠가 남은 높이를 채우고 실패(large)가 그 세로 가운데", () => {
    state.holdings = q(undefined, { isError: true });
    render();
    const rs = expectFilled();
    expect(rs.getAttribute("data-kind")).toBe("failure");
    expect(rs.textContent).toContain("portfolio.failTitle");
  });

  it("보유 0: 같은 꼴(empty large)", () => {
    render();
    const rs = expectFilled();
    expect(rs.getAttribute("data-kind")).toBe("empty");
  });

  it("도넛이 있으면 띠는 내용만큼 — 남은 높이를 채우지 않는다", () => {
    state.holdings = q({ items: [{ key: "005930" }] });
    render();
    expect(container.querySelector("[data-slot=result-section]")).toBeNull();
    expect(cls(container.querySelector("[data-band=flush]"))).not.toContain(
      "flex-1",
    );
  });
});
