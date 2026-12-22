// 포트폴리오 구성 — 폰 페이지(page)는 화면 전체를 대신해 기다리는 첫 영역이라 5초 오래 걸림 글을 화면에 보이고(앱 toss · namu
// 구성 페이지와 같다), 데스크톱 카드 안은 부속 영역이라 보이는 글 없이 알림만 한다(skeleton.md "오래 걸림 글").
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

const { CompositionBody } = await import("./composition");

/** 받기가 끝난 질의 — 실패 자리가 아닐 때 넘기는 질의 */
const idleQuery = {
  data: [],
  isError: false,
  isFetching: false,
  isFetchedAfterMount: true,
  refetch: async () => {},
};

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

describe("포트폴리오 구성 — 폰 페이지는 첫 영역, 카드는 부속", () => {
  it("포트폴리오 구성 폰 페이지 — 영역이고 5초에 글 하나", () => {
    render(
      <CompositionBody query={idleQuery} data={{ items: [] }} loading page />,
    );
    expect(regions()).toHaveLength(1);
    advance(5100);
    expect(visibleNotes()).toHaveLength(1);
  });

  it("포트폴리오 구성 데스크톱 카드(부속) — 5초가 지나도 보이는 글 0", () => {
    render(<CompositionBody query={idleQuery} data={{ items: [] }} loading />);
    advance(5100);
    expect(visibleNotes()).toHaveLength(0);
  });
});
