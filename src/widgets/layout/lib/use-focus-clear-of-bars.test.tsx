// 키보드로 온 초점은 머리 · 붙은 줄 · 펼친 탭 바에 가리지 않는다 — 초점 고리(4)까지 보일 만큼만 옮긴다
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useFocusClearOfBars } from "./use-focus-clear-of-bars";

const root = document.documentElement;
// 화면 640 · 머리 56 + 4 · 탭 바 80 + 4 → 보이는 자리 60 ~ 556
const FLOOR = 556;
let scroll = 0;
let button: HTMLButtonElement;
let main: HTMLElement;
/** 브라우저가 초점과 함께 스크롤하는 자리(없으면 그대로) */
let native: number | null = null;

function place(el: HTMLElement, top: number, height: number, fixed = false) {
  el.getBoundingClientRect = () => {
    const y = fixed ? top : top - scroll;
    return { top: y, bottom: y + height, height } as DOMRect;
  };
}

function press(key: string) {
  document.body.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true }),
  );
  if (native !== null) scroll = native;
  button.focus();
  vi.advanceTimersByTime(20);
}

beforeEach(() => {
  vi.useFakeTimers();
  scroll = 0;
  native = null;
  vi.stubGlobal("innerHeight", 640);
  Object.defineProperty(root, "scrollTop", {
    configurable: true,
    get: () => scroll,
    set: (v: number) => {
      scroll = Math.max(0, Math.min(2000, v));
    },
  });
  root.style.scrollPaddingTop = "60px";
  root.style.scrollPaddingBottom = "84px";
  main = document.createElement("main");
  main.id = "main";
  button = document.createElement("button");
  main.append(button);
  document.body.append(main);
});
afterEach(() => {
  main.remove();
  root.removeAttribute("style");
  Reflect.deleteProperty(root, "scrollTop");
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function Probe({ enabled }: { enabled: boolean }) {
  useFocusClearOfBars(enabled);
  return null;
}
function hook(enabled = true) {
  const view = createRoot(document.createElement("div"));
  act(() => view.render(<Probe enabled={enabled} />));
  return { unmount: () => act(() => view.unmount()) };
}

describe("useFocusClearOfBars", () => {
  it("탭 바에 가리면 고리까지 보일 만큼만 올린다", () => {
    const h = hook();
    place(button, 540, 40);
    press("Tab");
    expect(scroll).toBe(580 - FLOOR);
    h.unmount();
  });

  it("브라우저가 가운데로 끌어와도 필요한 만큼으로 되돌린다", () => {
    const h = hook();
    place(button, 900, 40);
    native = 600;
    press("Tab");
    expect(scroll).toBe(940 - FLOOR);
    h.unmount();
  });

  it("다 보이면 움직이지 않는다", () => {
    const h = hook();
    place(button, 516, 40);
    press("Tab");
    expect(scroll).toBe(0);
    h.unmount();
  });

  it("머리 아래로 들어가면 같은 만큼 내린다", () => {
    const h = hook();
    scroll = 500;
    place(button, 520, 40);
    press("Tab");
    expect(scroll).toBe(460);
    h.unmount();
  });

  it("보이는 자리보다 크면 윗변을 맞춘다", () => {
    const h = hook();
    place(button, 400, 700);
    press("Tab");
    expect(scroll).toBe(340);
    h.unmount();
  });

  it("머리 아래에 붙은 줄도 피한다 — 숨은 줄은 드러난 높이로", () => {
    const row = document.createElement("div");
    row.setAttribute("data-scroll-auto-hide", "");
    row.style.position = "sticky";
    row.style.top = "56px";
    main.prepend(row);
    // 높이 100 인 줄이 60 숨어 있다 — 보이는 끝 96, 다 드러나면 156
    row.style.transform = "matrix(1, 0, 0, 1, 0, -60)";
    place(row, -4, 100, true);
    const h = hook();
    scroll = 500;
    place(button, 580, 40);
    press("Tab");
    expect(scroll).toBe(420);
    h.unmount();
  });

  it("붙은 줄 안의 초점 · 손가락으로 누른 초점은 건드리지 않는다", () => {
    const h = hook();
    place(button, 900, 40);
    act(() => {
      document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
      button.focus();
      vi.advanceTimersByTime(20);
    });
    expect(scroll).toBe(0);
    button.blur();

    const row = document.createElement("div");
    row.setAttribute("data-shell-pinned", "");
    row.style.position = "sticky";
    main.append(row);
    row.append(button);
    press("Tab");
    expect(scroll).toBe(0);
    h.unmount();
  });

  it("768 이상(꺼짐)에서는 듣지 않는다", () => {
    const h = hook(false);
    place(button, 900, 40);
    press("Tab");
    expect(scroll).toBe(0);
    h.unmount();
  });
});
