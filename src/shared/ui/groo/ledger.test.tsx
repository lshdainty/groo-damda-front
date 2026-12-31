// 공용 원장 부품(가계부 · 할 일 · 검색이 함께 쓴다) — ds 값: 머리는 Scroll Auto Hide, 오는 날은 불투명도 없이 색, 날짜 머리는 h2.
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LedgerCell,
  LedgerCellNum,
  LedgerDivider,
  LedgerDayDate,
  LedgerDayGroup,
  LedgerDayHead,
  LedgerDaySum,
  LedgerExpand,
  LedgerBar,
  LedgerHead,
  LedgerKeep,
  LedgerList,
  LedgerMonthNav,
  LedgerShell,
  LedgerNavBtn,
  LedgerPin,
  LedgerSumBtn,
  LedgerTotal,
} from "./ledger";
import { useLedgerScroll } from "./use-ledger-scroll";
import { SCROLL_AUTO_HIDE_SYNC_EVENT } from "@/shared/ds/scroll-auto-hide";
import { Skeleton } from "@/shared/ds/skeleton";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  // 768 이상(데스크톱 폭) — 셸 스크롤 주체가 main 이다(폰이면 문서)
  window.matchMedia = ((query: string) => ({
    matches: query.includes("min-width"),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const render = (node: React.ReactNode) => act(() => root.render(node));

describe("원장 머리 — Scroll Auto Hide (할 일 원장도 같은 부품)", () => {
  it("머리는 sticky · bg-layer-default 의 Scroll Auto Hide 이고 옛 접힘이 없다", () => {
    render(
      <LedgerPin>
        <LedgerNavBtn aria-label="이전 달">‹</LedgerNavBtn>
      </LedgerPin>,
    );
    const pin = container.querySelector("[data-scroll-auto-hide]")!;
    expect(pin.className).toContain("sticky");
    expect(pin.className).toContain("bg-bg-layer-default");
    expect(container.querySelector("[data-ledger-collapse]")).toBeNull();
  });

  it("단추 셋: 월 이동 = ghost medium iconOnly, 토글 = small neutralOutline, 펼침 = aria-expanded", () => {
    render(
      <>
        <LedgerNavBtn aria-label="이전 달">‹</LedgerNavBtn>
        <LedgerSumBtn aria-expanded={false}>소비 요약</LedgerSumBtn>
        <LedgerExpand aria-label="월 달력" expanded />
      </>,
    );
    const nav = container.querySelector<HTMLElement>('[aria-label="이전 달"]')!;
    expect(nav.className).toContain("min-h-[40px]");
    expect(nav.className).toContain("w-[40px]");
    const sum = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent === "소비 요약",
    )!;
    expect(sum.className).toContain("min-h-[36px]");
    expect(sum.className).toContain(
      "shadow-[inset_0_0_0_1px_var(--color-stroke-neutral-weak)]",
    );
    expect(
      container
        .querySelector('[aria-label="월 달력"]')
        ?.getAttribute("aria-expanded"),
    ).toBe("true");
  });
});

describe("날 숫자 · 날짜 머리", () => {
  it("오는 날은 fg-neutral-subtle(불투명도 0), 일 · 토는 critical · brand, 고른 날은 짙은 원(브랜드 채움 아님), 오늘은 옅은 원 + 700", () => {
    render(
      <>
        <LedgerCellNum future>1</LedgerCellNum>
        <LedgerCellNum dow={0}>2</LedgerCellNum>
        <LedgerCellNum dow={6}>3</LedgerCellNum>
        <LedgerCellNum selected>4</LedgerCellNum>
        <LedgerCellNum today>5</LedgerCellNum>
        <LedgerCellNum today selected>
          6
        </LedgerCellNum>
      </>,
    );
    const [future, sun, sat, sel, today, todaySel] = Array.from(
      container.querySelectorAll("span"),
    );
    expect(future!.className).toContain("text-fg-neutral-subtle");
    expect(future!.className).not.toContain("opacity");
    expect(sun!.className).toContain("text-fg-critical");
    expect(sat!.className).toContain("text-fg-brand");
    expect(sel!.className).toContain("bg-bg-neutral-inverted");
    expect(sel!.className).toContain("text-fg-neutral-inverted");
    expect(sel!.className).not.toContain("bg-bg-brand-solid");
    expect(today!.className).toContain("bg-bg-neutral-weak");
    expect(today!.className).toContain("font-bold");
    // 고름이 이긴다 — 오늘을 고르면 짙은 원, 굵기(700)는 남는다
    expect(todaySel!.className).toContain("bg-bg-neutral-inverted");
    expect(todaySel!.className).not.toContain("bg-bg-neutral-weak");
    expect(todaySel!.className).toContain("font-bold");
  });

  it("날짜 머리는 List Header(t4 · 500) 안 h2 — 합계는 h2 밖, 오늘 · 어제는 h2 안에 붙는다", () => {
    render(
      <LedgerDayGroup day="2026-10-15">
        <LedgerDayHead>
          <LedgerDayDate relative="오늘">26. 10. 15(목)</LedgerDayDate>
          <LedgerDaySum>12,000원</LedgerDaySum>
        </LedgerDayHead>
      </LedgerDayGroup>,
    );
    const head = container.querySelector("[data-slot=list-header]")!;
    expect(head.className).toContain("text-t4");
    expect(head.className).toContain("font-medium");
    expect(head.className).toContain("px-0");
    // 색 · 글꼴은 부품(List Header)이 물려준다 — 제목 글에 손 클래스가 없다
    expect(head.querySelector("h2")?.getAttribute("class")).toBeNull();
    expect(head.querySelector("h2")?.textContent).toContain("오늘");
    expect(head.querySelector("h2")?.textContent).not.toContain("12,000");
    expect(container.querySelector("[data-ledger-day]")).not.toBeNull();
  });

  it("임시 gutter 인자를 켜면 머리가 제 좌우 24 를 갖는다(px-0 이 빠진다)", () => {
    render(<LedgerDayHead gutter>x</LedgerDayHead>);
    expect(
      container.querySelector("[data-slot=list-header]")!.className,
    ).not.toContain("px-0");
  });
});

/**
 * 머리 단추 자리 — 금액이 먼저(groo-design #265 card.md "금액 옆 동작은 금액이 먼저입니다"): 금액 한 줄 폭 + 사이 12 + 단추 폭 ≤ 머리 폭이면
 * 옆, 넘으면 금액 아래 줄 오른쪽 끝. jsdom 은 레이아웃이 없어 글 폭을 어림한다 — 금액(t9 24, rem)은 한 줄로 잴 때(nowrap)만 글 폭,
 * 단추(t4 14, rem)는 글 폭 + 좌우 28. 둘 다 글자 배율을 따른다. 머리 폭은 폰 콘텐츠 폭(360 − 48 = 312) 또는 좁은 폭.
 */
describe("머리 단추 자리 — 금액이 먼저", () => {
  let scale = 1;
  let headWidth = 312;
  let resize: (() => void)[] = [];
  const glyphs = (s: string, px: number) =>
    [...s].reduce(
      (w, c) => w + (/[\d,]/.test(c) ? 0.6 : c > "ᄀ" ? 1 : 0.6),
      0,
    ) *
    px *
    scale;
  beforeEach(() => {
    scale = 1;
    headWidth = 312;
    resize = [];
    globalThis.ResizeObserver = class {
      constructor(cb: () => void) {
        resize.push(cb);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    } as never;
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(
      function (this: HTMLElement) {
        return this.dataset.slot === "ledger-head" ? headWidth : 0;
      },
    );
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        const el = this as HTMLElement;
        const text = el.textContent ?? "";
        let width = 0;
        // 한 줄로 잴 때(nowrap)만 내용 폭 — 글 폭과 안의 스켈레톤(폭 고정 w-[Npx], 글자 배율을 따르지 않는다) 가운데 넓은 쪽
        const oneLine = () =>
          Math.max(
            glyphs(text, 24),
            ...[el, ...el.querySelectorAll("[data-slot=skeleton]")].map(
              (s) =>
                Number(
                  /w-\[(\d+)px\]/.exec(s.getAttribute("class") ?? "")?.[1],
                ) || 0,
            ),
          );
        if (el.hasAttribute("data-amount-row-amount"))
          width = el.style.whiteSpace === "nowrap" ? oneLine() : 0;
        else if (el.tagName === "BUTTON") width = glyphs(text, 14) + 28;
        // 줄의 직접 자식(왼쪽 묶음)은 flex-1(기준 0%) — flex 를 끄지 않으면 width: max-content 가 먹지 않아 내용 폭이 나오지 않는다
        else if (el.style.whiteSpace === "nowrap")
          width = el.style.flexBasis === "auto" ? oneLine() : 0;
        return {
          width,
          height: 0,
          top: 0,
          left: 0,
          right: width,
          bottom: 0,
          x: 0,
          y: 0,
          toJSON() {},
        } as DOMRect;
      },
    );
  });
  afterEach(() => vi.restoreAllMocks());

  const head = () =>
    render(
      <LedgerHead>
        <div>
          <LedgerTotal>1,234,567원</LedgerTotal>
        </div>
        <LedgerSumBtn>소비 요약</LedgerSumBtn>
      </LedgerHead>,
    );
  const el = () =>
    container.querySelector<HTMLElement>("[data-slot=ledger-head]")!;
  const stacked = () => el().hasAttribute("data-stacked");

  it("100% · 폰 폭 312 — 금액 한 줄(≈ 159) + 12 + 단추(≈ 98)가 들어가 단추는 금액 옆, 줄을 감지 않는다", () => {
    head();
    expect(stacked()).toBe(false);
    expect(el().className).toContain("flex-nowrap");
    expect(el().className).toContain("[&>:first-child]:flex-1");
  });

  it("좁은 폭(240) · 100% — 금액 한 줄 + 사이 + 단추가 넘쳐 단추를 금액 아래 줄 오른쪽 끝으로(금액은 한 줄 전체 폭)", () => {
    headWidth = 240;
    head();
    expect(stacked()).toBe(true);
    expect(el().className).toContain("flex-wrap");
    expect(el().className).toContain("[&>:first-child]:basis-full");
    expect(container.querySelector("button")!.className).toContain("ml-auto");
  });

  it("처음부터 300% — 단추는 아래, 금액은 한 줄(≈ 476 > 312 라 쉼표 뒤 줄바꿈만 남는다)", () => {
    scale = 3;
    head();
    expect(stacked()).toBe(true);
  });

  it("뜬 뒤 100% → 300% → 100% — 글자 크기가 바뀌면 다시 판정한다", () => {
    head();
    expect(stacked()).toBe(false);
    scale = 3;
    act(() => resize.forEach((cb) => cb()));
    expect(stacked()).toBe(true);
    scale = 1;
    act(() => resize.forEach((cb) => cb()));
    expect(stacked()).toBe(false);
  });

  /**
   * 기다리는 중(QA 2026-11-19, 가계부 폰 첫 기다림 300%) — 금액 글이 없어 판정이 걸리지 않으면 왼쪽 묶음(min-w-0 · flex-1)이 0 폭으로 줄고
   * 폭 고정 스켈레톤(160)이 단추와 겹쳤다(스켈레톤 24~184 · 단추 36~400). 금액 자리 스켈레톤은 금액 표지 안에 두어 실제 금액과 같이 판정한다
   */
  const loadingHead = (marked: boolean) => {
    const amount = <Skeleton text="t9" className="w-[160px]" />;
    render(
      <LedgerHead>
        <div className="min-w-0 flex-auto">
          {marked ? <LedgerTotal>{amount}</LedgerTotal> : amount}
          <Skeleton text="t4" className="mt-x1_5 w-[208px] max-w-full" />
        </div>
        <LedgerSumBtn disabled>Spending summary</LedgerSumBtn>
      </LedgerHead>,
    );
  };

  it("기다리는 중 · 금액 표지 안 스켈레톤 — 그 폭(160)으로 판정: 412 폰(머리 364) 100% 는 옆(160 + 12 + 단추 ≈ 162 ≤ 364), 300% 는 아래", () => {
    headWidth = 364;
    loadingHead(true);
    expect(stacked()).toBe(false);
    scale = 3;
    act(() => resize.forEach((cb) => cb()));
    expect(stacked()).toBe(true);
  });

  it("기다리는 중 · 금액 표지가 없어도 왼쪽 묶음을 0 폭으로 줄이지 않는다 — 왼쪽 묶음 한 줄 폭(가장 넓은 208)으로 판정한다", () => {
    // 412 폰(머리 364) · 100% — 208 + 12 + 단추 ≈ 162 > 364 라 아래. 0 으로 재면(표지 없음 · flex-1 기준 0%) 옆에 두어 겹친다
    headWidth = 364;
    loadingHead(false);
    expect(stacked()).toBe(true);
    expect(el().className).toContain("[&>:first-child]:basis-full");
    scale = 3;
    act(() => resize.forEach((cb) => cb()));
    expect(stacked()).toBe(true);
  });

  it("반 폭 규칙(카드 머리 제목 줄 전용)을 쓰지 않는다 — 왼쪽 묶음을 절반으로 잡지 않는다", () => {
    head();
    expect(el().className).not.toContain("50%");
  });
});

describe("월 줄 끝 아이콘 단추", () => {
  it("마지막 단추는 오른쪽으로 11 번져 아이콘(18)이 화면 여백 24 선에 닿는다(앱 _bleedEnd)", () => {
    render(
      <LedgerMonthNav>
        <LedgerNavBtn aria-label="필터">f</LedgerNavBtn>
        <LedgerNavBtn aria-label="추가">+</LedgerNavBtn>
      </LedgerMonthNav>,
    );
    expect(container.firstElementChild!.className).toContain(
      "[&>button:last-child]:-mr-[11px]",
    );
  });

  it("단추는 줄지 않고 달 글 첫 줄 옆에 선다 — 달 글이 줄을 바꿔도 가운데로 내려가지 않는다(date-picker.md 글자 크기 설정)", () => {
    render(
      <LedgerMonthNav>
        <LedgerNavBtn aria-label="추가">+</LedgerNavBtn>
      </LedgerMonthNav>,
    );
    expect(container.firstElementChild!.className).toContain("items-start");
    const btn = container.querySelector("button")!;
    expect(btn.className).toContain("shrink-0");
    expect(btn.className).toContain(
      "mt-[calc((max(44px,var(--text-t6--line-height))-40px)/2)]",
    );
  });
});

describe("칸 · 선", () => {
  it("스켈레톤용 empty 칸도 안의 날 숫자를 그린다 — 눌리는 칸이 아니라 div 다", () => {
    render(
      <LedgerCell empty>
        <LedgerCellNum>18</LedgerCellNum>
      </LedgerCell>,
    );
    expect(container.textContent).toBe("18");
    expect(container.querySelector("button")).toBeNull();
  });

  it("머리 아래 선은 ds Divider 한 줄이다 — 풀블리드, inset 이면 들이지 않는다", () => {
    render(
      <>
        <LedgerDivider />
        <LedgerDivider inset />
      </>,
    );
    const lines = container.querySelectorAll("div");
    expect(lines[0]!.className).toContain("-mx-global-gutter");
    // 부모 폭 + 양쪽 24 — w-full 만 두면 왼쪽만 나가고 오른쪽 24 가 모자라다
    expect(lines[0]!.className).toContain(
      "w-[calc(100%+2*var(--spacing-global-gutter))]",
    );
    expect(lines[0]!.className).toContain("bg-stroke-neutral-subtle");
    expect(lines[1]!.className).not.toContain("-mx-global-gutter");
  });
});

describe("원장 머리 — 달 이동 줄 · 주 달력은 남고 총액만 숨는다", () => {
  function Harness({ days }: { days: string[] }) {
    const { rootRef, pinRef, selected } = useLedgerScroll({
      initialSelected: days[0] ?? null,
    });
    return (
      <div className="overflow-y-auto" data-testid="scroll">
        <LedgerShell ref={rootRef}>
          <LedgerBar top={56}>
            <LedgerMonthNav>
              <LedgerNavBtn aria-label="필터">f</LedgerNavBtn>
            </LedgerMonthNav>
          </LedgerBar>
          <LedgerPin ref={pinRef} top={56}>
            <LedgerHead>
              <div>총액</div>
              <LedgerSumBtn>소비 요약</LedgerSumBtn>
            </LedgerHead>
            <LedgerKeep>
              <output data-testid="sel">{selected}</output>
              <LedgerExpand aria-label="월 달력" />
              <LedgerDivider />
            </LedgerKeep>
          </LedgerPin>
          <LedgerList>
            {days.map((d) => (
              <LedgerDayGroup key={d} day={d}>
                {d}
              </LedgerDayGroup>
            ))}
          </LedgerList>
        </LedgerShell>
      </div>
    );
  }

  it("달 이동 줄은 Pin 밖의 sticky(z-3) 이고, 주 달력 · 꺾쇠는 Pin 안 Keep 에, 총액 · 요약 단추는 Keep 위(숨는 부분)에 있다", () => {
    render(<Harness days={["2026-10-29"]} />);
    const bar = container.querySelector<HTMLElement>("[data-ledger-bar]")!;
    const pin = container.querySelector<HTMLElement>(
      "[data-scroll-auto-hide]",
    )!;
    const keep = pin.querySelector<HTMLElement>("[data-ledger-keep]")!;
    expect(bar.className.split(" ")).toEqual(
      expect.arrayContaining(["sticky", "z-3", "bg-bg-layer-default"]),
    );
    expect(bar.style.top).toBe("56px");
    expect(pin.contains(bar)).toBe(false);
    // Pin 은 상단 바 + 달 줄 높이 아래에 붙는다
    expect(pin.style.top).toBe("calc(56px + var(--ledger-bar-h, 0px))");
    expect(keep.querySelector('[aria-label="월 달력"]')).not.toBeNull();
    const sum = Array.from(pin.querySelectorAll("button")).find(
      (b) => b.textContent === "소비 요약",
    )!;
    expect(keep.contains(sum)).toBe(false);
    // 달 줄 높이를 셸에 적는다(jsdom 은 높이 0)
    expect(bar.parentElement!.style.getPropertyValue("--ledger-bar-h")).toBe(
      "0px",
    );
  });

  it("목록을 내리면 고른 날이 Pin 아래 맨 위 날짜 묶음을 따라간다(스크롤 스파이)", () => {
    const days = ["2026-10-29", "2026-10-27", "2026-10-21", "2026-10-15"];
    render(<Harness days={days} />);
    const scroll = container.querySelector<HTMLElement>(
      "[data-testid=scroll]",
    )!;
    const pin = container.querySelector<HTMLElement>(
      "[data-scroll-auto-hide]",
    )!;
    const groups = Array.from(
      container.querySelectorAll<HTMLElement>("[data-ledger-day]"),
    );
    // 남는 머리(달 줄 + 주 달력)의 아래 끝 200 — 묶음 윗변을 스크롤 거리만큼 올린다
    pin.getBoundingClientRect = () => ({ bottom: 200 }) as DOMRect;
    let offset = 0;
    groups.forEach((g, i) => {
      g.getBoundingClientRect = () =>
        ({ top: 240 + i * 300 - offset }) as DOMRect;
    });
    const sel = () => container.querySelector("[data-testid=sel]")!.textContent;
    const scrollBy = (y: number) => {
      offset = y;
      act(() => {
        scroll.dispatchEvent(new Event("scroll"));
      });
    };
    expect(sel()).toBe("2026-10-29");
    scrollBy(320); // 둘째 묶음 윗변 220 ≤ 200 + 28
    expect(sel()).toBe("2026-10-27");
    scrollBy(900); // 넷째 묶음 윗변 240
    expect(sel()).toBe("2026-10-21");
    scrollBy(1000);
    expect(sel()).toBe("2026-10-15");
    scrollBy(0);
    expect(sel()).toBe("2026-10-29");
  });

  it("짧은 목록 — 숨는 부분은 높이를 접지 않고(transform 만) 남는 부분도 그대로라 스크롤 끝이 줄지 않는다(깜빡임 없음)", () => {
    render(<Harness days={["2026-10-29"]} />);
    const scroll = container.querySelector<HTMLElement>(
      "[data-testid=scroll]",
    )!;
    const pin = container.querySelector<HTMLElement>(
      "[data-scroll-auto-hide]",
    )!;
    act(() => {
      scroll.dispatchEvent(new Event("scroll"));
    });
    expect(pin.style.height).toBe("");
    expect(pin.style.maxHeight).toBe("");
    expect(container.querySelector("[data-ledger-collapse]")).toBeNull();
    expect(pin.querySelector("[data-ledger-keep]")).not.toBeNull();
    expect(pin.textContent).toContain("총액");
  });
});

describe("펼친 월 달력 — 펼친 채 내리기 시작하면 고른 날이 든 주로 접는다", () => {
  function Harness() {
    const [expanded, setExpanded] = React.useState(true);
    const { rootRef, pinRef, selected } = useLedgerScroll({
      initialSelected: "2026-10-22",
      expanded,
      onCollapse: () => setExpanded(false),
    });
    return (
      <div className="overflow-y-auto" data-testid="scroll">
        <LedgerShell ref={rootRef}>
          <LedgerPin ref={pinRef}>
            <LedgerKeep>
              <output data-testid="sel">{selected}</output>
              <LedgerExpand
                aria-label="월 달력"
                expanded={expanded}
                onClick={() => setExpanded((v) => !v)}
              />
            </LedgerKeep>
          </LedgerPin>
          <LedgerList>
            {["2026-10-29", "2026-10-22"].map((d) => (
              <LedgerDayGroup key={d} day={d}>
                {d}
              </LedgerDayGroup>
            ))}
          </LedgerList>
        </LedgerShell>
      </div>
    );
  }

  function setup() {
    render(<Harness />);
    const scroll = container.querySelector<HTMLElement>(
      "[data-testid=scroll]",
    )!;
    let top = 0;
    Object.defineProperty(scroll, "scrollTop", {
      configurable: true,
      get: () => top,
      set: (v: number) => {
        top = v;
      },
    });
    // 스파이가 22 를 그대로 고르게 — 22 묶음 윗변이 머리 아래 선 안
    const pin = container.querySelector<HTMLElement>(
      "[data-scroll-auto-hide]",
    )!;
    pin.getBoundingClientRect = () => ({ bottom: 400 }) as DOMRect;
    const groups = container.querySelectorAll<HTMLElement>("[data-ledger-day]");
    groups[0]!.getBoundingClientRect = () =>
      ({ top: 100, bottom: 380 }) as DOMRect;
    groups[1]!.getBoundingClientRect = () =>
      ({ top: 380, bottom: 700 }) as DOMRect;
    const scrollTo = (y: number) => {
      top = y;
      act(() => {
        scroll.dispatchEvent(new Event("scroll"));
      });
    };
    const expanded = () =>
      container
        .querySelector('[aria-label="월 달력"]')!
        .getAttribute("aria-expanded");
    const sel = () => container.querySelector("[data-testid=sel]")!.textContent;
    return { scrollTo, expanded, sel };
  }

  it("맨 위(0)에서는 펼친 채로 있고, 20 미만 내림은 접지 않는다", () => {
    const { scrollTo, expanded } = setup();
    expect(expanded()).toBe("true");
    scrollTo(0);
    expect(expanded()).toBe("true");
    scrollTo(19);
    expect(expanded()).toBe("true");
  });

  it("20 이상 내리면 접히고(꺾쇠 ∨) 고른 날은 그대로다", () => {
    const { scrollTo, expanded, sel } = setup();
    scrollTo(10);
    scrollTo(30);
    expect(expanded()).toBe("false");
    expect(sel()).toBe("2026-10-22");
  });

  it("접은 뒤 맨 위 묶음의 화면 y 가 바뀌었으면 그만큼 scrollTop 을 당기고, 머리 숨김에 sync 를 알린다", () => {
    const { scrollTo, expanded } = setup();
    const scroll = container.querySelector<HTMLElement>(
      "[data-testid=scroll]",
    )!;
    const groups = container.querySelectorAll<HTMLElement>("[data-ledger-day]");
    // 접히면 달력이 268 줄어 묶음이 268 위로 간다 — 펼침 여부로 rect 를 바꾼다
    const isOpen = () => expanded() === "true";
    groups[0]!.getBoundingClientRect = () =>
      ({ top: isOpen() ? 100 : -168, bottom: isOpen() ? 420 : 152 }) as DOMRect;
    let synced = 0;
    scroll.addEventListener(SCROLL_AUTO_HIDE_SYNC_EVENT, () => synced++);
    scrollTo(300);
    expect(expanded()).toBe("false");
    expect(scroll.scrollTop).toBe(300 - 268);
    expect(synced).toBe(1);
  });

  it("위로 올렸다가 다시 내리면 가장 위로 간 자리부터 20 을 센다", () => {
    const { scrollTo, expanded } = setup();
    scrollTo(500);
    act(() => {
      container.querySelector<HTMLElement>('[aria-label="월 달력"]')!.click();
    });
    expect(expanded()).toBe("true");
    scrollTo(450);
    scrollTo(465);
    expect(expanded()).toBe("true");
    scrollTo(470);
    expect(expanded()).toBe("false");
  });
});

describe("날 누름 이동 — 묶음 윗변이 고정 덩어리 아래 끝에 딱 붙는다(틈 0)", () => {
  type Api = {
    scrollToDay: (ds: string) => void;
    setSelected: (ds: string) => void;
  };
  function Harness({ onApi }: { onApi: (api: Api) => void }) {
    const { rootRef, pinRef, selected, setSelected, scrollToDay } =
      useLedgerScroll({ initialSelected: "2026-10-22" });
    React.useEffect(() => {
      onApi({ scrollToDay, setSelected });
    });
    return (
      <div className="overflow-y-auto" data-testid="scroll">
        <LedgerShell ref={rootRef}>
          <LedgerPin ref={pinRef}>
            <LedgerHead>총액</LedgerHead>
            <LedgerKeep>
              <output data-testid="sel">{selected}</output>
            </LedgerKeep>
          </LedgerPin>
          <LedgerList>
            {["2026-10-29", "2026-10-22"].map((d) => (
              <LedgerDayGroup key={d} day={d}>
                {d}
              </LedgerDayGroup>
            ))}
          </LedgerList>
        </LedgerShell>
      </div>
    );
  }

  // 머리: sticky top 0 · 높이 215 · 숨는 높이(Keep 윗변) 65 — 남는 덩어리 150. 상자 맨 위 0.
  function setup(scrollTop: number) {
    let api!: Api;
    render(<Harness onApi={(a) => (api = a)} />);
    const scroll = container.querySelector<HTMLElement>(
      "[data-testid=scroll]",
    )!;
    const pin = container.querySelector<HTMLElement>(
      "[data-scroll-auto-hide]",
    )!;
    const keep = pin.querySelector<HTMLElement>("[data-ledger-keep]")!;
    let top = scrollTop;
    const calls: number[] = [];
    Object.defineProperty(scroll, "scrollTop", {
      configurable: true,
      get: () => top,
      set: (v: number) => {
        top = v;
      },
    });
    scroll.scrollTo = ((o: ScrollToOptions) => {
      calls.push(o.top ?? 0);
      top = Math.max(0, o.top ?? 0);
    }) as typeof scroll.scrollTo;
    scroll.getBoundingClientRect = () => ({ top: 0 }) as DOMRect;
    Object.defineProperty(pin, "offsetHeight", { value: 215 });
    Object.defineProperty(keep, "offsetTop", { value: 65 });
    const groups = container.querySelectorAll<HTMLElement>("[data-ledger-day]");
    // 내용 안 위치: 29 = 215, 22 = 1215 — 화면 y = 내용 위치 − scrollTop
    const at = [215, 1215];
    groups.forEach((g, i) => {
      g.getBoundingClientRect = () =>
        ({ top: at[i]! - top, bottom: at[i]! - top + 900 }) as DOMRect;
    });
    pin.getBoundingClientRect = () =>
      ({ bottom: top > 0 ? 150 : 215 }) as DOMRect;
    const sel = () => container.querySelector("[data-testid=sel]")!.textContent;
    const fire = () =>
      act(() => {
        scroll.dispatchEvent(new Event("scroll"));
      });
    return { api: () => api, calls, sel, fire, scrollTop: () => top };
  }

  it("내려갈 때 — 남는 덩어리(150) 아래 끝에 틈 없이", () => {
    const { api, calls } = setup(0);
    act(() => api().scrollToDay("2026-10-22"));
    // 1215 − (215 − 65) = 1065 → 화면 y 1215 − 1065 = 150 = 덩어리 아래 끝
    expect(calls).toEqual([1065]);
  });

  it("올라갈 때 — 머리 전체(215) 아래 끝에 틈 없이, 맨 위를 넘으면 0", () => {
    const { api, calls } = setup(2000);
    act(() => api().scrollToDay("2026-10-22"));
    expect(calls).toEqual([1215 - 215]);
    act(() => api().scrollToDay("2026-10-29"));
    expect(calls[1]).toBe(0);
  });

  it("스크롤 0 에서도 고른 날이 맞다 — 맨 위 묶음(29)이 머리 아래 끝에 붙어 스파이 기준선(+28) 안", () => {
    const { api, sel, fire, scrollTop } = setup(1065);
    fire();
    expect(sel()).toBe("2026-10-22");
    act(() => {
      api().setSelected("2026-10-29");
      api().scrollToDay("2026-10-29");
    });
    expect(scrollTop()).toBe(0);
    fire();
    expect(sel()).toBe("2026-10-29");
  });
});
