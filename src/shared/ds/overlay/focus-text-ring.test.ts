// 단추가 아닌 글의 초점 링 — 글을 감싼 만큼(디자인시스템 판정). 카드 결제의 이름 글은 상자가 화면 폭 · 위 여백까지 품고 있어, 상자에
// 그린 링이 375 에서 좌우가 잘린 가로줄 둘로 보였다
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { focusWithin } from "./overlay-utils";

const rect = (left: number, top: number, width: number, height: number) =>
  ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  }) as DOMRect;

const proto = Range.prototype as { getBoundingClientRect?: () => DOMRect };
const original = proto.getBoundingClientRect;
let resized: (() => void)[] = [];
let textWidth = 96;

beforeEach(() => {
  textWidth = 96;
  resized = [];
  proto.getBoundingClientRect = () => rect(24, 12, textWidth, 18);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private fn: () => void) {}
      observe() {
        resized.push(this.fn);
      }
      disconnect() {
        resized = resized.filter((f) => f !== this.fn);
      }
    },
  );
});
afterEach(() => {
  document.body.innerHTML = "";
  proto.getBoundingClientRect = original;
  vi.unstubAllGlobals();
});

const place = (html: string) => {
  document.body.innerHTML = html;
  const el = document.body.firstElementChild as HTMLElement;
  el.getBoundingClientRect = () => rect(0, 0, 375, 30);
  Object.defineProperty(el, "offsetWidth", { value: 375 });
  return el;
};
const inset = (el: HTMLElement) =>
  ["top", "right", "bottom", "left"].map((s) =>
    el.style.getPropertyValue(`--focus-text-${s}`),
  );

describe("글에 둔 초점의 링 자리", () => {
  it("화면 폭 상자 · 위 여백을 걷고 글이 놓인 자리만", () => {
    const el = place('<p style="padding:12px 24px 0">이번 달 결제 예정</p>');
    expect(focusWithin(el)).toBe(true);
    expect(el.hasAttribute("data-focus-text")).toBe(true);
    expect(inset(el)).toEqual(["12px", "255px", "0px", "24px"]);
  });

  it("글자 크기 · 폭이 바뀌면 다시 재고, 초점이 떠나면 흔적이 없다", () => {
    const el = place("<h2>미리보기</h2>");
    focusWithin(el);
    textWidth = 300;
    resized.forEach((f) => f());
    expect(inset(el)[1]).toBe("51px");
    el.blur();
    expect(el.hasAttribute("data-focus-text")).toBe(false);
    expect(inset(el)).toEqual(["", "", "", ""]);
    expect(resized).toHaveLength(0);
  });

  it("단추 · main · 화면 제목(제 링이 있다)에는 달지 않는다", () => {
    for (const html of [
      "<button>다시 시도</button>",
      "<main>내용</main>",
      "<h1 data-screen-title>자산</h1>",
      '<div data-slot="list-header">태그<button>추가</button></div>',
    ]) {
      const el = place(html);
      focusWithin(el);
      expect(document.activeElement).toBe(el);
      expect(el.hasAttribute("data-focus-text")).toBe(false);
    }
  });

  it("모양은 한 곳(index.css) — 두께 2 · 띄움 2 · 모서리 4, 키보드로 왔을 때만", () => {
    const css = readFileSync("src/index.css", "utf8").replace(/\s+/g, " ");
    const rule =
      /\[data-focus-text\] \{ @variant focus-keyboard \{ &::after \{([^}]*)\}/.exec(
        css,
      )?.[1];
    expect(rule).toContain("border-radius: var(--radius-r1)");
    expect(rule).toContain("outline: 2px solid");
    expect(rule).toContain("outline-offset: 2px");
  });
});
