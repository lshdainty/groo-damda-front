// 일정 상세 본문 (I-09b 6 · 1-2B) — 일정 폼 줄과 같은 차례의 List 줄. 없는 값은 줄을 두지 않고 반복은 늘 둔다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { stripInvisibleBreaks } from "@/shared/lib/copy-clean";
import type { IEvent } from "@/widgets/calendar/model/interfaces";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      o ? `${k}:${JSON.stringify(o)}` : k,
    i18n: { language: "ko" },
  }),
}));

const { EventDetailBody } = await import("./event-detail-body");
const { i18n: appI18n } = await import("@/shared/i18n/config");

let container: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  await appI18n.changeLanguage("ko");
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 29, 13, 0));
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

const event = (over: Partial<IEvent> = {}): IEvent => ({
  id: 1,
  startDate: "2026-10-30T10:00:00",
  endDate: "2026-10-30T12:00:00",
  title: "분기 회고",
  description: "",
  color: "#b83b7a",
  isAllDay: false,
  sourceType: "calendar",
  eventType: null,
  calendarRowId: 1,
  calendarName: "내 캘린더",
  calendarColor: "#2c70bf",
  labelRowId: null,
  labelName: null,
  labelColor: null,
  location: null,
  rrule: null,
  recurrenceId: null,
  reminders: [],
  ...over,
});

const render = (e: IEvent, placement?: "sheet" | "panel") => {
  act(() => root.render(<EventDetailBody event={e} placement={placement} />));
  return container;
};
const titles = () =>
  [...container.querySelectorAll("[data-slot=list-title]")].map(
    (n) => n.textContent,
  );
/** 줄의 보이는 글 — 끊을 자리 글자(U+200B · U+2060)는 걷는다(복사한 글과 같다) */
const rowText = (key: string) => {
  const row = [...container.querySelectorAll("[data-slot=list-item]")].find(
    (r) => r.textContent?.startsWith(key),
  );
  if (!row) return undefined;
  // 보이는 글 — 읽는 원문 한 벌(sr-only)은 뺀다
  const copy = row.cloneNode(true) as Element;
  copy.querySelectorAll("[data-readable-text]").forEach((n) => n.remove());
  return stripInvisibleBreaks(copy.textContent ?? "");
};

describe("줄 차례 · 없는 값", () => {
  it("캘린더 · 시작 · 종료 · 반복만 있는 일정 — 라벨 · 알림 · 장소 · 설명 줄이 없다", () => {
    render(event());
    expect(titles()).toEqual([
      "form.calendar",
      "form.start",
      "form.end",
      "form.recurrence",
    ]);
  });

  it("값이 다 있으면 일정 폼 줄과 같은 차례로 — 캘린더 · 라벨 · 시작 · 종료 · 반복 · 알림 · 장소 · 설명", () => {
    render(
      event({
        labelRowId: 1,
        labelName: "업무",
        labelColor: "#8b4dba",
        rrule: "FREQ=WEEKLY",
        reminders: [
          {
            rowId: 1,
            eventRowId: 1,
            reminderType: "P",
            minutesBefore: 1440,
            isSent: false,
          },
          {
            rowId: 2,
            eventRowId: 1,
            reminderType: "P",
            minutesBefore: 60,
            isSent: false,
          },
        ],
        location: "본사 3층 회의실",
        description: "준비물",
      }),
    );
    expect(titles()).toEqual([
      "form.calendar",
      "form.label",
      "form.start",
      "form.end",
      "form.recurrence",
      "form.reminder",
      "form.location",
      "form.description",
    ]);
    // 알림은 짧은 차례로
    expect(rowText("form.reminder")).toContain("reminder.1hour, reminder.1day");
    expect(rowText("form.recurrence")).toContain("recurrence.weekly");
  });

  it("종일이면 시작 · 종료 대신 종일 줄 하나 — 여러 날이면 ~ 로 붙은 한 글이다", () => {
    render(
      event({
        isAllDay: true,
        startDate: "2026-10-22T00:00:00",
        endDate: "2026-10-24T23:59:59",
      }),
    );
    expect(titles()).toEqual([
      "form.calendar",
      "form.allDay",
      "form.recurrence",
    ]);
    expect(rowText("form.allDay")).toMatch(/10월 22일 \(목\)~10월 24일 \(토\)/);
    // 줄은 "~" 뒤에서만 바뀐다 — 앞 조각은 "~" 로 끝나 한 덩어리, 뒤 조각도 한 덩어리, 사이는 끊을 자리 하나
    const range = container.querySelector("[data-slot=date-range-text]")!;
    // 이름은 원문 한 벌(sr-only · select-none), 보이는 조각은 aria-hidden — 두 inline-block 경계가 이름에 띄어쓰기를 넣어서다
    const [twin, visual] = [...range.children] as HTMLElement[];
    expect(twin!.hasAttribute("data-readable-text")).toBe(true);
    expect(twin!.textContent).toBe("10월 22일 (목)~10월 24일 (토)");
    expect(visual!.getAttribute("aria-hidden")).toBe("true");
    // 뒤 조각은 낱말 칸(nowrap)이 싼다 — 뒤에 붙는 구분 "\u00a0·" 가 줄 첫머리에 오지 않게(groo-design #326)
    const [head, , cell] = [...visual!.children] as HTMLElement[];
    expect(cell!.dataset.boxCell).toBe("");
    expect(cell!.className).toBe("whitespace-nowrap");
    const tail = cell!.firstElementChild as HTMLElement;
    expect(head!.textContent).toMatch(/\(목\)~$/);
    // 앞 조각은 "~" 까지, 뒤 조각은 날짜 하나 — 둘 다 칸에 들어가면 통째로 내려가는 덩어리, 낱말은 자르지 않는다
    expect(head!.className).toContain("inline-block");
    expect(tail!.className).toContain("inline-block");
    expect(range.className).toContain("break-keep");
    expect(tail!.textContent).toMatch(/^10월 24일 \(토\)$/);
    // 끊을 자리는 ds 의 aria-hidden U+200B 상자 — 읽는 이름에 남지 않는다
    const point = range.querySelector("[data-range-break]")!;
    expect(point.getAttribute("aria-hidden")).toBe("true");
    expect(point.textContent).toBe("\u200b");
    expect(visual!.children[1]).toBe(point);
  });

  it("여러 날 종일 — 하나라도 올해가 아니면 양끝에 연도(끝만 다른 해 · 시작만 다른 해)", () => {
    const y = new Date().getFullYear();
    render(
      event({
        isAllDay: true,
        startDate: `${y}-10-28T00:00:00`,
        endDate: `${y + 1}-01-02T23:59:59`,
      }),
    );
    expect(rowText("form.allDay")).toMatch(
      new RegExp(
        `^form\\.allDay${y}년 10월 28일 \\(.\\)~${y + 1}년 1월 2일 \\(.\\)$`,
      ),
    );
    render(
      event({
        isAllDay: true,
        startDate: `${y - 1}-12-29T00:00:00`,
        endDate: `${y}-01-02T23:59:59`,
      }),
    );
    expect(rowText("form.allDay")).toMatch(
      new RegExp(`${y - 1}년 12월 29일 \\(.\\)~${y}년 1월 2일 \\(.\\)$`),
    );
    // 줄바꿈 규칙은 그대로 — 앞 조각은 "~" 로 끝난다
    const range = container.querySelector("[data-slot=date-range-text]")!;
    expect(
      range.querySelector("[data-visual-text]")!.children[0]!.textContent,
    ).toMatch(/\(.\)~$/);
  });

  it("꺾쇠가 없다 — 보기만 하는 줄이고 누르는 버튼도 없다", () => {
    render(event({ description: "d" }));
    expect(container.querySelector("[data-slot=list-suffix] svg")).toBeNull();
    expect(container.querySelector("button")).toBeNull();
  });
});

describe("색은 줄의 점으로만", () => {
  it("캘린더 줄 점 = 캘린더 색 · 라벨 줄 점 = 라벨 색 — 일정 색 막대 · 알약 · 상자는 없다", () => {
    render(event({ labelRowId: 1, labelName: "업무", labelColor: "#8b4dba" }));
    const dots = [...container.querySelectorAll("[aria-hidden].rounded-full")];
    expect(dots).toHaveLength(2);
    expect(dots[0]!.getAttribute("style")).not.toBe(
      dots[1]!.getAttribute("style"),
    );
    // 일정 색(#b83b7a = pink)은 어디에도 칠해지지 않는다
    expect(container.innerHTML).not.toContain("--color-chart-pink");
    expect(container.innerHTML).not.toContain("b83b7a");
  });
});

describe("색 점은 글 흐름 안, 첫 글자 바로 앞", () => {
  it("캘린더 · 라벨 값의 점은 글 span 안 첫 글자 앞에 붙고(사이 6), 점과 첫 글자는 한 덩어리로 줄이 안 갈린다", () => {
    render(
      event({
        calendarName: "가".repeat(29),
        labelRowId: 1,
        labelName: "라".repeat(20),
        labelColor: "#8b4dba",
      }),
    );
    const dots = [...container.querySelectorAll("[data-slot=dot-value-dot]")];
    expect(dots).toHaveLength(2);
    for (const d of dots) {
      expect(d.className).toContain("mr-x1_5");
      // 점 + 첫 글자는 nowrap 한 덩어리, 나머지 글은 그 바깥 같은 span 안
      const head = d.parentElement!;
      expect(head.className).toContain("whitespace-nowrap");
      expect(head.textContent).toHaveLength(1);
      expect(head.parentElement!.textContent!.length).toBeGreaterThan(10);
      // 점이 가운데 정렬 flex 나 옆 칸이 아니다
      expect(head.parentElement!.className).not.toContain("flex");
    }
    expect(container.innerHTML).not.toContain("mt-[calc((var(--text-t5");
  });

  it("짧은 이름도 점 + 글 한 덩어리", () => {
    render(event({ calendarName: "개인" }));
    const d = container.querySelector("[data-slot=dot-value-dot]")!;
    expect(d.parentElement!.textContent).toBe("개");
    expect(d.parentElement!.parentElement!.textContent).toBe("개인");
  });
});

describe("D-day 배지", () => {
  const badge = () => container.querySelector("[data-slot=badge]")!;
  it("오늘 · 1 ~ 3일 남음은 warning, 4일 이상 남음 · 지남은 neutral", () => {
    const cls = (start: string) => {
      render(event({ startDate: start, endDate: start }));
      return badge().className;
    };
    expect(cls("2026-10-29T10:00:00")).toContain("warning");
    expect(cls("2026-11-01T10:00:00")).toContain("warning");
    expect(cls("2026-11-02T10:00:00")).not.toContain("warning");
    expect(cls("2026-10-28T10:00:00")).not.toContain("warning");
    expect(badge().textContent).toContain("detail.ddayPast");
  });

  it("끝난 여러 날 일정은 종료일부터 센다 — 반복은 연 회차의 시작 · 종료로", () => {
    render(
      event({
        startDate: "2026-10-24T10:00:00",
        endDate: "2026-10-27T10:00:00",
        rrule: "FREQ=WEEKLY",
      }),
    );
    expect(stripInvisibleBreaks(badge().textContent ?? "")).toContain(
      'detail.ddayPast:{"n":2}',
    );
  });
});

describe("긴 값 · 설명", () => {
  it("설명은 말줄임 없이 다 보이고 줄바꿈을 그대로 둔다 — 줄 제목 글 시작에 맞춘다", () => {
    render(event({ description: "첫 줄\n둘째 줄" }));
    const d = container.querySelector("[data-slot=event-detail-description]")!;
    expect(d.textContent).toBe("첫 줄\n둘째 줄");
    expect(d.className).toContain("whitespace-pre-wrap");
    expect(d.className).toContain("pl-[58px]");
    expect(
      container.querySelector("[data-slot=list]")!.innerHTML +
        container.querySelector("[data-slot=event-detail-title]")!.outerHTML,
    ).not.toContain("truncate");
    expect(container.innerHTML).not.toContain("line-clamp");
  });

  it("긴 제목 · 캘린더 이름은 줄을 바꿔 다 보인다", () => {
    render(event({ title: "아".repeat(50), calendarName: "가".repeat(29) }));
    expect(container.textContent).toContain("아".repeat(50));
    expect(container.textContent).toContain("가".repeat(29));
    expect(
      container.querySelector("[data-slot=list]")!.innerHTML +
        container.querySelector("[data-slot=event-detail-title]")!.outerHTML,
    ).not.toContain("truncate");
  });
});

describe("자리", () => {
  it("패널은 머리 오른쪽이 20, 시트는 좌우 24", () => {
    render(event(), "panel");
    expect(
      container.querySelector("[data-slot=event-detail-head]")!.className,
    ).toContain("pr-x5");
    render(event(), "sheet");
    expect(
      container.querySelector("[data-slot=event-detail-head]")!.className,
    ).toContain("px-x6");
  });
});

// 값 규칙(I-09b · 28-5 값 맞춤) — 줄 제목은 NoWrap 우회 없이 ds List 가 맡고, 값은 공용 List 의 줄 끝 오른쪽 맞춤을 따른다
describe("값 맞춤 — 공용 List 규칙", () => {
  it("줄 제목에 줄바꿈 금지 우회(whitespace-nowrap)가 없다", () => {
    render(
      event({
        labelRowId: 1,
        labelName: "업무",
        labelColor: "#8b4dba",
        location: "본사",
        description: "d",
        reminders: [
          {
            rowId: 1,
            eventRowId: 1,
            reminderType: "P",
            minutesBefore: 60,
            isSent: false,
          },
        ],
      }),
    );
    for (const t of container.querySelectorAll("[data-slot=list-title]"))
      expect(t.innerHTML).not.toContain("whitespace-nowrap");
  });

  it("시작 · 종료 조각은 오른쪽 끝선, 좁은 줄(제목 아래로 내려간 값)에서는 왼쪽", () => {
    render(event());
    // 첫 붙이개는 이제 캘린더 줄의 색 점 부품이다(705df765) — 날짜 · 시각 조각 묶음(줄바꿈 flex-wrap)을 찾는다
    const piece = [
      ...container.querySelectorAll("[data-slot=list-suffix] > span"),
    ].find((s) => s.className.includes("flex-wrap"))!;
    expect(piece).toBeTruthy();
    expect(piece.className).toContain("justify-end");
    expect(piece.className).toContain(
      "@max-[calc(16rem+48px)]/list-item:justify-start",
    );
  });

  it("값은 텍스트 값으로 표시해(suffixText) 공용 List 의 text-end 를 받는다", () => {
    render(event({ location: "본사" }));
    for (const s of container.querySelectorAll("[data-slot=list-suffix]"))
      expect(["text", null]).toContain(s.getAttribute("data-value"));
    expect(
      container.querySelector("[data-slot=list-suffix][data-value=text]"),
    ).not.toBeNull();
  });
});
