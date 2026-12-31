// 차트 툴팁이 놓이는 세로 자리(디자인시스템 판정 2026-12-31 T1) — 고정된 머리 · 탭의 아랫변 ~ 메뉴 막대의 윗변, 여백 8.
import { afterEach, describe, expect, it, vi } from "vitest";

import { fitTooltipTop, tooltipRoom } from "./tooltip-room";

const box = (el: Element | null, top: number, height: number) => {
  (el as HTMLElement).getBoundingClientRect = () =>
    ({
      top,
      bottom: top + height,
      height,
      left: 0,
      right: 0,
      width: 0,
    }) as DOMRect;
};

/** 폰 셸 — 머리(56) · 가계부 탭(44, 200% 면 더 크다) · 달 이동 줄이 sticky, 메뉴 막대는 윗변 732 */
function shell({
  bar = [200, 40],
  nav = "",
}: { bar?: [number, number]; nav?: string } = {}) {
  vi.stubGlobal("innerHeight", 812);
  document.body.innerHTML = `
    <div>
      <header style="position:sticky;top:0"></header>
      <div id="tabs" style="position:sticky;top:56px"></div>
      <main><div><div id="bar" style="position:sticky;top:100px"></div><p></p>
        <section><div id="chart"></div></section></div></main>
    </div>
    <nav data-slot="bottom-navigation" ${nav}></nav>`;
  const q = (s: string) => document.querySelector(s);
  box(q("header"), 0, 56);
  box(q("#tabs"), 56, 44);
  box(q("#bar"), bar[0], bar[1]);
  box(q("nav"), 732, 66);
  return q("#chart") as HTMLElement;
}

/** 이름 줄이기 전 [full], 줄인 뒤 [short] 높이의 툴팁 */
function tip(full: number, short = full) {
  const el = document.createElement("div");
  Object.defineProperty(el, "offsetHeight", {
    get: () => (el.hasAttribute("data-one-line") ? short : full),
  });
  return el;
}

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("tooltipRoom", () => {
  it("이어 붙은 고정 줄의 아랫변 ~ 메뉴 막대의 윗변", () => {
    expect(tooltipRoom(shell())).toEqual({ top: 100, bottom: 732 });
  });

  it("달 이동 줄이 탭 아래에 붙었으면 그 아랫변부터", () => {
    expect(tooltipRoom(shell({ bar: [100, 40] })).top).toBe(140);
  });

  it.each(["inert", 'aria-hidden="true"', 'style="visibility:hidden"'])(
    "덮이거나 숨은 막대(%s)는 세지 않는다",
    (nav) => {
      expect(tooltipRoom(shell({ nav })).bottom).toBe(812);
    },
  );

  it("본문 상자가 스크롤하면(데스크톱 · 시트) 그 상자 안", () => {
    const chart = shell({ nav: "inert" });
    const main = document.querySelector("main")!;
    main.style.overflowY = "auto";
    box(main, 64, 700);
    expect(tooltipRoom(chart)).toEqual({ top: 64, bottom: 764 });
  });
});

describe("fitTooltipTop", () => {
  it("들어가는 자리는 옮기지 않는다", () => {
    expect(fitTooltipTop(tip(100), shell(), () => 300)).toBe(300);
  });

  it("아래가 모자라면 막대 위 8 로 올리고, 위가 모자라면 머리 아래 8 로 내린다", () => {
    expect(fitTooltipTop(tip(100), shell(), () => 700)).toBe(732 - 8 - 100);
    expect(fitTooltipTop(tip(100), shell(), () => 20)).toBe(108);
  });

  it("다 안 들어갈 때만 이름을 한 줄로 줄이고, 자리가 넉넉해지면 되돌린다", () => {
    const el = tip(700, 300);
    expect(fitTooltipTop(el, shell(), () => 600)).toBe(732 - 8 - 300);
    expect(el.hasAttribute("data-one-line")).toBe(true);
    vi.stubGlobal("innerHeight", 2000);
    document.querySelector("nav")!.remove();
    fitTooltipTop(el, document.querySelector("#chart")!, () => 600);
    expect(el.hasAttribute("data-one-line")).toBe(false);
  });

  it("줄여도 안 들어가면 맨 아래 금액 줄이 보이게 아래 끝에 맞춘다", () => {
    expect(fitTooltipTop(tip(900, 800), shell(), () => 200)).toBe(
      732 - 8 - 800,
    );
  });
});
