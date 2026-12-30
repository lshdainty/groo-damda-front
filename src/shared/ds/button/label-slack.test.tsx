// 줄을 바꾼 라벨 옆 아이콘 — 남는 폭 재기(label-slack.ts). jsdom 은 레이아웃이 없어 칸 폭 · 줄 폭 · 줄 높이를 흉내 낸다.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Button } from "./button";

// 흉내 낸 자리 — 글자 하나 = font px, 줄 높이 = font × 1.4, 버튼 안 폭 = room
let room = 0;
let font = 10;
let rangeReads = 0;
let callbacks: { cb: ResizeObserverCallback; targets: Set<Element> }[] = [];

function linesOf(text: string): string[] {
  const out: string[] = [];
  for (const word of text.split(" ")) {
    const last = out[out.length - 1];
    if (last !== undefined && (last.length + 1 + word.length) * font <= room)
      out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  return out;
}
const widthOf = (el: Element) => {
  const n = linesOf(el.textContent ?? "").length;
  return n > 1 ? room : (el.textContent ?? "").length * font;
};

class FakeResizeObserver {
  private entry: { cb: ResizeObserverCallback; targets: Set<Element> };
  constructor(cb: ResizeObserverCallback) {
    this.entry = { cb, targets: new Set() };
    callbacks.push(this.entry);
  }
  observe(el: Element) {
    this.entry.targets.add(el);
  }
  unobserve(el: Element) {
    this.entry.targets.delete(el);
  }
  disconnect() {
    this.entry.targets.clear();
  }
}

// 자리가 정해진 뒤 브라우저가 부르는 것
function settle() {
  for (const { cb, targets } of callbacks)
    if (targets.size > 0)
      cb(
        [...targets].map((target) => ({ target }) as ResizeObserverEntry),
        {} as ResizeObserver,
      );
}
const watchedCount = () => callbacks.reduce((n, c) => n + c.targets.size, 0);

let container: HTMLDivElement;
let root: Root;
let ButtonUnderTest: typeof Button;

beforeEach(async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  room = 200;
  font = 10;
  rangeReads = 0;
  callbacks = [];
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  vi.resetModules();
  ButtonUnderTest = (await import("./button")).Button;
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(
    function (this: HTMLElement) {
      return linesOf(this.textContent ?? "").length * font * 1.4;
    },
  );
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(
    function (this: HTMLElement) {
      return widthOf(this);
    },
  );
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      return { width: widthOf(this) } as DOMRect;
    },
  );
  vi.spyOn(window, "getComputedStyle").mockImplementation(
    () => ({ lineHeight: `${font * 1.4}px` }) as CSSStyleDeclaration,
  );
  Range.prototype.getClientRects = function (this: Range) {
    rangeReads++;
    return linesOf(this.toString()).map((l) => ({
      width: l.length * font,
    })) as unknown as DOMRectList;
  };
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  delete (Range.prototype as Partial<Range>).getClientRects;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function draw(node: ReactNode) {
  act(() => root.render(node));
  settle();
  return container.querySelector<HTMLElement>("button, a")!;
}
const slack = (el: HTMLElement) => el.style.getPropertyValue("--label-slack");
const icon = <svg viewBox="0 0 24 24" />;

describe("줄을 바꾼 라벨 옆 아이콘", () => {
  it("한 줄이면 줄 폭을 재지 않는다", () => {
    const btn = draw(
      <ButtonUnderTest>{icon}Observation report</ButtonUnderTest>,
    );
    expect(slack(btn)).toBe("");
    expect(rangeReads).toBe(0);
  });

  it("줄을 바꾸면 칸에서 가장 긴 줄을 뺀 폭을 넘기고, 다시 넓어지면 한 줄로 돌아오며 지운다", () => {
    const btn = draw(
      <ButtonUnderTest>{icon}Observation report</ButtonUnderTest>,
    );
    room = 150;
    settle();
    expect(slack(btn)).toBe("40.00px"); // 150 − "Observation" 110
    expect(btn.style.getPropertyValue("--label-lines")).toBe("2");
    // 글 칸의 폭은 묶지 않는다 — 묶으면 다시 넓어져도 한 줄로 돌아오지 못한다
    const label = btn.querySelector<HTMLElement>("[data-slot=button-label]")!;
    expect(label.getAttribute("style")).toBeNull();
    room = 120;
    settle();
    expect(slack(btn)).toBe("10.00px");
    room = 200;
    settle();
    expect(slack(btn)).toBe("");
    expect(btn.style.getPropertyValue("--label-lines")).toBe("");
  });

  it("글자 크기가 바뀌면 다시 잰다", () => {
    const btn = draw(
      <ButtonUnderTest>{icon}Observation report</ButtonUnderTest>,
    );
    font = 15;
    settle();
    expect(slack(btn)).toBe("35.00px"); // 200 − 165
    font = 10;
    settle();
    expect(slack(btn)).toBe("");
  });

  it("칸의 크기가 그대로인 채 라벨만 바뀌어도 새로 지켜봐 다시 잰다", () => {
    room = 150;
    draw(<ButtonUnderTest>{icon}Observation report</ButtonUnderTest>);
    const observe = vi.spyOn(FakeResizeObserver.prototype, "observe");
    const btn = draw(
      <ButtonUnderTest>{icon}Statistics overview</ButtonUnderTest>,
    );
    expect(observe).toHaveBeenCalledTimes(1);
    expect(slack(btn)).toBe("50.00px"); // 150 − "Statistics" 100
  });

  it("글꼴이 늦게 오면 그 글의 글꼴을 기다렸다가 한 번 더 잰다 — 칸의 크기는 그대로라 지켜보기가 부르지 않는다", async () => {
    room = 150;
    let arrive = () => {};
    const load = vi.fn(() => new Promise<void>((r) => (arrive = r)));
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: { status: "loading", load },
    });
    try {
      const btn = draw(
        <ButtonUnderTest>{icon}Observation report</ButtonUnderTest>,
      );
      expect(slack(btn)).toBe("40.00px");
      font = 9; // 온 글꼴이 더 좁다 — "Observation" 99, 줄 나눔은 같다
      room = 140;
      arrive();
      await Promise.resolve();
      await Promise.resolve();
      expect(slack(btn)).toBe("41.00px");
      expect(load).toHaveBeenCalledTimes(1);
    } finally {
      Reflect.deleteProperty(document, "fonts");
    }
  });

  it("아이콘이 없는 버튼 · 날짜 기간(singleLine) · 아이콘만 있는 버튼은 지켜보지 않는다", () => {
    draw(
      <div>
        <ButtonUnderTest>Observation report</ButtonUnderTest>
        <ButtonUnderTest singleLine>
          {icon}25. 11. 10.~26. 11. 10.
        </ButtonUnderTest>
        <ButtonUnderTest layout="iconOnly">{icon}</ButtonUnderTest>
      </div>,
    );
    expect(watchedCount()).toBe(0);
  });

  it("링크로 그린 버튼도 같고, 사라지면 지켜보기를 그만둔다", () => {
    room = 150;
    const link = draw(
      <ButtonUnderTest asChild>
        <a href="#x">{icon}Observation report</a>
      </ButtonUnderTest>,
    );
    expect(link.tagName).toBe("A");
    expect(slack(link)).toBe("40.00px");
    draw(<p />);
    expect(watchedCount()).toBe(0);
  });
});
