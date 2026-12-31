// 캘린더 소스 드롭다운 — **기본 캘린더 행엔 표시 스위치를 두지 않는다.**
//
// 기본 캘린더는 서버가 자동으로 대입하는 자리다. 그걸 숨길 수 있게 두면 "숨긴 캘린더는
// 일정 만들기 목록에서 뺀다" 와 맞물려, 전부 숨긴 사용자가 저장한 일정이 곧바로 사라진다.
// 서버도 이 캘린더의 표시 토글을 400 으로 막으므로 스위치를 남기면 누르는 순간 에러만 난다.
// 그래서 회색으로 잠그지 않고 **아예 렌더하지 않는다** — 누를 수 없는 컨트롤은 "왜 안 되지"
// 를 만든다.
//
// 실제 번역 번들을 태운다 — `기본` 표와 `{{count}}개` 보간이 여기서 보려는 것이라
// `t` 를 흉내 내면 정작 검사하려던 게 사라진다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18next from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import koCalendar from "@/locales/ko/calendar.json";
import koCommon from "@/locales/ko/common.json";
import { BUILTIN_SOURCES } from "@/widgets/calendar/model/types";
import {
  CalendarContext,
  type CalendarContextValue,
} from "@/widgets/calendar/model/calendar-context";
import type { UserCalendar } from "@/entities/user-calendar";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const mocks = vi.hoisted(() => ({
  toggle: vi.fn(),
  refetch: vi.fn(() => Promise.resolve()),
  mobile: false,
}));

vi.mock("react-router-dom", () => ({ useNavigate: () => () => {} }));
// 1280 이상이면 Popover, 미만이면 Bottom Sheet — 폭 판정만 갈음한다(폰 = 좁은 폭)
vi.mock("@/shared/ds/overlay", () => ({ useWideSurface: () => !mocks.mobile }));
// Popover · Bottom Sheet 는 열기 전엔 내용을 DOM 에 두지 않는다 — 여기서 볼 건 그 안의 행이라
// 통째로 편다. 껍데기(트리거 · 칩)는 그대로 지나가게 둬야 개수 표시도 같이 잡힌다.
const passthrough = ({ children }: { children?: React.ReactNode }) => (
  <>{children}</>
);
vi.mock("@/shared/ds/popover", () => ({
  Popover: passthrough,
  PopoverTrigger: passthrough,
  PopoverContent: passthrough,
}));
vi.mock("@/shared/ds/bottom-sheet", () => ({
  BottomSheet: passthrough,
  BottomSheetContent: passthrough,
  BottomSheetBody: passthrough,
}));

const { CalendarSourceToggle } = await import("./calendar-source-toggle");

const i18n = i18next.createInstance();
await i18n.use(initReactI18next).init({
  lng: "ko",
  fallbackLng: "ko",
  ns: ["calendar", "common"],
  defaultNS: "calendar",
  resources: { ko: { calendar: koCalendar, common: koCommon } },
  interpolation: { escapeValue: false },
});

const calendar = (
  rowId: number,
  calendarName: string,
  over: Partial<UserCalendar> = {},
): UserCalendar => ({
  rowId,
  ownerRowId: 1,
  ownerName: "나",
  calendarName,
  color: "#2c70bf",
  sortOrder: rowId,
  isDefault: false,
  isVisible: true,
  inviteCode: null,
  isShared: false,
  isOwner: true,
  myRole: "OWNER",
  memberCount: 1,
  ...over,
});

let container: HTMLDivElement;
let root: Root;

/** 캘린더 목록 질의 — 받음(기본) · 값 없이 실패 */
const listQuery = (
  calendars: UserCalendar[],
  failed: boolean,
  loading = false,
) => ({
  data: failed || loading ? undefined : calendars,
  isError: failed,
  isFetching: loading,
  isFetchedAfterMount: !loading,
  refetch: mocks.refetch,
});

const render = (
  calendars: UserCalendar[],
  {
    mobile = false,
    failed = false,
    loading = false,
    builtins = BUILTIN_SOURCES,
  } = {},
) => {
  mocks.mobile = mobile;
  const value = {
    selectedDate: new Date("2026-09-09T00:00:00"),
    setSelectedDate: () => {},
    view: "month",
    setView: () => {},
    badgeVariant: "dot",
    setBadgeVariant: () => {},
    workingHours: { start: 9, end: 18 },
    setWorkingHours: () => {},
    visibleHours: { start: 0, end: 24 },
    setVisibleHours: () => {},
    events: [],
    setLocalEvents: () => {},
    // 기본값 그대로 — 공휴일만 켜져 있다(가계부·할 일은 꺼져 있고 목록에도 안 나온다).
    builtinSources: builtins,
    toggleBuiltinSource: () => {},
    isBuiltinSourceEnabled: () => false,
    userCalendars: failed || loading ? [] : calendars,
    userCalendarsQuery: listQuery(calendars, failed, loading),
    isCalendarVisible: () => true,
    toggleCalendarVisibility: mocks.toggle,
    pendingCalendarIds: new Set<number>(),
  } as unknown as CalendarContextValue;

  return act(() =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <CalendarContext.Provider value={value}>
          <CalendarSourceToggle />
        </CalendarContext.Provider>
      </I18nextProvider>,
    ),
  );
};

/** 캘린더 행 — 누를 수 있는 행(체크 줄)이든 아니든 같은 자리(ds 목록 줄)에 있다. */
const rowOf = (name: string) =>
  Array.from(
    container.querySelectorAll<HTMLElement>("[data-slot=list-item]"),
  ).find((el) => (el.textContent ?? "").includes(name));

/** 그 캘린더를 누를 수 있는 자리(체크) — 없으면 undefined. */
const rowButton = (name: string) =>
  rowOf(name)?.querySelector<HTMLElement>("[role=checkbox]") ?? undefined;

const click = (el: Element) =>
  act(() => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });

const WORK = calendar(1, "업무", { isDefault: true });
const PRIVATE = calendar(3, "개인");

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  mocks.toggle.mockClear();
  mocks.mobile = false;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("기본 캘린더 행 — 끌 수 없는 켬(locked)", () => {
  it('칸만 막힌 켬이다 — 체크됨 + 막힘이라 포커스에서 빠지고, 낭독은 "업무, 기본, 체크됨, 사용할 수 없음"', () => {
    render([WORK, PRIVATE]);
    const row = rowOf("업무")!;
    const box = row.querySelector<HTMLButtonElement>("[role=checkbox]")!;
    expect(box.getAttribute("aria-checked")).toBe("true");
    expect(box.disabled).toBe(true);
    // 이름은 제목 · `기본` 배지(라벨)이고 상태는 체크됨 · 막힘
    const name = (box.labels?.[0]?.textContent ?? "").replace(/\s+/g, " ");
    expect(name).toContain("업무 기본");
  });

  it("상자 없는 파란 체크 표식을 걷었다 — 칸 하나뿐이다", () => {
    render([WORK, PRIVATE]);
    const row = rowOf("업무")!;
    expect(row.querySelectorAll("[role=checkbox]")).toHaveLength(1);
    // 체크 글리프는 칸 안에만 있다 — 칸 밖 자유 체크 표식(파란 체크)이 없다
    for (const g of row.querySelectorAll("svg.lucide-check"))
      expect(g.closest("[role=checkbox]")).not.toBeNull();
  });

  it("행을 눌러도 표시 토글이 나가지 않는다", () => {
    render([WORK, PRIVATE]);
    click(rowOf("업무")!);
    click(rowOf("업무")!.querySelector("[data-slot=list-content]")!);
    expect(mocks.toggle).not.toHaveBeenCalled();
  });

  it("제목 · 색 점 · `기본` 배지는 보통 색이다 — 줄 전체가 회색으로 막히지 않는다", () => {
    render([WORK, PRIVATE]);
    const row = rowOf("업무")!;
    expect(row.querySelector("[data-slot=list-title]")!.className).not.toMatch(
      /disabled/,
    );
    expect(row.querySelector("[data-slot=badge]")!.textContent).toBe("기본");
    expect(row.querySelector("[data-slot=list-prefix]")!.className).not.toMatch(
      /disabled/,
    );
  });
});

describe("일반 캘린더 행", () => {
  it("표시 스위치가 그대로 있다", () => {
    render([WORK, PRIVATE]);
    expect(rowButton("개인")).toBeTruthy();
  });

  it("누르면 그 캘린더의 표시 토글이 나간다", () => {
    render([WORK, PRIVATE]);
    click(rowButton("개인")!);
    expect(mocks.toggle).toHaveBeenCalledWith(3);
  });
});

describe("기본 캘린더는 늘 보이는 것으로 친다", () => {
  // 예전에 꺼 둔 값이 남아 있을 수 있다 — 그때도 목록·필터는 켜진 것으로 읽어야 한다.
  const HIDDEN_DEFAULT = calendar(1, "업무", {
    isDefault: true,
    isVisible: false,
  });

  it("꺼진 값이 남아 있어도 행이 흐려지지 않는다", () => {
    render([HIDDEN_DEFAULT, PRIVATE]);
    expect(rowOf("업무")!.outerHTML).not.toContain("opacity-50");
  });

  // 보이는 소스 개수는 모바일 트리거에만 나온다(데스크톱 트리거는 이름만 띄운다).
  it("보이는 소스 수에 들어간다", () => {
    render([HIDDEN_DEFAULT, PRIVATE], { mobile: true });
    // 캘린더 2 + 공휴일 1.
    expect(container.textContent).toContain("3개");
  });

  it("끈 일반 캘린더는 그대로 빠진다", () => {
    render([HIDDEN_DEFAULT, calendar(3, "개인", { isVisible: false })], {
      mobile: true,
    });
    // 캘린더 1(기본만) + 공휴일 1.
    expect(container.textContent).toContain("2개");
    // 꺼진 줄은 체크로만 알린다 — 불투명도를 쓰지 않는다(DESIGN State)
    expect(rowOf("개인")!.outerHTML).not.toContain("opacity");
  });
});

// 캘린더 목록을 값 없이 못 받았다 — 칩은 남긴다(시트에 공휴일 · 캘린더 관리가 있어 "그 내용에만 딸린 버튼" 이 아니다).
// 칩은 개수 없이, 시트의 "내 캘린더" 자리에만 실패 안내 + [다시 시도]. 공휴일 · 캘린더 관리 줄은 그대로
// (디자인시스템 판정 2026-12-30 8번 · content-placeholder.md 115 · result-section.md "실패를 비어 있음으로 보이지 않습니다")
describe("캘린더 목록 실패", () => {
  it.each([
    ["1280 미만 시트", true],
    ["1280 이상 팝오버", false],
  ])(
    "%s — 칩은 남고 개수가 없다(공휴일 하나만 세어 '1개' 로 두지 않는다), 이름은 '캘린더'",
    (_, mobile) => {
      render([WORK, PRIVATE], { mobile, failed: true });
      const chip = container.querySelector<HTMLElement>(
        "[aria-haspopup=dialog]",
      )!;
      expect(chip).not.toBeNull();
      expect(chip.textContent).not.toMatch(/\d/);
      expect(chip.getAttribute("aria-label")).toBe("캘린더");
      // 보이는 글은 앱처럼 "캘린더" + 꺾쇠 — 점은 없다(공휴일 점만 남기면 공휴일만 켠 것으로 읽힌다, 판정 19번)
      expect(chip.textContent).toBe("캘린더");
      expect(
        chip.querySelectorAll(".rounded-full.size-\\[8px\\]"),
      ).toHaveLength(0);
      expect(chip.querySelector("svg.lucide-chevron-down")).not.toBeNull();
    },
  );

  it("내 캘린더 자리에 실패 안내 + [다시 시도] — 누르면 캘린더 목록만 다시 받는다", () => {
    render([WORK, PRIVATE], { mobile: true, failed: true });
    expect(container.textContent).toContain("내 캘린더");
    expect(container.textContent).toContain("캘린더를 불러오지 못했어요");
    const retry = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "다시 시도",
    )!;
    expect(retry).toBeTruthy();
    click(retry);
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });

  it("공휴일 줄과 캘린더 관리 줄은 그대로 있다", () => {
    render([WORK, PRIVATE], { mobile: true, failed: true });
    expect(rowButton("공휴일")).toBeTruthy();
    expect(container.textContent).toContain("캘린더 관리");
  });

  it("받았으면 실패 안내가 없다", () => {
    render([WORK, PRIVATE], { mobile: true });
    expect(container.textContent).not.toContain("캘린더를 불러오지 못했어요");
  });
});

// 캘린더 목록을 받는 중 — 아직 모르는 개수를 공휴일 하나만 세어 "1개" 로 두지 않는다. 칩 자리는 칩 모양 스켈레톤(알약 · 폭 72 ·
// 높이는 칩과 같이 글자를 따른다), 0 ~ 1초는 자리만(스켈레톤 시간표). 앱 #802 와 같다(디자인시스템 판정 2026-12-30 19번)
describe("캘린더 목록 받는 중", () => {
  it.each([
    ["1280 미만 — medium 칩 자리", true, "+17px"],
    ["1280 이상 — small 칩 자리", false, "+13px"],
  ])("%s — 칩 · 개수 대신 칩 모양 스켈레톤", (_, mobile, extra) => {
    render([WORK, PRIVATE], { mobile, loading: true });
    expect(container.querySelector("[aria-haspopup=dialog]")).toBeNull();
    expect(container.textContent).not.toMatch(/\d개/);
    const sk = container.querySelector<HTMLElement>("[data-slot=skeleton]")!;
    expect(sk).not.toBeNull();
    const cls = sk.className.split(/\s+/);
    expect(cls).toContain("rounded-full");
    expect(cls).toContain("w-[72px]");
    expect(
      cls.some(
        (c) => c.includes("--text-t4--line-height") && c.includes(extra),
      ),
    ).toBe(true);
  });

  it("받으면 칩과 개수로 바뀐다", () => {
    render([WORK, PRIVATE], { mobile: true });
    expect(container.querySelector("[data-slot=skeleton]")).toBeNull();
    expect(container.textContent).toContain("3개");
  });
});

// 점이 없으면 점 자리(빈 묶음)도 그리지 않는다 — 빈 묶음이 남으면 칩 안 사이 6 이 글 앞에 더해져 왼쪽 여백이 14 가 아니라 20 이
// 된다. 앱은 leading: null(디자인시스템 판정 2026-12-30 #865 이어 고침 1)
describe("점이 없는 칩 — 글 앞 여백", () => {
  const emptyDotBox = (chip: HTMLElement) =>
    Array.from(
      chip.querySelectorAll<HTMLElement>('span[aria-hidden="true"]'),
    ).filter(
      (s) =>
        s.className.includes("flex items-center") && s.children.length === 0,
    );
  const chipEl = () =>
    container.querySelector<HTMLElement>("[aria-haspopup=dialog]")!;

  it.each([
    ["1280 미만", true],
    ["1280 이상", false],
  ])("%s 목록 실패 — 빈 점 묶음이 없다", (_, mobile) => {
    render([WORK, PRIVATE], { mobile, failed: true });
    expect(emptyDotBox(chipEl())).toHaveLength(0);
  });

  it("다 끈 '0개' — 빈 점 묶음이 없다", () => {
    render(
      [
        { ...WORK, isDefault: false, isVisible: false },
        { ...PRIVATE, isDefault: false, isVisible: false },
      ],
      {
        mobile: true,
        builtins: BUILTIN_SOURCES.map((b) => ({ ...b, enabled: false })),
      },
    );
    expect(chipEl().textContent).toContain("0개");
    expect(emptyDotBox(chipEl())).toHaveLength(0);
  });

  it("점이 있으면 점 묶음은 그대로", () => {
    render([WORK, PRIVATE], { mobile: true });
    const dots = chipEl().querySelectorAll(".size-\\[8px\\].rounded-full");
    expect(dots.length).toBeGreaterThan(0);
  });
});

// 1280 이상의 받는 중 스켈레톤은 회색 바닥 위라 면(bg-neutral-weak)이 바닥과 같은 색으로 사라진다(skeleton.md 84줄) — 칩과 같은
// 테두리(안쪽 1px stroke-neutral-weak, 알약)를 단다. 768 ~ 1279 도 회색 바닥 위라 같다. 375 는 흰 면 위라 그대로(판정 #865 이어 고침 2)
describe("받는 중 스켈레톤 테두리", () => {
  const STROKE = "shadow-[inset_0_0_0_1px_var(--color-stroke-neutral-weak)]";
  const sk = () =>
    container
      .querySelector<HTMLElement>("[data-slot=skeleton]")!
      .className.split(/\s+/);

  it("1280 이상 — 칩과 같은 안쪽 1px 테두리", () => {
    render([WORK, PRIVATE], { mobile: false, loading: true });
    expect(sk()).toContain(STROKE);
    expect(sk()).toContain("rounded-full");
  });

  it("1280 미만 — 768 부터만 테두리(회색 바닥), 폰은 없음(흰 면)", () => {
    render([WORK, PRIVATE], { mobile: true, loading: true });
    expect(sk()).toContain(`md:${STROKE}`);
    expect(sk()).not.toContain(STROKE);
  });
});
