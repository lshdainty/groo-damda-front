// 폰 달 줄 (I-09 6 · I-27) — 달 글 한 덩어리 + 칩, ‹ › 없음
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
}));
vi.mock("@/widgets/calendar/model/calendar-context", () => ({
  useCalendar: () => ({
    selectedDate: new Date(2026, 9, 22),
    setSelectedDate: () => {},
    view: "month",
  }),
}));
vi.mock("@/widgets/calendar/ui/header/calendar-source-toggle", () => ({
  CalendarSourceToggle: () => <button data-testid="source" type="button" />,
}));

const { CalendarHeaderMobile } = await import("./calendar-header-mobile");

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<CalendarHeaderMobile />));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("폰 달 줄", () => {
  it("달 글 하나 — ‹ › 가 없고 칩은 덩어리 밖이다(I-27)", () => {
    expect(
      container.querySelector("[aria-label='header.prevWeek']"),
    ).toBeNull();
    expect(
      container.querySelector("[aria-label='header.nextWeek']"),
    ).toBeNull();
    const label = [...container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("2026년 10월"),
    )!;
    const group = label.closest("div")!;
    // 칩이 먼저 아래 줄로 내려가고, 달 글 혼자서도 넘치면 화면 밖으로 나가지 않고 낱말 사이에서 줄을 바꾼다(en "September 2026" 320 · 200%)
    expect(group.className).toContain("max-w-full");
    expect(group.className).not.toContain("shrink-0");
    expect(label.className).not.toContain("whitespace-nowrap");
    expect(
      label.querySelector('[data-slot="month-title-tail"]')!.textContent,
    ).toBe("10월");
    expect(group.className).not.toContain("flex-wrap");
    expect(
      group.contains(container.querySelector("[data-testid=source]")),
    ).toBe(false);
    expect(group.parentElement!.className).toContain("flex-wrap");
    expect(group.parentElement!.className).toContain("pl-x6");
  });
});
