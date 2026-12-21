// 관측 리포트 주 고르기 머리의 기간 — ds 날짜 구간(DateRangeText, DESIGN.md 2859). 좁은 머리(화살표 사이)에서 기호 뒤가 먼저다
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ReportModel } from "../model/use-report-model";
import { WeekPicker } from "./report-parts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const days = [
  "2026-12-14",
  "2026-12-15",
  "2026-12-16",
  "2026-12-17",
  "2026-12-18",
  "2026-12-19",
  "2026-12-20",
];
const model = {
  days,
  sel: days[6],
  todayISO: days[6],
  isToday: true,
  canPrev: true,
  canNext: false,
  prevWeek: () => {},
  nextWeek: () => {},
  setSel: () => {},
  dayName: (ds: string) => ds,
  dateLabel: "12월 20일 (일)",
  asOf: "오후 3:00",
  rangeParts: { start: "12월 14일", separator: "~", end: "12월 20일" },
} as unknown as ReportModel;

describe("관측 리포트 주 기간", () => {
  it("앞 날짜+기호 · 끊을 자리 · 뒤 날짜 — 이름은 원문 한 벌", () => {
    act(() => root.render(<WeekPicker m={model} place="band" />));
    const range = container.querySelector("[data-slot=date-range-text]")!;
    expect(range).not.toBeNull();
    expect(range.querySelector("[data-readable-text]")!.textContent).toBe(
      "12월 14일~12월 20일",
    );
    const visual = range.querySelector("[data-visual-text]")!;
    expect(visual.getAttribute("aria-hidden")).toBe("true");
    // "일" 과 "~" 사이에 aria-hidden 잇기 글자(U+2060) — 기호가 줄 첫머리로 가지 않게(ds withGluedMark)
    expect(visual.children[0]!.textContent).toBe("12월 14일\u2060~");
    expect(visual.children[1]!.hasAttribute("data-range-break")).toBe(true);
    expect(visual.children[2]!.textContent).toBe("12월 20일");
  });
});
