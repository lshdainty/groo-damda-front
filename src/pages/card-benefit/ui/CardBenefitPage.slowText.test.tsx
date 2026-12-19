// 카드 혜택 목록은 화면 전체를 대신해 기다리는 첫 영역이다 — 5초 오래 걸림 글을 화면에 보이고, 실패면 그 자리 실패 + [다시 시도].
// 앱 card_benefits_screen 의 목록 영역과 같다(skeleton.md 시간표 1 · 5 · 10초 — 맨 Skeleton 은 5초 글을 빠뜨린다).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LoadingAnnouncer } from "@/shared/ds/skeleton";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const SLOW_TEXT = "평소보다 오래 걸리고 있어요.";

const st = vi.hoisted(() => ({
  mobile: true,
  loading: true,
  error: false,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("react-router-dom", () => ({
  useOutletContext: () => ({ mobile: st.mobile, onAddTx: () => {} }),
  useSearchParams: () => [new URLSearchParams(), () => {}],
}));
vi.mock("@/shared/ds/overlay", () => ({ useWideSurface: () => false }));
vi.mock("@/features/card-catalog", () => ({
  useCardCatalogs: () => ({
    data: undefined,
    isLoading: st.loading,
    isError: st.error,
    isPlaceholderData: false,
    isFetching: st.loading,
    refetch: async () => {},
  }),
  useInfiniteCardCatalogs: () => ({
    data: undefined,
    isLoading: st.loading,
    isError: st.error,
    hasNextPage: false,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    fetchNextPage: async () => {},
    refetch: async () => {},
  }),
}));
vi.mock("./CardFilterBar", () => ({ CardFilterBar: () => null }));
vi.mock("./CardDetailContent", () => ({
  CardDetailContent: () => null,
  DetailSkeleton: () => null,
}));
vi.mock("./CardBenefitDetailDialog", () => ({
  CardBenefitDetailDialog: () => null,
}));

const { CardBenefitPage } = await import("./CardBenefitPage");

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  vi.spyOn(Element.prototype, "getClientRects").mockImplementation(
    () => [{}] as unknown as DOMRectList,
  );
  vi.spyOn(console, "warn").mockImplementation(() => {});
  st.loading = true;
  st.error = false;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const render = (mobile: boolean) => {
  st.mobile = mobile;
  act(() =>
    root.render(
      <LoadingAnnouncer>
        <CardBenefitPage />
      </LoadingAnnouncer>,
    ),
  );
};
const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });
const visibleNotes = () =>
  [...container.querySelectorAll("[data-slot=loading-region] p")].filter(
    (p) => p.textContent === SLOW_TEXT,
  );

describe("카드 혜택 목록 — 화면의 첫 영역(5초 글 · 실패 + 다시 시도)", () => {
  it.each([
    ["폰", true],
    ["768 이상", false],
  ])(
    "%s — 받는 동안 목록 자리는 영역이고, 5초에 오래 걸림 글이 한 번 보인다",
    (_, mobile) => {
      render(mobile);
      const region = container.querySelector<HTMLElement>(
        "[data-slot=loading-region]",
      );
      expect(region).not.toBeNull();
      expect(region!.getAttribute("aria-busy")).toBe("true");
      advance(4900);
      expect(visibleNotes()).toHaveLength(0);
      advance(200);
      expect(visibleNotes()).toHaveLength(1);
    },
  );

  it("받지 못하면(10초 요청 제한도 실패) 영역 대신 실패 + [다시 시도]", () => {
    st.loading = false;
    st.error = true;
    render(true);
    expect(container.querySelector("[data-slot=loading-region]")).toBeNull();
    expect(container.textContent).toContain("benefit.listFailTitle");
    expect(
      [...container.querySelectorAll("button")].some(
        (b) => b.textContent === "다시 시도",
      ),
    ).toBe(true);
  });
});
