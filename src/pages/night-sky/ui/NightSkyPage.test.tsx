// 밤하늘 — 화면 전체 실패의 자리(result-section.md "결과만 남은 화면 — 흰 면 위에", 디자인시스템 판정 4).
// 폰: 띠 하나 + 그 아래 회색 바닥이 아니라 흰 면 하나가 남은 높이를 채우고 결과(large)는 그 세로 가운데 — 앱과 같다.
// 데스크톱(768 이상): 머리 없는 카드 한 장 안에 medium.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
const outlet = { mobile: true };
vi.mock("react-router-dom", () => ({
  useNavigate: () => () => {},
  useOutletContext: () => outlet,
  Link: ({ children }: { children: unknown }) => <a>{children as never}</a>,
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
vi.mock("./DesktopFrame", () => ({
  DesktopFrame: ({ children }: { children: unknown }) => (
    <div data-slot="desktop-frame">{children as never}</div>
  ),
}));
const failedQ = {
  data: undefined,
  isError: true,
  isLoading: false,
  isFetching: false,
  isFetchedAfterMount: true,
  refetch: vi.fn(),
};
const pendingQ = { ...failedQ, isError: false, isLoading: true };
const st = { failed: true };
vi.mock("@/widgets/constellation", async () => ({
  // 기다리는 하늘 카드는 진짜를 그린다
  NightSkyHeroSkeleton: (
    await vi.importActual<
      typeof import("@/widgets/constellation/ui/NightSkyHero")
    >("@/widgets/constellation/ui/NightSkyHero")
  ).NightSkyHeroSkeleton,
  useNightSkyModel: () => {
    const q = st.failed ? failedQ : pendingQ;
    return {
      failed: st.failed,
      allQs: [q, q, q],
      todayQ: q,
      skyQ: q,
      collectionQ: q,
      doneToday: 0,
    };
  },
  CollectionSection: () => null,
  ListRowSkeleton: () => null,
  MySkySection: () => null,
  NightSkyHero: () => null,
  ReportRow: () => null,
}));

const { NightSkyPage } = await import("./NightSkyPage");

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  st.failed = true;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
const cls = (el: Element | null | undefined) =>
  (el?.getAttribute("class") ?? "").split(/\s+/);

describe("밤하늘 전체 실패 — 결과만 남은 화면", () => {
  it("폰: 흰 띠가 남은 높이를 채우고 결과는 large 로 그 세로 가운데", () => {
    outlet.mobile = true;
    act(() => root.render(<NightSkyPage />));
    const bands = container.querySelector(".screen-bands")!;
    expect(cls(bands)).toContain("flex-1");
    expect(bands.children).toHaveLength(1);
    const band = bands.firstElementChild!;
    expect(cls(band)).toEqual(
      expect.arrayContaining(["flex", "flex-1", "flex-col"]),
    );
    const rs = container.querySelector("[data-slot=result-section]")!;
    expect(rs.getAttribute("data-kind")).toBe("failure");
    expect(rs.getAttribute("data-size")).toBe("large");
    expect(cls(rs.parentElement)).toEqual(
      expect.arrayContaining(["flex", "flex-1", "flex-col"]),
    );
    expect(rs.closest("[data-slot=card]")).toBeNull();
  });

  it("데스크톱: 머리 없는 카드 한 장 안에 medium(지금 그대로)", () => {
    outlet.mobile = false;
    act(() => root.render(<NightSkyPage />));
    const rs = container.querySelector("[data-slot=result-section]")!;
    expect(rs.getAttribute("data-size")).toBe("medium");
    const card = rs.closest("[data-slot=card]");
    expect(card).not.toBeNull();
    expect(card!.querySelector("[data-slot=card-header]")).toBeNull();
  });
});

// 회색 바닥과 스켈레톤 면은 밝은 화면에서 같은 색이다 — 하늘 면을 먼저 그리지 않으면 하늘 카드 자리가 비어 보인다
describe("밤하늘을 기다리는 동안", () => {
  it("데스크톱: 스켈레톤은 모두 하늘 면이나 카드 안에 있다", () => {
    outlet.mobile = false;
    st.failed = false;
    act(() => root.render(<NightSkyPage />));
    const hero = container.querySelector(
      "[data-slot=night-sky-hero-skeleton]",
    )!;
    expect(hero).not.toBeNull();
    // 0 ~ 1초에 영역이 제 내용을 감춘다 — 하늘 면은 영역 밖이라야 처음부터 보인다
    expect(hero.closest("[data-slot=loading-region]")).toBeNull();
    const sk = [...container.querySelectorAll("[data-slot=skeleton]")];
    expect(sk.length).toBeGreaterThan(0);
    for (const el of sk)
      expect(
        el.closest("[data-slot=night-sky-hero-skeleton], [data-slot=card]"),
      ).not.toBeNull();
  });
});
