// 설정 · 알림은 틀(줄 이름 · 설명 · 묶음 제목)을 다 그리고 값 자리(켜짐 · 꺼짐 스위치 · 설명이 값에 따라 바뀌는 글 · 기준 % · 시각 ·
// 소리 · 받기 주기)만 기다린다 — skeleton.md "무엇으로 기다리나" 의 값 조각이다(디자인시스템 판정). 0 ~ 1초 투명 · 1초 스켈레톤, 5초 보이는 글 없음,
// 알림은 앱 맨 위 상태 글 한 곳이 1초 "불러오는 중…" 을 한 번. 10초(요청 제한)에 못 받으면 값 자리를 "—" 로 채우지 않고
// 화면 실패 + [다시 시도](content-placeholder.md "숫자 자리를 '—' · '0원' 으로 채우지 않습니다 … 못 받았으면 실패").
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LoadingAnnouncer } from "@/shared/ds/skeleton";

const st = vi.hoisted(() => ({ loading: true, error: false }));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
  Trans: ({ i18nKey }: { i18nKey?: string }) => i18nKey ?? null,
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@/shared/ds/snackbar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/ds/snackbar")>()),
  useSnackbar: () => ({ show: () => {}, dismiss: () => {} }),
}));
vi.mock("@/features/user", () => ({
  usePreferenceEditor: () => ({
    pref: undefined,
    query: {
      isLoading: st.loading,
      isError: st.error,
      isRefetching: false,
      refetch: async () => {},
    },
    save: () => {},
  }),
  useCurrentUser: () => ({
    data: { userEmail: "a@example.com" },
    isLoading: false,
  }),
}));

const { NotificationsManager } = await import("./NotificationsManager");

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

/**
 * 받는 동안의 스위치 자리 — 켜짐 · 꺼짐은 서버 값이라 막힌 꺼짐 스위치(대체값)로 그리지 않는다(디자인시스템 판정).
 * 스위치 0 · 스위치 크기(52 × 32 알약) 값 조각 n 개 · 늘 aria-hidden · 그 줄은 누를 수 없고 초점이 없다
 */
const expectSwitchFragments = (n: number) => {
  expect(container.querySelectorAll("[role=switch]")).toHaveLength(0);
  const marks = [
    ...container.querySelectorAll<HTMLElement>("[data-value-skeleton=switch]"),
  ];
  expect(marks).toHaveLength(n);
  for (const m of marks) {
    expect(m.dataset.slot).toBe("skeleton");
    expect(m.getAttribute("aria-hidden")).toBe("true");
    expect(m.className).toContain("h-[32px]");
    expect(m.className).toContain("w-[52px]");
    expect(m.className).toContain("rounded-full");
    const row = m.closest("li") ?? m.parentElement!;
    expect(row.matches("button, a, label, [tabindex]")).toBe(false);
    expect(
      row.querySelectorAll(
        "button, a[href], input, select, textarea, label, [tabindex]:not([tabindex='-1'])",
      ),
    ).toHaveLength(0);
  }
};

/**
 * 받는 동안의 예산 알림 기준 슬라이더 — 기본 자리(85%)의 막힌 슬라이더는 대체값이라 그리지 않는다(slider.md "값을 받는 동안").
 * 슬라이더 0 · 트랙 + 손잡이 전체가 값 조각 하나(손잡이 높이 20 × 트랙 폭, 알약) · aria-hidden · 그 줄에 초점이 없다 ·
 * 양 끝 표식은 글 그대로
 */
const expectSliderFragment = () => {
  expect(container.querySelectorAll("[role=slider]")).toHaveLength(0);
  const marks = [
    ...container.querySelectorAll<HTMLElement>("[data-value-skeleton=slider]"),
  ];
  expect(marks).toHaveLength(1);
  const m = marks[0]!;
  expect(m.dataset.slot).toBe("skeleton");
  expect(m.getAttribute("aria-hidden")).toBe("true");
  expect(m.className).toContain("h-[20px]");
  expect(m.className).toContain("w-full");
  expect(m.className).toContain("rounded-full");
  const row = m.closest("li")!;
  expect(row.textContent).toContain("50%");
  expect(row.textContent).toContain("100%");
  expect(
    row.querySelectorAll(
      "button, a[href], input, select, textarea, label, [tabindex]:not([tabindex='-1'])",
    ),
  ).toHaveLength(0);
};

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

const render = (mobile: boolean) =>
  act(() =>
    root.render(
      <LoadingAnnouncer>
        <NotificationsManager mobile={mobile} />
      </LoadingAnnouncer>,
    ),
  );

describe("설정 · 알림 — 값 조각으로 기다린다", () => {
  beforeEach(() => {
    st.loading = true;
    st.error = false;
  });

  it.each([
    ["폰", true],
    ["768 이상", false],
  ])(
    '%s — 0 ~ 1초 투명 · 1초 "불러오는 중…" 한 번 · 5초 보이는 글 없음',
    (_, mobile) => {
      render(mobile);
      // 줄 이름은 처음부터 진짜 글
      expect(container.textContent).toContain("push.title");
      expectSwitchFragments(11);
      expectSliderFragment();
      expectFragmentTimeline();
    },
  );

  it('못 받음(10초 요청 제한도) — 값 자리를 "—" 로 채우지 않고 화면 실패 + [다시 시도]', () => {
    st.loading = false;
    st.error = true;
    render(true);
    expect(fragments()).toHaveLength(0);
    expect(container.textContent).toContain("prefsLoadFailed.title");
    expect(container.textContent).not.toContain("—");
    expect(
      [...container.querySelectorAll("button")].some(
        (b) => b.textContent === "retry",
      ),
    ).toBe(true);
  });
});
