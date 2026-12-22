// 고르기 시트 · 팝오버의 받는 중은 시트 몸 전체가 기다리는 첫 영역이다 — 맨 Skeleton 이 아니라 영역이라 5초 오래 걸림 글을
// 화면에 한 번 보인다(skeleton.md 시간표 1 · 5 · 10초, 앱 category_pick · asset_pick_gate 와 같다). 실패는 PickFailure + [다시 시도].
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LoadingAnnouncer } from "@/shared/ds/skeleton";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const SLOW_TEXT = "평소보다 오래 걸리고 있어요.";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

const { PickLoadGate } = await import("./pick-load");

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
const visibleNotes = () =>
  [...container.querySelectorAll("[data-slot=loading-region] p")].filter(
    (p) => p.textContent === SLOW_TEXT,
  );
const regions = () =>
  container.querySelectorAll("[data-slot=loading-region][aria-busy=true]");

describe("고르기 받는 중 — 첫 영역(5초 글)", () => {
  it("고르기 받는 중(PickLoadGate) — 영역이고 5초에 글 하나", () => {
    render(
      <PickLoadGate
        query={{
          data: undefined,
          isError: false,
          isFetching: true,
          isFetchedAfterMount: false,
          refetch: async () => {},
        }}
        failedTitle="못 받음"
      >
        {() => null}
      </PickLoadGate>,
    );
    expect(regions()).toHaveLength(1);
    advance(5100);
    expect(visibleNotes()).toHaveLength(1);
  });
});
