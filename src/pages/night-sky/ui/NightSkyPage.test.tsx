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
vi.mock("@/widgets/constellation", () => ({
  useNightSkyModel: () => ({
    failed: true,
    allQs: [failedQ, failedQ, failedQ],
    todayQ: failedQ,
    skyQ: failedQ,
    collectionQ: failedQ,
    doneToday: 0,
  }),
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
