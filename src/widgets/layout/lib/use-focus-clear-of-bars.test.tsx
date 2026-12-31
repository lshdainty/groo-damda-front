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
    return {
      top: y,
      bottom: y + height,
      height,
      left: 0,
      right: 100,
    } as DOMRect;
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

  // 스낵바 — 화면 아래 8 + 띠 44. 줄어든 탭 바(54)를 따라 내려가 있어도 펼친 바(80) 위로 센다 → 윗변 508
  function snackbar(state: "open" | "closed", height = 44, center = 180) {
    const region = document.createElement("div");
    region.dataset.slot = "snackbar-region";
    region.style.setProperty("--snackbar-avoid", "54px");
    region.style.paddingBottom = "8px";
    const band = document.createElement("div");
    band.dataset.slot = "snackbar";
    band.dataset.state = state;
    Object.defineProperty(band, "offsetHeight", { value: height });
    Object.defineProperty(band, "offsetWidth", { value: 344 });
    // 나타나는 동안은 줄어 있다 — 그려진 상자를 읽으면 틀린다
    band.getBoundingClientRect = () =>
      ({
        top: 550,
        bottom: 570,
        height: 20,
        left: center - 100,
        right: center + 100,
      }) as DOMRect;
    region.append(band);
    main.after(region);
    return region;
  }

  it.each([44, 82])(
    "스낵바(높이 %i)가 떠 있으면 그 위까지 올린다",
    (height) => {
      const region = snackbar("open", height);
      const h = hook();
      place(button, 540, 40);
      press("Tab");
      expect(scroll).toBe(580 - (640 - 80 - 8 - height - 4));
      h.unmount();
      region.remove();
    },
  );

  it("탭 바보다 높은 것 위에 선 스낵바는 그 자리로 센다", () => {
    const region = snackbar("open");
    region.style.setProperty("--snackbar-avoid", "150px");
    const h = hook();
    place(button, 540, 40);
    press("Tab");
    expect(scroll).toBe(580 - (640 - 150 - 8 - 44 - 4));
    h.unmount();
    region.remove();
  });

  it("옆으로 비켜 있으면 스낵바를 세지 않는다", () => {
    const region = snackbar("open", 44, 380);
    const h = hook();
    place(button, 540, 40);
    press("Tab");
    expect(scroll).toBe(580 - FLOOR);
    h.unmount();
    region.remove();
  });

  it("사라지는 중인 스낵바는 세지 않는다", () => {
    const region = snackbar("closed");
    const h = hook();
    place(button, 540, 40);
    press("Tab");
    expect(scroll).toBe(580 - FLOOR);
    h.unmount();
    region.remove();
  });

  it("초점이 온 뒤에 뜬 스낵바 때문에는 움직이지 않는다", () => {
    const h = hook();
    place(button, 516, 40);
    press("Tab");
    const region = snackbar("open");
    vi.advanceTimersByTime(500);
    expect(scroll).toBe(0);
    h.unmount();
    region.remove();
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
