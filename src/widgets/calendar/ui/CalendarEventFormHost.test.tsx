// 일정 폼을 여는 자리 하나 (I-09 36) · 빠른 추가 (I-09 33 · 34, 사용자 결정 Q1-B)
//   · 1280 이상 + quick 이면 가운데 작은 대화상자(칸 넷 · [자세히][저장])가 먼저 뜬다 — 팝오버가 아니다
//   · "자세히" 는 쓴 값을 들고 일정 폼 대화상자로 간다
//   · 1280 미만은 빠른 추가 없이 곧바로 일정 폼 시트
//   · 저장 본문은 일정 폼과 같은 모양이다
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  onTestFinished,
} from "vitest";
import {
  click,
  field,
  lastButton,
  setValue,
  setupFormDom,
} from "./event-form/test-utils";
import type {
  CalendarEvent,
  CalendarEventFormValues,
} from "@/entities/calendar";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const created = vi.hoisted(() => [] as Record<string, unknown>[]);
const updated = vi.hoisted(() => [] as Record<string, unknown>[]);
const fail = vi.hoisted(() => ({ create: false, update: false }));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
// 목록은 매 렌더 같은 배열이어야 한다 — 서버 상태(react-query)가 그렇다
const calendars = vi.hoisted(() => [
  {
    rowId: 1,
    ownerRowId: 1,
    ownerName: "나",
    calendarName: "업무",
    color: "#2c70bf",
    sortOrder: 1,
    isDefault: true,
    isVisible: true,
    inviteCode: null,
    isShared: false,
    isOwner: true,
    myRole: "OWNER",
    memberCount: 1,
  },
]);
vi.mock("@/features/user-calendar", () => ({
  useUserCalendars: () => ({ data: calendars }),
}));
vi.mock("@/features/event-label", () => ({
  useEventLabels: () => ({ data: [] }),
}));
vi.mock("@/widgets/calendar/model/useCalendarEvents", () => ({
  useCreateEvent: () => ({
    // 변수는 { data, silent } — 호출처가 silent 를 넘기는지 본다
    mutate: (v: { data: CalendarEventFormValues; silent?: boolean }) =>
      created.push({ ...v }),
    isPending: false,
    isError: fail.create,
  }),
  useUpdateEvent: () => ({
    mutate: (v: Record<string, unknown>) => updated.push({ ...v }),
    isPending: false,
    isError: fail.update,
  }),
}));

const MINE = calendars[0]!;
/** 공유받은 상대의 기본 캘린더 — 먼저 만든 사람의 것이라 목록에서 앞이다 */
const theirs = (myRole: string) => ({
  ...MINE,
  rowId: 12,
  ownerRowId: 7,
  ownerName: "민지",
  calendarName: "민지 캘린더",
  isShared: true,
  isOwner: false,
  myRole,
});

const { CalendarEventFormHost } = await import("./CalendarEventFormHost");

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  created.length = 0;
  calendars.splice(0, calendars.length, MINE);
  updated.length = 0;
  closed = 0;
  fail.create = false;
  fail.update = false;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  document.body.removeAttribute("style");
  await new Promise((r) => setTimeout(r, 50));
});

let closed = 0;
const show = (quick: boolean, event?: CalendarEvent) =>
  act(() =>
    root.render(
      <CalendarEventFormHost
        selectedDate={new Date(2026, 9, 22)}
        event={event}
        quick={quick}
        onClose={() => closed++}
      />,
    ),
  );

const quickTitle = () =>
  document.querySelector<HTMLInputElement>("[data-slot=quick-add-title]");
/** 빠른 추가 날짜 칸의 값 */
const dateField = () =>
  document.querySelector("[data-slot=input-button-value]")!.textContent;
const surface = () =>
  document
    .querySelector(
      "[data-slot=dialog-content], [data-slot=bottom-sheet-content]",
    )
    ?.getAttribute("data-slot");

describe("빠른 추가 → 자세히", () => {
  it("1280 이상 + quick 이면 빠른 추가 대화상자가 먼저 뜬다", () => {
    setupFormDom(true);
    show(true);
    expect(quickTitle()).not.toBeNull();
    expect(surface()).toBe("dialog-content");
    // 칸은 제목 · 날짜 · 종일 · 캘린더 — 장소 · 설명 칸은 없다
    expect(document.querySelector("[name=location]")).toBeNull();
  });

  it("quick 이 아니면 곧바로 일정 폼 대화상자다", () => {
    setupFormDom(true);
    show(false);
    expect(quickTitle()).toBeNull();
    expect(field("title")).toBeTruthy();
  });

  it("1280 미만은 quick 이어도 빠른 추가 없이 일정 폼 시트다", () => {
    setupFormDom(false);
    show(true);
    expect(quickTitle()).toBeNull();
    expect(surface()).toBe("bottom-sheet-content");
  });

  it("[저장] 은 일정 폼과 같은 본문을 낸다 — 종일 · 그 날 · 기본 캘린더", () => {
    setupFormDom(true);
    show(true);
    setValue(quickTitle()!, "치과");
    click(lastButton("save"));
    expect(created).toHaveLength(1);
    expect(created[0]!.data).toMatchObject({
      title: "치과",
      isAllDay: true,
      startDate: "2026-10-22",
      endDate: "2026-10-22",
      calendarRowId: 1,
      description: null,
      location: null,
      labelRowId: null,
      rrule: null,
      reminderMinutes: [],
    });
  });

  it.each(["EDIT", "READ"])(
    "상대의 기본 캘린더(%s)가 앞이어도 빠른 추가는 내 기본 캘린더로 저장한다",
    (role) => {
      calendars.splice(0, calendars.length, theirs(role), MINE);
      setupFormDom(true);
      show(true);
      setValue(quickTitle()!, "치과 예약");
      click(lastButton("save"));
      expect(created[0]!.data).toMatchObject({ calendarRowId: 1 });
    },
  );

  it('"자세히" 로 넘어가도 내 기본 캘린더가 이어진다', async () => {
    calendars.splice(0, calendars.length, theirs("EDIT"), MINE);
    setupFormDom(true);
    show(true);
    setValue(quickTitle()!, "치과 예약");
    click(lastButton("quickAdd.detail"));
    click(lastButton("save"));
    await act(async () => {});
    expect(created[0]!.data).toMatchObject({ calendarRowId: 1 });
  });

  it("여러 날이 해를 넘으면 날짜 칸의 두 끝 모두 연도가 붙는다 — 어느 해에 보든", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    setupFormDom(true);
    for (const today of [new Date(2026, 11, 31), new Date(2027, 0, 1)]) {
      vi.setSystemTime(today);
      act(() =>
        root.render(
          <CalendarEventFormHost
            key={today.getFullYear()}
            selectedDate={new Date(2026, 11, 30)}
            selectedEndDate={new Date(2027, 0, 2)}
            quick
            onClose={() => {}}
          />,
        ),
      );
      expect(dateField()).toBe("2026년 12월 30일~2027년 1월 2일");
    }
  });

  it("날짜 칸 — 하루는 요일까지, 기간은 요일 없이. 읽는 이름에 기간 전체가 든다", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    vi.setSystemTime(new Date(2026, 9, 1));
    setupFormDom(true);
    show(true);
    expect(dateField()).toBe("10월 22일 (목)");
    act(() =>
      root.render(
        <CalendarEventFormHost
          key="range"
          selectedDate={new Date(2026, 9, 22)}
          selectedEndDate={new Date(2026, 9, 24)}
          quick
          onClose={() => {}}
        />,
      ),
    );
    expect(dateField()).toBe("10월 22일~10월 24일");
    const name = document
      .querySelector("[data-slot=input-button] button")!
      .getAttribute("aria-labelledby")!
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent)
      .join(" ");
    expect(name).toBe("form.startDay 10월 22일~10월 24일");
  });

  it("[종일] 스위치는 날짜 칸의 세로 가운데에 선다 — 스위치의 기본 자리(위)를 덮는다", () => {
    setupFormDom(true);
    show(true);
    const label = document.querySelector("[role=switch]")!.closest("label")!;
    expect(label.classList.contains("self-center")).toBe(true);
    expect(label.classList.contains("self-start")).toBe(false);
  });

  it("제목이 비면 보내지 않고 오류를 보인다", () => {
    setupFormDom(true);
    show(true);
    click(lastButton("save"));
    expect(created).toHaveLength(0);
    expect(document.body.textContent).toContain("form.titleRequired");
  });

  it('"자세히" 는 쓴 제목을 들고 일정 폼 대화상자로 간다', () => {
    setupFormDom(true);
    show(true);
    setValue(quickTitle()!, "치과");
    click(lastButton("quickAdd.detail"));
    expect(quickTitle()).toBeNull();
    expect(field("title").value).toBe("치과");
  });
});

const saved: CalendarEvent = {
  rowId: 5,
  title: "정기 점검",
  description: null,
  eventType: "PERSONAL",
  color: "#2c70bf",
  startDate: "2026-10-22T10:00:00",
  endDate: "2026-10-22T11:00:00",
  isAllDay: false,
  labelRowId: null,
  labelName: null,
  labelColor: null,
  location: null,
  rrule: null,
  recurrenceId: null,
  isException: false,
  reminders: [],
  calendarRowId: 1,
  calendarName: "업무",
  calendarColor: "#2c70bf",
  createAt: "",
  modifyAt: "",
};

// 저장 실패(snackbar.md:75) — 폼 맨 위 critical Callout(고정 문구), 폼은 열려 있고 입력값은 그대로
describe("저장 실패", () => {
  const alertText = () =>
    document.querySelector("[role=alert]")?.textContent ?? "";

  it.each([
    ["시트", false],
    ["대화상자", true],
  ])(
    "추가가 실패하면 %s 맨 위에 Callout 이 보이고 닫히지 않고 값이 남는다",
    (_n, wide) => {
      setupFormDom(wide);
      closed = 0;
      show(false);
      setValue(field("title"), "치과");
      fail.create = true;
      show(false);
      expect(alertText()).toContain("form.saveFailed");
      expect(closed).toBe(0);
      expect(field("title").value).toBe("치과");
      // 맨 위 — 본문의 첫 자식. Callout 은 오류 칸으로 옮기는 ref(useScrollToError)를 단 감싸개 안에 있다
      const body = document.querySelector("[data-slot$=body]")!;
      expect(
        body.firstElementChild?.firstElementChild?.getAttribute("role"),
      ).toBe("alert");
    },
  );

  it("수정이 실패해도 같다", () => {
    setupFormDom(false);
    fail.update = true;
    show(false, saved);
    expect(alertText()).toContain("form.saveFailed");
  });

  it("빠른 추가가 실패해도 대화상자 안에 보이고 제목이 남는다", () => {
    setupFormDom(true);
    show(true);
    setValue(quickTitle()!, "치과");
    fail.create = true;
    show(true);
    expect(alertText()).toContain("form.saveFailed");
    expect(quickTitle()?.value).toBe("치과");
  });

  it("실패가 없으면 Callout 도 없다", () => {
    setupFormDom(false);
    show(false);
    expect(alertText()).toBe("");
  });
});

// 새 일정은 제목에 초점, 수정으로 열 때는 주지 않는다
describe("처음 초점", () => {
  it("새 일정(대화상자)은 제목에 초점이 간다", async () => {
    setupFormDom(true);
    show(false);
    await act(async () => {});
    expect(document.activeElement).toBe(field("title"));
  });

  // 타이머를 진행시키지 않는다 — 열림 초점(onOpenAutoFocus)이 곧바로 제목 칸에 건다
  it("새 일정(시트)도 열리는 즉시 제목에 초점이 간다", async () => {
    setupFormDom(false);
    show(false);
    await act(async () => {});
    expect(document.activeElement).toBe(field("title"));
  });

  // 수정으로 열 때는 제목이 아니라 **표면 자신**이 초점을 받아야 한다 — 막고(preventDefault) 아무 데도 안 주면 키보드 · 읽기 프로그램이 폼에 못 들어온다
  const surfaceEl = () =>
    document.querySelector<HTMLElement>(
      "[data-slot=bottom-sheet-content], [data-slot=dialog-content]",
    )!;

  it("수정으로 열면(시트) 초점을 받는 것은 시트 자신이다 — 제목이 아니다", async () => {
    setupFormDom(false);
    show(false, saved);
    await act(async () => {});
    expect(document.activeElement).toBe(surfaceEl());
    expect(document.activeElement).not.toBe(field("title"));
  });

  it("수정으로 열면(대화상자) 초점을 받는 것은 대화상자 자신이다", async () => {
    setupFormDom(true);
    show(false, saved);
    await act(async () => {});
    expect(document.activeElement).toBe(surfaceEl());
  });

  it("빠른 추가는 제목에 초점이 간다", async () => {
    setupFormDom(true);
    show(true);
    await act(async () => {});
    expect(document.activeElement).toBe(quickTitle());
  });
});

// 빠른 추가 → [자세히] 로 들고 온 값도 바뀐 값이다 — 닫을 때 묻는다(RHF 기본값이 되어 isDirty 가 false 였다)
describe("빠른 추가 → 자세히 뒤 닫기", () => {
  const asking = () =>
    document.body.textContent?.includes("작성한 내용이 사라져요");

  it("제목을 쓰고 [자세히] 로 간 뒤 [취소] 하면 묻는다", async () => {
    setupFormDom(true);
    show(true);
    setValue(quickTitle()!, "치과");
    click(lastButton("quickAdd.detail"));
    click(lastButton("cancel"));
    await act(async () => {});
    expect(asking()).toBe(true);
    expect(closed).toBe(0);
  });

  it("아무것도 안 쓰고 [자세히] 로 간 뒤 [취소] 하면 묻지 않고 닫는다", async () => {
    setupFormDom(true);
    show(true);
    click(lastButton("quickAdd.detail"));
    click(lastButton("cancel"));
    await act(async () => {});
    expect(asking()).toBeFalsy();
    expect(closed).toBe(1);
  });
});

// 저장 실패 알림이 화면 밖에 있지 않게 맨 위로 — 아래까지 내려와 저장해도 Callout 이 보인다(snackbar.md:75)
describe("저장 실패 알림 스크롤", () => {
  it("실패하면 Callout 을 화면에 들인다(scrollIntoView)", () => {
    setupFormDom(false);
    const spy = vi.fn();
    Element.prototype.scrollIntoView = spy;
    show(false);
    expect(spy).not.toHaveBeenCalled();
    fail.create = true;
    show(false);
    expect(spy).toHaveBeenCalled();
    expect(
      (spy.mock.contexts[0] as HTMLElement).querySelector("[role=alert]"),
    ).not.toBeNull();
  });
});

// 실패는 폼 Callout 이 알린다 — 전역 토스트(서버 글)가 같이 뜨면 Callout 을 가리고 서버 글이 그대로 나온다.
// silent 는 API 가 아니라 이 호출처가 고른다(다른 useCreateEvent · useUpdateEvent 호출처는 안 넘긴다).
describe("저장 요청은 silent 로 부른다", () => {
  it("빠른 추가 [저장] 은 silent: true", () => {
    setupFormDom(true);
    show(true);
    setValue(quickTitle()!, "치과");
    click(lastButton("save"));
    expect(created).toHaveLength(1);
    expect(created[0]!.silent).toBe(true);
  });

  it("일정 폼 추가 [저장] 은 silent: true", async () => {
    setupFormDom(false);
    show(false);
    setValue(field("title"), "치과");
    click(lastButton("save"));
    // 저장은 RHF handleSubmit 을 거쳐 비동기로 나간다
    await act(async () => {});
    expect(created).toHaveLength(1);
    expect(created[0]!.silent).toBe(true);
    expect(updated).toHaveLength(0);
  });

  it("일정 폼 수정 [저장] 도 silent: true", async () => {
    setupFormDom(false);
    show(false, saved);
    setValue(field("title"), "정기 점검 2");
    click(lastButton("save"));
    await act(async () => {});
    expect(updated).toHaveLength(1);
    expect(updated[0]).toMatchObject({ id: 5, silent: true });
    expect(created).toHaveLength(0);
  });
});

describe("다른 호출처는 silent 를 넘기지 않는다", () => {
  it("useCreateEvent · useUpdateEvent 를 부르는 곳은 Host 와 일정 상세 시트뿐이다 — 둘 다 폼 Callout 으로 알려 silent 를 넘기고, 나머지는 기본(전역 토스트)이 남는다", async () => {
    const { readdirSync, readFileSync, statSync } = await import("node:fs");
    const { join } = await import("node:path");
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) {
          const text = readFileSync(full, "utf8");
          if (/\buse(Create|Update)Event\(/.test(text)) hits.push(full);
        }
      }
    };
    walk(join(process.cwd(), "src"));
    const callers = hits.filter((f) => !f.endsWith("useCalendarEvents.ts"));
    expect(callers.map((f) => f.split("/").pop()).sort()).toEqual([
      "CalendarEventFormHost.tsx",
      "event-detail-surface.tsx",
    ]);
    // 상세가 든 시트(수정 폼 단계)도 같은 폼 Callout 을 그리므로 silent 로 부른다
    const surface = callers.find((f) =>
      f.endsWith("event-detail-surface.tsx"),
    )!;
    expect(readFileSync(surface, "utf8")).toMatch(/silent:\s*true/);
  });
});
