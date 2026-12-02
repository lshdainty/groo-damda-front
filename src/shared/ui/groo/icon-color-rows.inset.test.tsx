// 색 줄의 고르기 위 여백 — 스크롤 칸이 Color Swatch 초점 고리(바깥 8)를 자르지 않게(DESIGN.md 스크롤 칸 가장자리).
// 시트는 본문이 위 4 만 두므로 화면이 4(pt-x1)를 더하고, 팝오버는 머리 없는 본문이 위 24 라 더하지 않는다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ColorPickerRow } from "./icon-color-rows";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let container: HTMLDivElement;
let root: Root;

const setWide = (wide: boolean) => {
  window.matchMedia = ((query: string) => ({
    matches: wide,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
};

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  window.history.replaceState(null, "");
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  document.body.removeAttribute("style");
  await new Promise((r) => setTimeout(r, 100));
});

const open = async () => {
  act(() =>
    root.render(
      <ColorPickerRow title="색" value="#FF6B6B" onChange={() => {}} />,
    ),
  );
  act(() => {
    container.querySelector<HTMLButtonElement>("button")!.click();
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
};

// 본문에서 색 묶음까지 사이에 놓인 칸들의 클래스
const between = (bodySlot: string) => {
  const body = document.querySelector<HTMLElement>(`[data-slot=${bodySlot}]`)!;
  const group = body.querySelector<HTMLElement>("[role=radiogroup]")!;
  const classes: string[] = [];
  for (let el = group.parentElement; el && el !== body; el = el.parentElement) {
    classes.push(...el.classList);
  }
  return classes;
};

describe("ColorPickerRow 고르기 위 여백", () => {
  it("시트(1280 미만) — 본문 위 4 에 4 를 더한다(초점 고리 8)", async () => {
    setWide(false);
    await open();
    expect(between("bottom-sheet-body")).toContain("pt-x1");
  });

  it("팝오버(1280 이상) — 머리 없는 본문 위 24 가 이미 8 이상이라 더하지 않는다", async () => {
    setWide(true);
    await open();
    const content = document.querySelector("[data-slot=popover-content]")!;
    expect(content.querySelector("[data-slot=popover-header]")).toBeNull();
    const body = document.querySelector("[data-slot=popover-body]")!;
    expect(content.firstElementChild).toBe(body);
    expect(body.classList).toContain("first:pt-x6");
    expect(between("popover-body")).not.toContain("pt-x1");
  });
});
