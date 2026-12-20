// 통계 기간 버튼 — button.md "긴 라벨": 한 줄을 지키고 넘치면 "…", 높이는 글자를 따라 커지는 최소 높이. 전체 기간은 aria-label
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { StatsModel } from "./stats-model";
import { PeriodButton } from "./stats-parts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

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

const model = (from: Date, to: Date) =>
  ({
    period: { segMode: "custom", from, to },
    periodLbl: "",
    pickerOpen: false,
    setPickerOpen: () => {},
    pickerDraft: undefined,
    setPickerDraft: () => {},
    setPeriod: () => {},
  }) as unknown as StatsModel;

describe("통계 기간 버튼 — 한 줄 라벨", () => {
  it("해가 다른 기간도 한 줄 — 라벨은 Button 의 라벨 span(min-w-0 truncate), 글에 끊을 자리(U+200B)가 없다", () => {
    act(() =>
      root.render(
        <PeriodButton
          m={model(new Date(2025, 10, 10), new Date(2026, 10, 10))}
        />,
      ),
    );
    const button = container.querySelector("button")!;
    expect(button.className).not.toContain("whitespace-normal");
    expect(button.className).not.toContain("h-auto");
    const label = button.querySelector("[data-slot=button-label]")!;
    expect(label.className).toContain("truncate");
    expect(label.className).toContain("min-w-0");
    expect(label.textContent!.replace(/\u00a0/g, " ")).toBe(
      "25. 11. 10.~26. 11. 10.",
    );
    expect(button.textContent).not.toMatch(/\u200b/);
    expect(button.querySelector("[data-range-break]")).toBeNull();
    // 전체 기간은 aria-label 이 읽는다(연도 네 자리)
    expect(button.getAttribute("aria-label")).toContain(
      "2025년 11월 10일~2026년 11월 10일",
    );
  });
});
