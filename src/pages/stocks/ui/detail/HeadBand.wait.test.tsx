// 종목 상세 머리 — 이름 · 설명은 이미 와 있고 가격 한 자리만 기다린다. skeleton.md "무엇으로 기다리나" 의 값 조각이다(디자인시스템
// 판정). 0 ~ 1초 투명 · 1초 스켈레톤, 5초 보이는 글 없음, 알림은 앱 맨 위 상태 글 한 곳이 1초 "불러오는 중…" 을 한 번.
// 10초(요청 제한)에 못 받으면 가격 자리를 "—" 로 채우지 않고 비운 채 실패 띠 + [다시 시도](content-placeholder.md).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LoadingAnnouncer } from "@/shared/ds/skeleton";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
// 차트는 따로 기다리는 영역이다 — 이 시험은 머리 가격 조각만 본다
vi.mock("@/features/stock/model/chart-range", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/features/stock/model/chart-range")
  >()),
  useCandleAvailability: () => "no",
}));

const { HeadBand } = await import("./detail-parts");

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const WAITING_TEXT = "불러오는 중…";
const SLOW_TEXT = "평소보다 오래 걸리고 있어요.";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  vi.spyOn(Element.prototype, "getClientRects").mockImplementation(
    () => [{}] as unknown as DOMRectList,
  );
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });
/** 앱 맨 위 상태 글(role=status — body 끝 하나) */
const status = () =>
  document.querySelector<HTMLElement>("[role=status][aria-live=polite]");
/** 상태 글이 바뀐 차례 — ms 동안 100ms 마다 본다 */
const watchStatus = (ms: number, seen: string[]) => {
  for (let t = 0; t < ms; t += 100) {
    advance(100);
    const text = status()?.textContent ?? "";
    if (text && text !== seen[seen.length - 1]) seen.push(text);
  }
};
/** 화면에 보이는 오래 걸림 글(상태 글 밖) */
const visibleSlow = () =>
  [...container.querySelectorAll("p, span, div")].filter(
    (el) => el.childElementCount === 0 && el.textContent === SLOW_TEXT,
  );
const fragments = () => [
  ...container.querySelectorAll<HTMLElement>("[data-slot=skeleton]"),
];

/** 값 조각 시간표 — 0 ~ 1초 투명(자리만) · 1초 스켈레톤 + "불러오는 중…" 한 번 · 5초 보이는 글 없음 */
const expectFragmentTimeline = () => {
  expect(fragments().length).toBeGreaterThan(0);
  expect(container.querySelector("[data-slot=loading-region]")).toBeNull();
  advance(500);
  expect(fragments().every((s) => s.dataset.wait === "quiet")).toBe(true);
  expect(status()?.textContent ?? "").toBe("");
  const seen: string[] = [];
  watchStatus(700, seen);
  expect(fragments().every((s) => s.dataset.wait === "waiting")).toBe(true);
  expect(seen).toEqual([WAITING_TEXT]);
  watchStatus(4500, seen);
  // 상태 글은 한 곳 — 조각이 여럿이어도 "불러오는 중…" 은 한 번, 5초 글도 상태 글로 한 번(보이는 글은 없다)
  expect(seen).toEqual([WAITING_TEXT, SLOW_TEXT]);
  expect(visibleSlow()).toHaveLength(0);
};

/** 시세 질의 — 실패면 값 없이 실패한 질의 */
const quoteQuery = (failed: boolean) => ({
  data: undefined,
  isError: failed,
  isFetching: false,
  isFetchedAfterMount: failed,
  refetch: async () => {},
});

const render = (props: { loading: boolean; failed: boolean }) =>
  act(() =>
    root.render(
      <LoadingAnnouncer>
        <HeadBand
          name="가나전자"
          detail="005930 · 코스피"
          priceText={null}
          pct={null}
          symbol="005930"
          isUs={false}
          broker="NAMU"
          query={quoteQuery(props.failed)}
          {...props}
        />
      </LoadingAnnouncer>,
    ),
  );

describe("종목 상세 머리 가격 — 값 조각으로 기다린다", () => {
  it('0 ~ 1초 투명 · 1초 "불러오는 중…" 한 번 · 5초 보이는 글 없음', () => {
    render({ loading: true, failed: false });
    expect(container.textContent).toContain("가나전자");
    expectFragmentTimeline();
  });

  it('못 받음(10초 요청 제한도) — 가격 자리를 "—" 로 채우지 않고 실패 띠 + [다시 시도]', () => {
    render({ loading: false, failed: true });
    expect(fragments()).toHaveLength(0);
    expect(container.textContent).toContain("detail.priceFail");
    expect(container.textContent).not.toContain("—");
    expect(container.querySelectorAll("button").length).toBeGreaterThan(0);
  });
});
