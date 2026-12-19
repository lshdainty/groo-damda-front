// 오래 걸림 글은 한 화면에 한 번 — 화면의 첫 영역이 화면 전체를 대신해 기다릴 때만 보인다(skeleton.md "오래 걸림 글").
// 함께 기다리는 부속 영역(카드 하나 · 섹션 하나)은 보이는 글 없이 보조 기술 알림(상태 글)만 한다.
//
// 결함(QA 5차 · 앱 #729 · 웹 #761) — 통계 열지도만 5초 넘게 기다리면 열지도가 "문서 순서로 맨 위의 기다리는 영역" 이 되어
// "평소보다 오래 걸리고 있어요." 를 보이는 글로 그렸고, 이미 떠 있는 아래 내용을 글 한 줄만큼 밀었다가 되돌렸다.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LoadingAnnouncer, LoadingRegion, Skeleton } from "./skeleton";
import { LOADING_TIMING } from "./skeleton-variants";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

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

const render = (node: ReactNode) =>
  act(() => root.render(<LoadingAnnouncer>{node}</LoadingAnnouncer>));
const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

/** 보이는 오래 걸림 글(영역 안의 p) */
const visibleNotes = () =>
  [...container.querySelectorAll("[data-slot=loading-region] p")].filter(
    (p) => p.textContent === SLOW_TEXT,
  );
/** 상태 글(role=status — body 끝) */
const status = () =>
  document.querySelector<HTMLElement>("[role=status][aria-live=polite]");

describe("오래 걸림 글의 범위 — 첫 영역만 보이는 글, 부속 영역은 알림만", () => {
  it("부속 영역(기본값)만 기다리면 5초가 지나도 보이는 글 0 · 아래 내용 앞 형제 0 · 상태 글은 한 번", () => {
    render(
      <>
        <section data-testid="heatmap">
          <LoadingRegion pending fallback={<Skeleton className="h-x10" />} />
        </section>
        <p data-testid="below">Top spending category</p>
      </>,
    );
    const below = container.querySelector("[data-testid=below]")!;
    // 상태 글이 바뀐 차례 — 1초 · 5초 · 다음 1초 동안 100ms 마다 본다
    const announced: string[] = [];
    const watch = (ms: number) => {
      for (let t = 0; t < ms; t += 100) {
        advance(100);
        const text = status()?.textContent ?? "";
        if (text && text !== announced[announced.length - 1])
          announced.push(text);
      }
    };
    const region = () =>
      container.querySelector<HTMLElement>("[data-slot=loading-region]")!;
    const kids = () => [...region().children].map((c) => c.tagName);
    watch(LOADING_TIMING.showAfter);
    const before = kids();
    watch(LOADING_TIMING.slowAfter - LOADING_TIMING.showAfter + 1000);
    expect(region().dataset.state).toBe("slow");
    expect(visibleNotes()).toHaveLength(0);
    // 영역 안에 글 한 줄이 끼지 않는다 — 아래 내용을 밀 것이 없다(자식은 스켈레톤 하나 그대로)
    expect(kids()).toEqual(before);
    expect(kids()).toEqual(["SPAN"]);
    expect(below.previousElementSibling?.tagName).toBe("SECTION");
    // 보조 기술에는 그대로 — 5초 글이 한 번
    expect(status()?.textContent).toBe(SLOW_TEXT);
    expect(announced).toEqual(["불러오는 중…", SLOW_TEXT]);
  });

  it("첫 영역(showSlowText) — 5초에 글이 나오고, 다 오면 사라진다", () => {
    const tree = (pending: boolean) => (
      <LoadingRegion
        pending={pending}
        showSlowText
        fallback={<Skeleton className="h-x10" />}
      >
        <p>내용</p>
      </LoadingRegion>
    );
    render(tree(true));
    advance(LOADING_TIMING.slowAfter - 1);
    expect(visibleNotes()).toHaveLength(0);
    advance(1);
    expect(visibleNotes()).toHaveLength(1);
    render(tree(false));
    expect(visibleNotes()).toHaveLength(0);
  });

  it("부속 영역이 문서 순서로 먼저여도 첫 영역이 글의 주인 — 한 화면에 한 번", () => {
    render(
      <>
        <LoadingRegion pending fallback={<Skeleton data-testid="sub" />} />
        <LoadingRegion
          pending
          showSlowText
          fallback={<Skeleton data-testid="first" />}
        />
        <LoadingRegion
          pending
          showSlowText
          fallback={<Skeleton data-testid="second" />}
        />
      </>,
    );
    advance(LOADING_TIMING.slowAfter);
    const notes = visibleNotes();
    expect(notes).toHaveLength(1);
    expect(notes[0]!.nextElementSibling?.getAttribute("data-testid")).toBe(
      "first",
    );
  });
});
