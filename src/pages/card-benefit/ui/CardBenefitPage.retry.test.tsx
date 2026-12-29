// 1280 이상 카드 혜택 — 첫 목록 실패를 다시 받는 동안(누름 · 망 복귀)도 실패 그대로 + 버튼 로딩. 값 없는 질의는 다시 받는 동안 isLoading 이
// 다시 켜져, 받는 중으로 읽으면 오른쪽에 상세 스켈레톤 패널이 서고 실패 카드가 두 칸 격자로 좁아졌다(QA 12-25 W2 F2, #822 · #823)
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const st = vi.hoisted(() => ({
  loading: false,
  error: true,
  fetching: false,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("react-router-dom", () => ({
  useOutletContext: () => ({ mobile: false, onAddTx: () => {} }),
  useSearchParams: () => [new URLSearchParams(), () => {}],
}));
vi.mock("@/shared/ds/overlay", () => ({ useWideSurface: () => true }));
vi.mock("@/features/card-catalog", () => ({
  useCardCatalogs: () => ({
    data: undefined,
    isLoading: st.loading,
    isError: st.error,
    isPlaceholderData: false,
    isFetching: st.fetching,
    isFetchedAfterMount: true,
    refetch: async () => {},
  }),
  useInfiniteCardCatalogs: () => ({
    data: undefined,
    isLoading: false,
    isError: false,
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
  DetailSkeleton: () => <div data-testid="detail-skeleton" />,
}));
vi.mock("./CardBenefitDetailDialog", () => ({
  CardBenefitDetailDialog: () => null,
}));

const { CardBenefitPage } = await import("./CardBenefitPage");

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.spyOn(console, "warn").mockImplementation(() => {});
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

const render = () => act(() => root.render(<CardBenefitPage />));
const failure = () =>
  container.querySelector(
    "[data-slot=card-benefit-list] [data-slot=result-section]",
  );
// 목록 카드(div > Card)를 품은 자리 — 패널이 서면 두 칸 격자(grid)
const grid = () =>
  container
    .querySelector("[data-slot=card-benefit-list]")!
    .parentElement!.parentElement!.className.includes("grid")
    ? "grid"
    : null;

describe("카드 혜택 1280 이상 — 첫 목록 실패 뒤 다시 받기", () => {
  it("실패 — 실패 카드 하나, 패널 없음", () => {
    st.loading = false;
    st.error = true;
    st.fetching = false;
    render();
    expect(failure()).not.toBeNull();
    expect(grid()).toBeNull();
    expect(container.querySelector("aside")).toBeNull();
  });

  it("다시 받는 중(값 없는 질의라 isLoading 이 다시 켜진다) — 실패 그대로 + 버튼 로딩, 패널 스켈레톤 · 두 칸 격자 없음", () => {
    st.loading = true;
    st.error = false;
    st.fetching = true;
    render();
    expect(failure()).not.toBeNull();
    expect(failure()!.querySelector("button[aria-busy=true]")).not.toBeNull();
    expect(grid()).toBeNull();
    expect(container.querySelector("aside")).toBeNull();
    expect(container.querySelector("[data-testid=detail-skeleton]")).toBeNull();
  });
});
