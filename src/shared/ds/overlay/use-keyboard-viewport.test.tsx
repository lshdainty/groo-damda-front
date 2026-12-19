// 키보드가 뜨면 시트 · 대화상자가 보이는 영역 밖으로 밀리는 문제(2026-11-16 QA — iPhone Safari 에서 거래 추가 시트의
// 머리 · 종류 칩 · 금액 칸이 화면 위로 나가 끌어도 돌아오지 않음, 가로 화면도 같음).
//
// iOS Safari 는 키보드가 떠도 레이아웃 뷰포트(clientHeight · dvh · fixed 의 기준)를 줄이지 않고 보이는 영역
// (visualViewport)만 줄이고, 초점 칸을 보이려고 그 영역을 아래로 민다(offsetTop). jsdom 에는 visualViewport 가
// 없어 이벤트를 받는 최소한을 심고, 그 값이 바뀔 때 표면의 bottom · top · max-height 가 따라가는지 잠근다.
import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  BottomSheet,
  BottomSheetBody,
  BottomSheetContent,
  BottomSheetFooter,
} from "@/shared/ds/bottom-sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/shared/ds/alert-dialog";
import { Dialog, DialogBody, DialogContent } from "@/shared/ds/dialog";
import { Field } from "@/shared/ds/field";
import {
  MenuSheet,
  MenuSheetContent,
  MenuSheetGroup,
  MenuSheetItem,
} from "@/shared/ds/menu-sheet";

import {
  IPHONE_SAFARI_TOOLBAR_RESERVE_PX,
  __resetSafeAreaForTest,
  keyboardToolbarReserve,
  readKeyboardViewport,
} from "./use-keyboard-viewport";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

type FakeViewport = EventTarget & {
  height: number;
  offsetTop: number;
  scale: number;
};

let container: HTMLDivElement;
let root: Root;
let vv: FakeViewport;

/**
 * 레이아웃 뷰포트 높이(layout — documentElement.clientHeight) · 보이는 영역 높이(visual) · 밀린 만큼(top) ·
 * 손가락 확대 배율(scale) · innerHeight(inner — 주지 않으면 layout 과 같다. iOS Safari 는 키보드가 뜬 채 페이지가
 * 스크롤되면 이것만 줄인다)
 */
function setViewport({
  layout = 844,
  inner = layout,
  visual,
  top = 0,
  scale = 1,
}: {
  layout?: number;
  inner?: number;
  visual: number;
  top?: number;
  scale?: number;
}) {
  Object.defineProperty(document.documentElement, "clientHeight", {
    value: layout,
    configurable: true,
  });
  Object.defineProperty(window, "innerHeight", {
    value: inner,
    configurable: true,
  });
  vv.height = visual;
  vv.offsetTop = top;
  vv.scale = scale;
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  vv = Object.assign(new EventTarget(), {
    height: 844,
    offsetTop: 0,
    scale: 1,
  });
  Object.defineProperty(window, "visualViewport", {
    value: vv,
    configurable: true,
  });
  setViewport({ visual: 844 });
  __resetSafeAreaForTest();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  document.body.removeAttribute("style");
  // 심은 clientHeight 를 걷어 다른 파일의 jsdom 기본값(0)으로 돌린다
  delete (document.documentElement as { clientHeight?: number }).clientHeight;
  vi.restoreAllMocks();
  await new Promise((r) => setTimeout(r, 100));
});

const render = (node: ReactNode) => act(() => root.render(node));
const sheet = () =>
  document.querySelector<HTMLElement>("[data-slot=bottom-sheet-content]")!;

async function fire(target: EventTarget, type: string) {
  await act(async () => {
    target.dispatchEvent(new Event(type, { bubbles: true }));
  });
}

function Sheet({
  title = "거래 추가",
  open = true,
}: {
  title?: string;
  open?: boolean;
}) {
  return (
    <BottomSheet open={open} form>
      <BottomSheetContent title={title}>
        <BottomSheetBody>
          <input aria-label="금액" inputMode="decimal" />
        </BottomSheetBody>
        <BottomSheetFooter>
          <button type="button">다음</button>
        </BottomSheetFooter>
      </BottomSheetContent>
    </BottomSheet>
  );
}

/**
 * 단추로 여는 시트 — 누르면 그때 열린 채로 붙인다(가계부 › 거래 추가와 같은 차례). `keep` 이면 시트 부품은 닫힌 채 먼저 걸려 있고
 * 누르면 연다
 */
function OpenerSheet({ keep = false }: { keep?: boolean }) {
  const [open, setOpen] = useState(false);
  const sheet = (
    <BottomSheet open={open} onOpenChange={setOpen} form>
      <BottomSheetContent title="거래 추가">
        <BottomSheetBody>
          {/* 금액 칸 자동 초점 — 칸이 표면보다 먼저 붙어(자식 먼저) 초점 이벤트가 표면이 붙기 전에 난다 */}
          <input aria-label="금액" inputMode="decimal" autoFocus />
        </BottomSheetBody>
        <BottomSheetFooter>
          <button type="button">다음</button>
        </BottomSheetFooter>
      </BottomSheetContent>
    </BottomSheet>
  );
  return (
    <>
      <button id="opener" type="button" onClick={() => setOpen(true)}>
        거래 추가
      </button>
      {keep || open ? sheet : null}
    </>
  );
}

/** 시트의 위 변 · 아래 변(레이아웃 뷰포트 기준). 내용이 상한까지 찼다고 보고 상한을 높이로 쓴다 — 가장 나쁜 값 */
function sheetEdges(el: HTMLElement) {
  const bottom =
    document.documentElement.clientHeight - parseFloat(el.style.bottom);
  return { top: bottom - parseFloat(el.style.maxHeight), bottom };
}

describe("시트 — 키보드가 뜨면 보이는 영역 안에", () => {
  it("키보드가 없으면 아무 값도 박지 않는다(클래스의 bottom-0 · 90dvh 그대로)", async () => {
    render(<Sheet />);
    await fire(vv, "resize");
    const el = sheet();
    expect(el.style.bottom).toBe("");
    expect(el.style.maxHeight).toBe("");
    expect(el.hasAttribute("data-keyboard")).toBe(false);
  });

  it("숫자 키패드(350) — 아래 변을 키보드 윗변에 붙이고 높이 상한을 보이는 높이의 90% 로", async () => {
    render(<Sheet />);
    setViewport({ visual: 494 });
    await fire(vv, "resize");
    const el = sheet();
    expect(el.style.bottom).toBe("350px");
    expect(el.style.maxHeight).toBe(`${Math.floor(494 * 0.9)}px`);
    expect(el.getAttribute("data-keyboard")).toBe("fit");
    // 머리(위 변)가 보이는 영역 안
    const edges = sheetEdges(el);
    expect(edges.top).toBeGreaterThanOrEqual(vv.offsetTop);
    expect(edges.bottom).toBeLessThanOrEqual(vv.offsetTop + vv.height);
  });

  it("iOS 가 초점 칸을 보이려고 보이는 영역을 밀어도(offsetTop) 머리가 화면 위로 나가지 않는다", async () => {
    render(<Sheet />);
    // 키보드 350 이 뜨고 Safari 가 보이는 영역을 200 밀었다 — 예전엔 bottom 350 에 더해 200 만큼 위로 나갔다
    setViewport({ visual: 494, top: 200 });
    await fire(vv, "resize");
    const el = sheet();
    expect(el.style.bottom).toBe("150px");
    const edges = sheetEdges(el);
    expect(edges.top).toBeGreaterThanOrEqual(200);
    expect(edges.bottom).toBe(200 + 494);

    // 끝까지 밀린 상태(offsetTop = 키보드 높이) — 시트는 제자리(bottom 0)
    setViewport({ visual: 494, top: 350 });
    await fire(vv, "scroll");
    expect(el.style.bottom).toBe("0px");
    expect(sheetEdges(el).top).toBeGreaterThanOrEqual(350);
  });

  it("resize 없이 밀기만 해도(visualViewport scroll) 따라간다 — 끌어 밀어도 돌아온다", async () => {
    render(<Sheet />);
    setViewport({ visual: 494 });
    await fire(vv, "resize");
    setViewport({ visual: 494, top: 120 });
    await fire(vv, "scroll");
    expect(sheet().style.bottom).toBe("230px");
    setViewport({ visual: 494, top: 0 });
    await fire(vv, "scroll");
    expect(sheet().style.bottom).toBe("350px");
  });

  it("숫자 키패드 → 글자 키보드 → 내림 — 매번 지금 값으로 맞추고, 내리면 다 걷는다", async () => {
    render(<Sheet />);
    const el = sheet();
    setViewport({ visual: 594 });
    await fire(vv, "resize");
    expect(el.style.bottom).toBe("250px");

    setViewport({ visual: 514 });
    await fire(vv, "resize");
    expect(el.style.bottom).toBe("330px");
    expect(el.style.maxHeight).toBe(`${Math.floor(514 * 0.9)}px`);

    // 초점을 빼서 내림 — resize 가 늦게 오는 iOS 를 흉내 내 focusout 만 보낸다
    setViewport({ visual: 844 });
    await fire(document, "focusout");
    expect(el.style.bottom).toBe("");
    expect(el.style.maxHeight).toBe("");
    expect(el.hasAttribute("data-keyboard")).toBe(false);
  });

  it("vaul 의 키보드 처리는 꺼져 있다 — 초점 칸이 있어도 height 를 박지 않는다", async () => {
    render(<Sheet />);
    const input = document.querySelector<HTMLInputElement>("input")!;
    await act(async () => input.focus());
    setViewport({ visual: 494 });
    await fire(vv, "resize");
    await act(async () => {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
    expect(sheet().style.height).toBe("");
    expect(sheet().style.bottom).toBe("350px");
  });

  it("키보드가 뜬 채 페이지가 스크롤돼 innerHeight 가 줄어도(iOS Safari 714 → 625) 키보드 높이 · 시트 위치는 그대로", async () => {
    // 그루 계정 웹 GA-02 와 같은 함정 — innerHeight 로 재면 키보드 높이가 스크롤만큼(89) 모자라 시트 아래 변이 키보드
    // · 입력 도구줄 밑으로 들어간다. 레이아웃 뷰포트(clientHeight)는 그대로다.
    render(<Sheet />);
    const el = sheet();
    setViewport({ layout: 714, visual: 364 });
    await fire(vv, "resize");
    expect(el.style.bottom).toBe("350px");
    const before = el.style.maxHeight;
    expect(before).toBe(`${Math.floor(364 * 0.9)}px`);

    setViewport({ layout: 714, inner: 625, visual: 364 });
    await fire(vv, "scroll");
    expect(el.style.bottom).toBe("350px");
    expect(el.style.maxHeight).toBe(before);
    expect(el.getAttribute("data-keyboard")).toBe("fit");
    // 아래 변이 키보드 윗변(보이는 영역 아래)에 그대로 붙어 있다
    expect(sheetEdges(el).bottom).toBe(vv.offsetTop + vv.height);
  });

  it("주소창이 접히는 정도(60 이하)는 키보드가 아니다", async () => {
    render(<Sheet />);
    setViewport({ visual: 790 });
    await fire(vv, "resize");
    expect(sheet().style.bottom).toBe("");
  });

  it("손가락 확대(scale 2)로 보이는 높이가 준 것은 키보드가 아니다", async () => {
    render(<Sheet />);
    setViewport({ visual: 422, top: 300, scale: 2 });
    await fire(vv, "resize");
    expect(sheet().style.bottom).toBe("");
    expect(sheet().style.maxHeight).toBe("");
  });

  it("삼성 인터넷 — 레이아웃 뷰포트도 같이 줄면(clientHeight == visual) 손대지 않는다(dvh 가 이미 줄었다)", async () => {
    render(<Sheet />);
    setViewport({ layout: 422, visual: 422 });
    await fire(vv, "resize");
    expect(sheet().style.bottom).toBe("");
  });

  it("겹친 시트도 각자 맞춘다", async () => {
    render(
      <>
        <Sheet />
        <Sheet title="고르기" />
      </>,
    );
    setViewport({ visual: 494, top: 100 });
    await fire(vv, "resize");
    const els = document.querySelectorAll<HTMLElement>(
      "[data-slot=bottom-sheet-content]",
    );
    expect(els.length).toBe(2);
    els.forEach((e) => expect(e.style.bottom).toBe("250px"));
  });

  it("키보드가 떠 있는 채 열린 시트는 열리자마자 맞는다", async () => {
    setViewport({ visual: 494 });
    render(<Sheet />);
    await fire(document, "focusin");
    expect(sheet().style.bottom).toBe("350px");
  });

  it("visualViewport 가 없어도 죽지 않는다", async () => {
    Object.defineProperty(window, "visualViewport", {
      value: undefined,
      configurable: true,
    });
    render(<Sheet />);
    await fire(window, "resize");
    expect(sheet().style.bottom).toBe("");
  });
});

describe("가로 화면 — 본문 자리가 칸보다 작으면 머리를 밀어내고, 그래도 안 되면 표면 전체가 스크롤", () => {
  /** 머리 78 · 바닥 76 · 입력 칸 56 으로 잰 것처럼 만든다(jsdom 은 레이아웃이 없다) */
  function fakeHeights() {
    const heights: Record<string, number> = {
      "bottom-sheet-header": 78,
      "bottom-sheet-footer": 76,
    };
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        const slot = this.getAttribute("data-slot") ?? "";
        // 표면(스크롤 상자가 되면) 0 ~ 135, 금액 칸은 그 아래 200 ~ 256 에 밀려 있다
        if (slot === "bottom-sheet-content") {
          return { top: 0, bottom: 135, height: 135 } as DOMRect;
        }
        if (this.getAttribute("aria-label") === "금액") {
          return { top: 200, bottom: 256, height: 56 } as DOMRect;
        }
        const h = heights[slot] ?? 0;
        return { height: h, top: 0, bottom: h } as DOMRect;
      },
    );
  }

  async function landscape(visual: number) {
    fakeHeights();
    render(<Sheet />);
    const input = document.querySelector<HTMLInputElement>("input")!;
    await act(async () => input.focus());
    Object.defineProperty(window, "innerWidth", {
      value: 874,
      configurable: true,
    });
    setViewport({ layout: 402, visual });
    await fire(vv, "resize");
    const el = sheet();
    const body = el.querySelector<HTMLElement>(
      "[data-slot=bottom-sheet-body]",
    )!;
    const footer = el.querySelector<HTMLElement>(
      "[data-slot=bottom-sheet-footer]",
    )!;
    return { el, body, footer, input };
  }

  // 조건은 화면 방향을 가리지 않는다(groo-design #313) — 가로 폰도 같은 규칙
  it("보이는 높이 150 — 본문 몫(135 − 78 − 76)이 칸 56 보다 작아 머리가 본문과 함께 스크롤되고 바닥은 아래 끝에 붙는다", async () => {
    const { el, body, footer, input } = await landscape(150);
    expect(el.getAttribute("data-keyboard")).toBe("head-scroll");
    expect(el.style.overflowY).toBe("auto");
    // 본문은 줄지 않고 내용 높이로 편다 — 머리 · 본문이 표면 스크롤 안
    expect(body.style.flexShrink).toBe("0");
    expect(body.style.flexGrow).toBe("0");
    expect(body.style.overflowY).toBe("visible");
    // 바닥은 키보드 위(표면 아래 끝)에 붙는다 — 시트 바탕으로 덮는다
    expect(footer.style.position).toBe("sticky");
    expect(footer.style.bottom).toBe("0px");
    expect(footer.style.backgroundColor).toBe("var(--color-bg-layer-floating)");
    // 드러내기는 바닥 위에서 멈춘다 — 표면 scroll-padding 아래 = 바닥 76 + 본문 스크롤 여유(jsdom 0)
    expect(el.style.scrollPaddingBottom).toBe("76px");
    // 칸 아래 256 − (상자 아래 135 − 바닥 76)
    expect(el.scrollTop).toBe(256 - (135 - 76));
    // 머리 · 닫기는 숨기지 않는다 — 낭독 · 초점 차례 그대로
    expect(
      el.querySelector("[data-slot=bottom-sheet-header]")!.closest("[inert]"),
    ).toBeNull();
    expect(
      el
        .querySelector("[data-slot=bottom-sheet-header]")!
        .closest("[aria-hidden=true]"),
    ).toBeNull();

    // 값 · 초점은 키보드를 내려도 그대로 — DOM 을 옮기지 않는다
    await act(async () => {
      input.value = "12000";
    });
    setViewport({ layout: 402, visual: 402 });
    await fire(vv, "resize");
    expect(el.hasAttribute("data-keyboard")).toBe(false);
    expect(el.style.overflowY).toBe("");
    expect(el.style.scrollPaddingBottom).toBe("");
    expect(body.style.flex).toBe("");
    expect(footer.style.position).toBe("");
    expect(footer.style.backgroundColor).toBe("");
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("12000");
  });

  it("보이는 높이 120 — 머리를 밀어내도 바닥만으로 차(108 − 76 < 56) 가장 가까운 대비책으로 표면 전체가 스크롤", async () => {
    const { el, body, footer } = await landscape(120);
    expect(el.getAttribute("data-keyboard")).toBe("cramped");
    expect(el.style.overflowY).toBe("auto");
    expect(body.style.overflowY).toBe("visible");
    // 바닥도 함께 스크롤한다
    expect(footer.style.position).toBe("");
    // 막 좁아졌을 때 입력 중인 칸을 표면 스크롤 안에서 보이게 한다(칸 아래 256 − 상자 아래 135)
    expect(el.scrollTop).toBe(256 - 135);
  });

  it("세로 화면(보이는 높이 494)은 본문 몫이 넉넉해 지금 짜임 그대로 — 본문만 스크롤한다", async () => {
    fakeHeights();
    render(<Sheet />);
    const input = document.querySelector<HTMLInputElement>("input")!;
    await act(async () => input.focus());
    setViewport({ visual: 494 });
    await fire(vv, "resize");
    expect(sheet().getAttribute("data-keyboard")).toBe("fit");
    expect(sheet().style.overflowY).toBe("");
  });

  it("초점이 본문 글 입력 칸이 아니면(단추) 머리를 밀어내지 않는다 — 본문 자리(180 − 78 − 76 = 26)가 남아 있으면", async () => {
    fakeHeights();
    render(<Sheet />);
    await act(async () =>
      sheet()
        .querySelector<HTMLButtonElement>("button:not([aria-label])")
        ?.focus(),
    );
    Object.defineProperty(window, "innerWidth", {
      value: 874,
      configurable: true,
    });
    setViewport({ layout: 402, visual: 200 });
    await fire(vv, "resize");
    expect(sheet().getAttribute("data-keyboard")).toBe("fit");
  });

  // 넘침은 초점과 상관없다(groo-design #315) — 본문 자리가 0 이하(135 − 78 − 76 < 0)면 단추에 초점이 있어도 머리를 밀어낸다
  it("본문 자리가 0 이하면(보이는 높이 150) 단추 초점이어도 넘침이라 head-scroll", async () => {
    fakeHeights();
    render(<Sheet />);
    await act(async () =>
      sheet()
        .querySelector<HTMLButtonElement>("button:not([aria-label])")
        ?.focus(),
    );
    setViewport({ layout: 402, visual: 150 });
    await fire(vv, "resize");
    expect(sheet().getAttribute("data-keyboard")).toBe("head-scroll");
  });
});

// 넘침 — 키보드가 없어도 머리 + 바닥이 높이 상한(보이는 높이 × 0.9 — 클래스의 90dvh)을 넘어 본문 자리가 0 이하이면 같은
// head-scroll 이다(groo-design #313 · #315). 가로 812 × 375 · 확대 200% 처럼 머리 · 바닥이 큰 때
describe("넘침 — 키보드 없이도 머리 + 바닥이 높이 상한을 넘으면 머리가 본문과 함께 스크롤", () => {
  /** 머리 · 바닥 · 금액 칸(56) 높이를 잰 것처럼 만든다. 표면(스크롤 상자가 되면)은 0 ~ surface, 칸은 그 아래 field 에서 표면 스크롤만큼 올라간다 */
  function fakeHeights({
    header,
    footer,
    surface,
    field = { top: 400, bottom: 456 },
  }: {
    header: number;
    footer: number;
    surface: () => number;
    field?: { top: number; bottom: number };
  }) {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        const slot = this.getAttribute("data-slot") ?? "";
        if (slot === "bottom-sheet-content") {
          const h = surface();
          return { top: 0, bottom: h, height: h } as DOMRect;
        }
        if (this.getAttribute("aria-label") === "금액") {
          // 표면이 스크롤 상자면 그만큼 올라간다
          const scrolled =
            this.closest<HTMLElement>("[data-slot=bottom-sheet-content]")
              ?.scrollTop ?? 0;
          return {
            top: field.top - scrolled,
            bottom: field.bottom - scrolled,
            height: field.bottom - field.top,
          } as DOMRect;
        }
        const h =
          slot === "bottom-sheet-header"
            ? header
            : slot === "bottom-sheet-footer"
              ? footer
              : 0;
        return { height: h, top: 0, bottom: h } as DOMRect;
      },
    );
  }

  const parts = () => {
    const el = sheet();
    return {
      el,
      body: el.querySelector<HTMLElement>("[data-slot=bottom-sheet-body]")!,
      footer: el.querySelector<HTMLElement>("[data-slot=bottom-sheet-footer]")!,
      input: el.querySelector<HTMLInputElement>("input")!,
    };
  };

  // 가로 폰(높이 375) — 상한 floor(375 × 0.9) = 337 < 머리 230 + 바닥 127(큰 글자 · 확대로 머리 · 바닥이 큰 때)
  const landscape200 = () => {
    Object.defineProperty(window, "innerWidth", {
      value: 812,
      configurable: true,
    });
    setViewport({ layout: 375, visual: 375 });
  };

  it("가로 375 높이 · 머리 230 + 바닥 127 > 상한 337 — 키보드 없이 열자마자 head-scroll · 바닥은 아래 끝에 붙는다", async () => {
    landscape200();
    fakeHeights({ header: 230, footer: 127, surface: () => 337 });
    render(<Sheet />);
    const { el, body, footer } = parts();
    expect(el.getAttribute("data-overflow")).toBe("head-scroll");
    // 키보드 짜임이 아니다 — 키보드 값(bottom · max-height)은 박지 않는다(클래스의 bottom-0 · 90dvh 그대로)
    expect(el.hasAttribute("data-keyboard")).toBe(false);
    expect(el.style.bottom).toBe("");
    expect(el.style.maxHeight).toBe("");
    // 표면이 스크롤 상자 · 본문은 내용 높이 · 바닥은 표면 아래 끝(sticky · 시트 바탕)
    expect(el.style.overflowY).toBe("auto");
    expect(body.style.flexShrink).toBe("0");
    expect(body.style.overflowY).toBe("visible");
    expect(footer.style.position).toBe("sticky");
    expect(footer.style.bottom).toBe("0px");
    expect(footer.style.backgroundColor).toBe("var(--color-bg-layer-floating)");
    expect(el.style.scrollPaddingBottom).toBe("127px");
    // 머리는 숨기지 않는다 — 낭독 · 초점 차례 그대로
    const header = el.querySelector("[data-slot=bottom-sheet-header]")!;
    expect(header.closest("[inert]")).toBeNull();
    expect(header.closest("[aria-hidden=true]")).toBeNull();
    // vaul 의 바탕 늘림(::after)을 걷는 클래스가 넘침에도 걸린다
    expect(el.className).toContain("data-[overflow=head-scroll]:after:hidden!");
  });

  it("넘치는 칸 하나 차이 — 본문 자리가 딱 0 이면 head-scroll, 1 남으면 지금 짜임(fit) 그대로", async () => {
    landscape200();
    // 337 − 210 − 127 = 0 → 넘침
    fakeHeights({ header: 210, footer: 127, surface: () => 337 });
    render(<Sheet />);
    expect(sheet().getAttribute("data-overflow")).toBe("head-scroll");
    act(() => root.unmount());
    root = createRoot(container);
    vi.restoreAllMocks();
    // 337 − 209 − 127 = 1 → 본문 자리가 있다
    fakeHeights({ header: 209, footer: 127, surface: () => 337 });
    render(<Sheet />);
    expect(sheet().hasAttribute("data-overflow")).toBe(false);
    expect(sheet().style.overflowY).toBe("");
  });

  it("100% ko 세로(844, 머리 78 · 바닥 76) — 키보드가 없으면 지금 짜임 그대로, 아무 값도 박지 않는다", async () => {
    fakeHeights({ header: 78, footer: 76, surface: () => 300 });
    render(<Sheet />);
    await fire(vv, "resize");
    const { el, body, footer } = parts();
    expect(el.hasAttribute("data-overflow")).toBe(false);
    expect(el.hasAttribute("data-keyboard")).toBe(false);
    expect(el.style.overflowY).toBe("");
    expect(body.style.flex).toBe("");
    expect(footer.style.position).toBe("");
  });

  it("조건이 풀리면(세로로 돌려 자리가 넉넉해지면) 원래 짜임 — 입력값 · 초점 그대로, 다시 가로면 다시 head-scroll", async () => {
    landscape200();
    fakeHeights({ header: 230, footer: 127, surface: () => 337 });
    render(<Sheet />);
    const { el, body, footer, input } = parts();
    expect(el.getAttribute("data-overflow")).toBe("head-scroll");
    await act(async () => {
      input.focus();
      input.value = "12000";
    });
    setViewport({ layout: 812, visual: 812 });
    await fire(window, "resize");
    expect(el.hasAttribute("data-overflow")).toBe(false);
    expect(el.style.overflowY).toBe("");
    expect(el.style.scrollPaddingBottom).toBe("");
    expect(body.style.flex).toBe("");
    expect(footer.style.position).toBe("");
    expect(footer.style.backgroundColor).toBe("");
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("12000");
    setViewport({ layout: 375, visual: 375 });
    await fire(window, "resize");
    expect(el.getAttribute("data-overflow")).toBe("head-scroll");
  });

  it("손가락 확대(scale 2)로 보이는 높이가 준 것은 넘침이 아니다 — 상한은 확대 전 높이로 센다", async () => {
    fakeHeights({ header: 300, footer: 127, surface: () => 600 });
    render(<Sheet />);
    // 844 × 0.9 = 759 > 427 — 확대해 보이는 높이가 422 가 되어도 그대로
    setViewport({ visual: 422, scale: 2 });
    await fire(vv, "resize");
    expect(sheet().hasAttribute("data-overflow")).toBe(false);
  });

  // 키보드 조건 → 넘침 조건 — 가로 AX5 en 거래 1단계에서 키보드를 올렸다 내린다. 키보드를 내려도 여전히 넘치므로 짜임이 한 번도
  // 풀리지 않고(표면 스크롤을 걷었다 다시 걸지 않는다 — 걷으면 브라우저가 스크롤 위치를 버린다) 위치 · 값 · 초점을 이어받는다
  it("가로에서 키보드를 올렸다 내려도 넘치면 head-scroll 이 이어진다 — 풀렸다 다시 걸리지 않고 스크롤 위치를 잃지 않는다", async () => {
    landscape200();
    let surface = 337;
    fakeHeights({
      header: 230,
      footer: 127,
      surface: () => surface,
      field: { top: 300, bottom: 356 },
    });
    render(<Sheet />);
    const { el, footer, input } = parts();
    expect(el.getAttribute("data-overflow")).toBe("head-scroll");
    // 키보드(보이는 높이 230 → 상한 207) — 표면이 그대로 스크롤 상자, 칸을 바닥 위로 드러낸다
    await act(async () => input.focus());
    surface = 207;
    setViewport({ layout: 375, visual: 230 });
    await fire(vv, "resize");
    expect(el.getAttribute("data-keyboard")).toBe("head-scroll");
    expect(el.hasAttribute("data-overflow")).toBe(false);
    // 칸을 바닥 위로 드러내려 표면을 스크롤했다(가짜 자리는 스크롤을 따라 움직이지 않아 값은 보지 않는다)
    expect(el.scrollTop).toBeGreaterThan(0);
    await act(async () => {
      input.value = "12000";
    });
    const at = el.scrollTop;

    // 키보드를 내린다 — 그동안 표면 스크롤 · 바닥 고정을 한 번도 걷지 않는다
    const removed: string[] = [];
    const remove = CSSStyleDeclaration.prototype.removeProperty;
    vi.spyOn(
      CSSStyleDeclaration.prototype,
      "removeProperty",
    ).mockImplementation(function (this: CSSStyleDeclaration, name: string) {
      removed.push(name);
      return remove.call(this, name);
    });
    surface = 337;
    setViewport({ layout: 375, visual: 375 });
    await fire(vv, "resize");
    expect(removed).not.toContain("overflow-y");
    expect(removed).not.toContain("position");
    expect(el.hasAttribute("data-keyboard")).toBe(false);
    expect(el.getAttribute("data-overflow")).toBe("head-scroll");
    expect(el.style.overflowY).toBe("auto");
    expect(footer.style.position).toBe("sticky");
    // 키보드 값만 걷는다
    expect(el.style.bottom).toBe("");
    expect(el.style.maxHeight).toBe("");
    // 넣은 스크롤을 처음 자리(0)로 되돌리지 않는다 — 머리가 함께 스크롤되어 라벨이 가릴 일이 없다. 칸은 이미 보여 그대로
    expect(el.scrollTop).toBe(at);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("12000");
  });

  // 2026-12-20 QA 5차 20 — 가로 406 × 188(확대 200%)에서 거래 추가 1단계를 연 직후 [Next] 가 화면 밖. 시트 부품은 닫힌 채 먼저
  // 걸려 있고(표면은 포털에 아직 없다) 열 때 표면이 붙는데, 그때 아무 이벤트도 없으면 넘침 판정이 한 번도 돌지 않았다
  // 누름(click)은 React 가 바로(동기로) 처리하는 갱신이라 연 뒤의 효과가 포털이 표면을 붙이기 전에 돈다 — 실제 화면과 같은 차례
  async function openByClick() {
    await act(async () => {
      document.querySelector<HTMLButtonElement>("#opener")!.click();
    });
  }

  it("단추로 열면 — resize · 초점 이벤트 없이도 연 직후 head-scroll", async () => {
    landscape200();
    fakeHeights({ header: 230, footer: 127, surface: () => 337 });
    render(<OpenerSheet />);
    expect(document.querySelector("[data-slot=bottom-sheet-content]")).toBe(
      null,
    );
    await openByClick();
    const { el, footer } = parts();
    expect(el.getAttribute("data-overflow")).toBe("head-scroll");
    expect(el.style.overflowY).toBe("auto");
    expect(footer.style.position).toBe("sticky");
  });

  it("닫힌 채 걸어 둔 시트를 단추로 열어도 — 연 직후 head-scroll", async () => {
    landscape200();
    fakeHeights({ header: 230, footer: 127, surface: () => 337 });
    render(<OpenerSheet keep />);
    await openByClick();
    expect(sheet().getAttribute("data-overflow")).toBe("head-scroll");
  });

  it("닫았다 다시 열어도 — 새 표면에 다시 센다", async () => {
    landscape200();
    fakeHeights({ header: 230, footer: 127, surface: () => 337 });
    render(<Sheet open />);
    expect(sheet().getAttribute("data-overflow")).toBe("head-scroll");
    render(<Sheet open={false} />);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    render(<Sheet open />);
    expect(sheet().getAttribute("data-overflow")).toBe("head-scroll");
  });

  // 머리 · 바닥 크기는 연 뒤에도 바뀐다 — 글꼴이 늦게 와 바뀌거나(웹 글꼴 교체) 글이 늦게 차거나. resize 이벤트가 없으므로
  // 표면 · 머리 · 바닥의 크기 변화(ResizeObserver)로 다시 센다
  describe("머리 · 바닥 크기가 바뀌면(글꼴 교체 · 늦게 찬 글) 다시 센다", () => {
    let observers: {
      callback: ResizeObserverCallback;
      targets: Set<Element>;
    }[];
    beforeEach(() => {
      observers = [];
      vi.stubGlobal(
        "ResizeObserver",
        class {
          entry: { callback: ResizeObserverCallback; targets: Set<Element> };
          constructor(callback: ResizeObserverCallback) {
            this.entry = { callback, targets: new Set() };
            observers.push(this.entry);
          }
          observe(target: Element) {
            this.entry.targets.add(target);
          }
          unobserve(target: Element) {
            this.entry.targets.delete(target);
          }
          disconnect() {
            this.entry.targets.clear();
          }
        },
      );
    });
    afterEach(() => {
      vi.unstubAllGlobals();
    });
    /** target 의 크기가 바뀐 것처럼 그것을 지켜보는 관찰자를 부르고 한 프레임 기다린다 */
    async function resized(target: Element) {
      await act(async () => {
        for (const o of observers) {
          if (o.targets.has(target)) {
            o.callback(
              [{ target } as ResizeObserverEntry],
              {} as ResizeObserver,
            );
          }
        }
        await new Promise((r) => requestAnimationFrame(() => r(null)));
      });
    }

    it("머리가 커져 넘치면 head-scroll, 다시 작아지면 풀린다 — 이벤트 없이 크기 변화만으로", async () => {
      landscape200();
      // 글꼴이 오기 전 — 머리 150 + 바닥 127 < 337
      fakeHeights({ header: 150, footer: 127, surface: () => 337 });
      render(<Sheet />);
      const { el } = parts();
      const header = el.querySelector("[data-slot=bottom-sheet-header]")!;
      expect(el.hasAttribute("data-overflow")).toBe(false);
      // 글꼴이 와 머리가 230 으로 — 넘친다
      vi.restoreAllMocks();
      fakeHeights({ header: 230, footer: 127, surface: () => 337 });
      await resized(header);
      expect(el.getAttribute("data-overflow")).toBe("head-scroll");
      // 다시 150 — 풀린다
      vi.restoreAllMocks();
      fakeHeights({ header: 150, footer: 127, surface: () => 337 });
      await resized(header);
      expect(el.hasAttribute("data-overflow")).toBe(false);
      expect(el.style.overflowY).toBe("");
    });

    it("바닥이 커져도 — 바닥 크기 변화로 다시 센다", async () => {
      landscape200();
      fakeHeights({ header: 200, footer: 76, surface: () => 337 });
      render(<Sheet />);
      const { el, footer } = parts();
      expect(el.hasAttribute("data-overflow")).toBe(false);
      vi.restoreAllMocks();
      fakeHeights({ header: 200, footer: 160, surface: () => 337 });
      await resized(footer);
      expect(el.getAttribute("data-overflow")).toBe("head-scroll");
    });
  });
});

describe("대화상자 — 키보드가 뜨면 보이는 영역 가운데", () => {
  function Box() {
    return (
      <Dialog open form>
        <DialogContent title="거래 추가">
          <DialogBody>
            <input aria-label="금액" />
          </DialogBody>
        </DialogContent>
      </Dialog>
    );
  }
  const box = () =>
    document.querySelector<HTMLElement>("[data-slot=dialog-content]")!;

  it("가운데(top)를 보이는 영역 가운데로, 높이 상한을 보이는 높이의 80% 로 — 내리면 걷는다", async () => {
    render(<Box />);
    expect(box().style.top).toBe("");

    // 가로 태블릿 — 레이아웃 1024 중 키보드가 400 을 가리고 보이는 영역이 100 밀림
    setViewport({ layout: 1024, visual: 624, top: 100 });
    await fire(vv, "resize");
    expect(box().style.top).toBe(`${100 + 624 / 2}px`);
    expect(box().style.maxHeight).toBe(`${Math.floor(624 * 0.8)}px`);
    // 위 변 = 가운데 − 상한/2 가 보이는 영역 안
    const top = 100 + 624 / 2 - Math.floor(624 * 0.8) / 2;
    expect(top).toBeGreaterThanOrEqual(100);

    setViewport({ layout: 1024, visual: 1024 });
    await fire(vv, "resize");
    expect(box().style.top).toBe("");
    expect(box().style.maxHeight).toBe("");
  });
});

describe("초점 칸 — 키보드 · 바닥 버튼 위에 칸 전체가 보이게 본문을 스크롤", () => {
  /**
   * 본문 — 키보드가 떠 있으면 아래 변이 보이는 높이를 따라간다(494 → 100 ~ 400, 아래 scroll-padding 80 → 보이는 칸
   * 320 까지), 내려가면 100 ~ 750 으로 다시 길어진다. 본문 안 상자(초점 칸 · Field)는 본문 스크롤을 따라 움직인다 —
   * 넘긴 값은 본문 스크롤이 `at` 일 때의 자리.
   */
  function bodyRect() {
    const bottom = vv.height < 844 ? vv.height - 94 : 750;
    return { top: 100, bottom, height: bottom - 100 } as DOMRect;
  }
  function scrolled(rect: { top: number; bottom: number }, at: number) {
    const shift = body().scrollTop - at;
    return {
      top: rect.top - shift,
      bottom: rect.bottom - shift,
      height: rect.bottom - rect.top,
    } as DOMRect;
  }
  function fakeLayout(field: { top: number; bottom: number }, at = 0) {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        if (this.getAttribute("data-slot") === "bottom-sheet-body") {
          return bodyRect();
        }
        if (this.getAttribute("aria-label") === "금액") {
          return scrolled(field, at);
        }
        return { top: 0, bottom: 0, height: 0 } as DOMRect;
      },
    );
  }
  function FogSheet() {
    return (
      <BottomSheet open form>
        <BottomSheetContent title="거래 추가">
          <BottomSheetBody
            scrollFog
            style={{ scrollPaddingTop: 20, scrollPaddingBottom: 80 }}
          >
            <input aria-label="금액" />
          </BottomSheetBody>
          <BottomSheetFooter>
            <button type="button">추가</button>
          </BottomSheetFooter>
        </BottomSheetContent>
      </BottomSheet>
    );
  }
  const body = () =>
    document.querySelector<HTMLElement>("[data-slot=bottom-sheet-body]")!;

  it("키보드가 떠 본문이 줄면 칸 아래 변이 보이는 칸(흐림 위) 안에 오게 내린다", async () => {
    fakeLayout({ top: 380, bottom: 436 });
    render(<FogSheet />);
    await act(async () => document.querySelector("input")!.focus());
    expect(body().scrollTop).toBe(0); // 키보드가 없을 때는 손대지 않는다(브라우저 몫)
    setViewport({ visual: 494 });
    await fire(vv, "resize");
    expect(body().scrollTop).toBe(436 - (400 - 80));
  });

  it("칸이 위로 벗어나 있으면 칸의 위를 맞춘다", async () => {
    fakeLayout({ top: 60, bottom: 116 }, 200);
    render(<FogSheet />);
    body().scrollTop = 200;
    await act(async () => document.querySelector("input")!.focus());
    setViewport({ visual: 494 });
    await fire(vv, "resize");
    expect(body().scrollTop).toBe(200 - (100 + 20 - 60));
  });

  /** 본문 스크롤 200 일 때 Field 60 ~ 170(라벨 60 · 입력 90 ~ 146 · 설명 ~170) — 라벨이 보이는 칸 위(120) 밖에 가려 있다 */
  function fakeFieldLayout() {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        if (this.getAttribute("data-slot") === "bottom-sheet-body") {
          return bodyRect();
        }
        if (this.getAttribute("data-slot") === "field") {
          return scrolled({ top: 60, bottom: 170 }, 200);
        }
        if (this.getAttribute("aria-label") === "금액") {
          return scrolled({ top: 90, bottom: 146 }, 200);
        }
        return { top: 0, bottom: 0, height: 0 } as DOMRect;
      },
    );
  }
  function FieldSheet() {
    return (
      <BottomSheet open form>
        <BottomSheetContent title="거래 추가">
          <BottomSheetBody
            scrollFog
            style={{ scrollPaddingTop: 20, scrollPaddingBottom: 80 }}
          >
            <Field label="금액" description="설명">
              <input aria-label="금액" />
            </Field>
          </BottomSheetBody>
          <BottomSheetFooter>
            <button type="button">추가</button>
          </BottomSheetFooter>
        </BottomSheetContent>
      </BottomSheet>
    );
  }
  const fieldTop = () =>
    document
      .querySelector<HTMLElement>("[data-slot=field]")!
      .getBoundingClientRect().top;
  /** 본문의 보이는 칸 위 — 본문 위 100 + scroll-padding 20 */
  const VISIBLE_TOP = 120;

  it("Field 안 칸은 라벨부터 꼬리까지 Field 한 벌을 보인다 — 초점이 떠난 뒤 키보드를 내리면 그 스크롤도 되돌린다", async () => {
    fakeFieldLayout();
    render(<FieldSheet />);
    body().scrollTop = 200;
    await act(async () => document.querySelector("input")!.focus());
    setViewport({ visual: 494 });
    await fire(vv, "resize");
    // 입력(90)이 아니라 Field 윗변(60)을 보이는 칸 위(120)에
    expect(body().scrollTop).toBe(200 - (VISIBLE_TOP - 60));

    await act(async () => document.querySelector("input")!.blur());
    setViewport({ visual: 844 });
    await fire(vv, "resize");
    expect(body().scrollTop).toBe(200);
  });

  it("라벨이 가린 채 눌러 들어간 칸 — 초점이 남은 채 키보드만 내려가도(안드로이드 뒤로) 라벨까지 보인다", async () => {
    fakeFieldLayout();
    render(<FieldSheet />);
    body().scrollTop = 200;
    expect(fieldTop()).toBeLessThan(VISIBLE_TOP); // 라벨이 머리 밑에 가려 있다
    await act(async () => document.querySelector("input")!.focus());
    setViewport({ visual: 494 });
    await fire(vv, "resize");
    expect(fieldTop()).toBe(VISIBLE_TOP);

    // 초점은 그대로, 키보드만 내려간다 — 넣은 스크롤을 되돌린(200) 자리에서 라벨이 다시 가리면 안 된다
    setViewport({ visual: 844 });
    await fire(vv, "resize");
    expect(document.activeElement).toBe(document.querySelector("input"));
    expect(fieldTop()).toBeGreaterThanOrEqual(VISIBLE_TOP);
    expect(body().scrollTop).toBe(200 - (VISIBLE_TOP - 60));
  });

  it("처음부터 키보드가 없으면(마우스 · 하드웨어 키보드) 초점이 와도 · 창이 바뀌어도 그대로 둔다", async () => {
    fakeFieldLayout();
    render(<FieldSheet />);
    body().scrollTop = 200;
    await act(async () => document.querySelector("input")!.focus());
    await fire(window, "resize");
    await fire(document, "focusout");
    expect(body().scrollTop).toBe(200);
  });

  it("키보드를 내리면 넣은 스크롤을 되돌린다 — 칸 위 라벨이 머리 밑에 가린 채 남지 않는다", async () => {
    fakeLayout({ top: 380, bottom: 436 }, 30);
    render(<FogSheet />);
    body().scrollTop = 30;
    await act(async () => document.querySelector("input")!.focus());
    setViewport({ visual: 494 });
    await fire(vv, "resize");
    expect(body().scrollTop).toBe(30 + 436 - (400 - 80));

    setViewport({ visual: 844 });
    await fire(vv, "resize");
    expect(body().scrollTop).toBe(30);
  });

  it("키보드가 바뀌며 여러 번 넣었어도 처음 자리로 — 숫자 키패드 → 글자 키보드 → 내림", async () => {
    fakeLayout({ top: 380, bottom: 436 });
    render(<FogSheet />);
    await act(async () => document.querySelector("input")!.focus());
    setViewport({ visual: 594 });
    await fire(vv, "resize");
    setViewport({ visual: 514 });
    await fire(vv, "resize");
    // 594 에서 한 번(본문 500 → 보이는 칸 420), 514 에서 또 한 번(본문 420 → 340) — 칸 아래 변 436 이 340 에
    expect(body().scrollTop).toBe(436 - (420 - 80));

    // resize 가 늦게 오는 iOS — focusout 으로 내려가도 같다
    setViewport({ visual: 844 });
    await fire(document, "focusout");
    expect(body().scrollTop).toBe(0);
  });

  it("넣은 뒤 사용자가 직접 민 스크롤은 키보드를 내려도 그대로 둔다", async () => {
    fakeLayout({ top: 380, bottom: 436 });
    render(<FogSheet />);
    await act(async () => document.querySelector("input")!.focus());
    setViewport({ visual: 494 });
    await fire(vv, "resize");
    body().scrollTop = 50;
    setViewport({ visual: 844 });
    await fire(vv, "resize");
    expect(body().scrollTop).toBe(50);
  });

  it("보이는 영역을 밀기만 할 때(scroll)는 끌어당기지 않는다 — 손으로 본문을 보는 중", async () => {
    fakeLayout({ top: 380, bottom: 436 });
    render(<FogSheet />);
    await act(async () => document.querySelector("input")!.focus());
    setViewport({ visual: 494 });
    await fire(vv, "resize");
    body().scrollTop = 0;
    setViewport({ visual: 494, top: 40 });
    await fire(vv, "scroll");
    expect(body().scrollTop).toBe(0);
  });
});

describe("iPhone 사파리 — 바닥 고정 버튼을 보이는 영역 아래 끝에서 도구줄 높이(56)만큼 늘 띄운다", () => {
  // DESIGN.md Layout › Safe Area "화면 키보드"(groo-design #241, 사용자 결정 2026-11-17). iPhone 17 Pro · Safari 26 실기기는
  // 키보드를 올릴 때마다 두 상태가 번갈아 나오고 둘을 가를 값을 주지 않는다(웹 콘텐츠 위끝 = 화면 62, pt).
  //   (A) 주소 알약 · 도구줄이 뜨고 보이는 영역이 둘 다 뺐다 — 한글 키보드 384 · 밀림 274(아래 끝 446 = 알약 윗변),
  //       숫자 키패드 410 · 밀림 304(아래 끝 472 = 알약 윗변). 56 을 띄우면 그만큼 빈틈 — 결함이 아니다.
  //   (B) 알약이 없고 보이는 영역이 키보드 윗변까지(484)인데 도구줄(화면 약 485 ~ 530)이 그 안에 떠 바닥 버튼을 덮는다.
  const IOS26 =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";
  const IOS26_CHROME =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0.7390.96 Mobile/15E148 Safari/604.1";
  const ANDROID_CHROME =
    "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";

  it("UA 로 가린다 — iPhone 사파리 26 이상만 56, 18 이하 · iPhone 크롬 · 맥 사파리 · 안드로이드 · jsdom 은 0", () => {
    expect(IPHONE_SAFARI_TOOLBAR_RESERVE_PX).toBe(56);
    expect(keyboardToolbarReserve(IOS26)).toBe(56);
    expect(
      keyboardToolbarReserve(IOS26.replace("Version/26.0", "Version/27.2")),
    ).toBe(56);
    expect(
      keyboardToolbarReserve(IOS26.replace("Version/26.0", "Version/18.6")),
    ).toBe(0);
    expect(keyboardToolbarReserve(IOS26_CHROME)).toBe(0);
    expect(
      keyboardToolbarReserve(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
      ),
    ).toBe(0);
    expect(keyboardToolbarReserve(ANDROID_CHROME)).toBe(0);
    expect(keyboardToolbarReserve()).toBe(0);
  });

  it.each([
    { state: "(A) 한글 키보드 · 알약 · 도구줄 뜸", visual: 384, top: 274 },
    { state: "(A) 숫자 키패드 · 알약 · 도구줄 뜸", visual: 410, top: 304 },
    { state: "(B) 알약 없음 · 도구줄이 보이는 영역 안", visual: 484, top: 0 },
  ])(
    "$state — 시트 아래 변이 보이는 영역 아래 끝 + 56, 높이 상한은 (보이는 높이 − 56) 의 90%",
    async ({ visual, top }) => {
      vi.spyOn(navigator, "userAgent", "get").mockReturnValue(IOS26);
      render(<Sheet />);
      setViewport({ layout: 714, visual, top });
      await fire(vv, "resize");
      const el = sheet();
      expect(el.style.bottom).toBe(`${714 - (top + visual) + 56}px`);
      expect(el.style.maxHeight).toBe(`${Math.floor((visual - 56) * 0.9)}px`);
      // 바닥(시트 아래 변)이 보이는 영역 아래 끝에서 56 위 — 도구줄 자리에 들어가지 않는다
      expect(sheetEdges(el).bottom).toBe(top + visual - 56);
      // 위 변은 보이는 영역 안
      expect(sheetEdges(el).top).toBeGreaterThanOrEqual(top);
    },
  );

  it.each([
    { browser: "iPhone 크롬", ua: IOS26_CHROME },
    { browser: "안드로이드 크롬", ua: ANDROID_CHROME },
  ])(
    "$browser — 56 을 붙이지 않는다(시트 아래 변 = 보이는 영역 아래 끝)",
    async ({ ua }) => {
      vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ua);
      render(<Sheet />);
      setViewport({ layout: 714, visual: 484, top: 0 });
      await fire(vv, "resize");
      const el = sheet();
      expect(el.style.bottom).toBe(`${714 - 484}px`);
      expect(el.style.maxHeight).toBe(`${Math.floor(484 * 0.9)}px`);
      expect(sheetEdges(el).bottom).toBe(484);
    },
  );

  it("키보드가 없으면 띄우지 않는다 — 내리면 bottom · 높이 상한을 걷는다", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(IOS26);
    render(<Sheet />);
    await fire(vv, "resize");
    expect(sheet().style.bottom).toBe("");
    setViewport({ layout: 714, visual: 484, top: 0 });
    await fire(vv, "resize");
    expect(sheet().style.bottom).toBe(`${714 - 484 + 56}px`);
    setViewport({ layout: 714, visual: 714 });
    await fire(vv, "resize");
    expect(sheet().style.bottom).toBe("");
    expect(sheet().style.maxHeight).toBe("");
  });

  it("대화상자 — 가운데를 (보이는 영역 − 아래 56) 의 가운데에, 높이 상한은 그 80%", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(IOS26);
    render(
      <Dialog open form>
        <DialogContent title="거래 추가">
          <DialogBody>
            <input aria-label="금액" />
          </DialogBody>
        </DialogContent>
      </Dialog>,
    );
    const box = document.querySelector<HTMLElement>(
      "[data-slot=dialog-content]",
    )!;
    setViewport({ layout: 714, visual: 484, top: 0 });
    await fire(vv, "resize");
    expect(box.style.top).toBe(`${Math.round((484 - 56) / 2)}px`);
    expect(box.style.maxHeight).toBe(`${Math.floor((484 - 56) * 0.8)}px`);
    // 아래 변(가운데 + 높이 상한의 절반)이 보이는 영역 아래 끝에서 56 위보다 위
    expect(
      parseFloat(box.style.top) + parseFloat(box.style.maxHeight) / 2,
    ).toBeLessThanOrEqual(484 - 56);
  });
});

describe("안드로이드 크롬 edge-to-edge — 키보드가 뜨며 사라진 아래 안전 영역만큼 보이는 영역에서 뺀다", () => {
  // 2026-12-04 에뮬레이터(Pixel · 크롬) 실측 — viewport-fit=cover 면 레이아웃 뷰포트가 탐색 막대 밑까지(806), 아래 안전 영역 24.
  // 키보드가 뜨면 안전 영역은 0 이 되는데 visualViewport 는 494(키보드 윗변 470 보다 24 아래)까지를 준다 — 시트 아래 24 가 키보드에 깔렸다.
  const ANDROID_CHROME =
    "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36";
  const IOS26 =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";
  /** 지금의 env(safe-area-inset-bottom) — 숨은 요소(safe-area-probe)의 padding-bottom 으로 읽힌다. jsdom 은 env() 를 풀지 못해 심는다 */
  let safe = 0;
  const probe = () => document.querySelector("[data-slot=safe-area-probe]");
  beforeEach(() => {
    safe = 0;
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) =>
      el instanceof Element &&
      el.getAttribute("data-slot") === "safe-area-probe"
        ? ({ paddingBottom: `${safe}px` } as CSSStyleDeclaration)
        : real(el, pseudo),
    );
  });

  it("안전 영역 24 → 0 — 시트 아래 변을 실제 키보드 윗변(470)에, 높이 상한은 470 의 90%", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ANDROID_CHROME);
    safe = 24;
    setViewport({ layout: 806, visual: 806 });
    render(<Sheet />);
    await fire(vv, "resize");
    expect(sheet().style.bottom).toBe("");
    // 키보드가 뜬다 — 안전 영역 0, 보이는 영역은 494 라고 준다(실제 키보드 윗변 470)
    safe = 0;
    setViewport({ layout: 806, visual: 494 });
    await fire(vv, "resize");
    const el = sheet();
    expect(el.style.bottom).toBe(`${806 - 470}px`);
    expect(el.style.maxHeight).toBe(`${Math.floor(470 * 0.9)}px`);
    expect(sheetEdges(el).bottom).toBe(470);
    // 키보드를 내리면 다 걷는다
    safe = 24;
    setViewport({ layout: 806, visual: 806 });
    await fire(vv, "resize");
    expect(el.style.bottom).toBe("");
    expect(el.style.maxHeight).toBe("");
  });

  it("다시 올려도 같다 — 내린 때 잰 24 를 다시 기억한다", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ANDROID_CHROME);
    safe = 24;
    setViewport({ layout: 806, visual: 806 });
    render(<Sheet />);
    await fire(vv, "resize");
    for (let i = 0; i < 2; i++) {
      safe = 0;
      setViewport({ layout: 806, visual: 494 });
      await fire(vv, "resize");
      expect(sheet().style.bottom).toBe("336px");
      safe = 24;
      setViewport({ layout: 806, visual: 806 });
      await fire(vv, "resize");
    }
  });

  it("안전 영역이 키보드가 떠도 그대로면(edge-to-edge 아님 · 브라우저가 고침) 빼지 않는다", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ANDROID_CHROME);
    for (const s of [0, 24]) {
      __resetSafeAreaForTest();
      safe = s;
      setViewport({ layout: 714, visual: 714 });
      expect(readKeyboardViewport()).toBeNull();
      setViewport({ layout: 714, visual: 484 });
      expect(readKeyboardViewport()).toEqual({ top: 0, height: 484 });
    }
  });

  it("키보드가 뜬 채 처음 재면(키보드 없을 때를 모른다) 빼지 않는다", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ANDROID_CHROME);
    safe = 0;
    setViewport({ layout: 806, visual: 494 });
    expect(readKeyboardViewport()).toEqual({ top: 0, height: 494 });
  });

  it("iOS 사파리 — 안전 영역을 재지도 빼지도 않는다(도구줄 56 만 그대로)", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(IOS26);
    safe = 34;
    setViewport({ layout: 714, visual: 714 });
    render(<Sheet />);
    await fire(vv, "resize");
    safe = 0;
    setViewport({ layout: 714, visual: 484, top: 0 });
    await fire(vv, "resize");
    expect(sheet().style.bottom).toBe(`${714 - 484 + 56}px`);
    expect(sheet().style.maxHeight).toBe(`${Math.floor((484 - 56) * 0.9)}px`);
    expect(probe()).toBeNull();
  });

  it("데스크톱(jsdom UA) — 안전 영역을 재지 않고 값이 그대로", async () => {
    safe = 24;
    setViewport({ layout: 806, visual: 806 });
    render(<Sheet />);
    await fire(vv, "resize");
    safe = 0;
    setViewport({ layout: 806, visual: 494 });
    await fire(vv, "resize");
    expect(sheet().style.bottom).toBe(`${806 - 494}px`);
    expect(probe()).toBeNull();
  });
});

describe("딤 — 늘 화면 위아래로 넘쳐 키보드 아래 띠까지 덮는다(dim-bounds.ts)", () => {
  // 2026-11-17 QA(iPhone 17 Pro · Safari 26) — 키보드가 뜨면 레이아웃 뷰포트 아래 띠(주소 알약 · 입력 도구줄 둘레 ~ 키보드 윗변)에
  // 뒤 페이지가 비쳤다. 딤 ::after(#616)도 body 끝 absolute 거울(#620)도 못 칠했고, fixed 인 상자 자체를 화면 위아래로 넉넉히
  // 넘치게 둔 층만 띠 · 도구줄 뒤 · 키보드 윗변 둥근 부분까지 칠했다. 실제 그림은 실기기로만 — 여기서는 클래스 · 거울 없음 ·
  // 표면 동작(#612 · #613)이 그대로인지를 잠근다.
  const BOUNDS = ["fixed", "inset-x-0", "-top-[100lvh]", "-bottom-[100lvh]"];

  function expectDim(overlay: HTMLElement | null, surface?: HTMLElement) {
    expect(overlay).not.toBeNull();
    if (surface) expect(overlay!.nextElementSibling).toBe(surface);
    const classes = overlay!.className.split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(BOUNDS));
    // 레이아웃 뷰포트만 덮던 inset-0 · 걷어 낸 ::after 덮개(#616)는 남지 않는다
    expect(classes).not.toContain("inset-0");
    expect(overlay!.className).not.toMatch(/:after:/);
    // 범위는 클래스 몫 — 키보드 훅 · vaul 이 자리를 인라인으로 덮어쓰지 않는다
    for (const prop of ["top", "bottom", "height", "max-height", "inset"]) {
      expect(overlay!.style.getPropertyValue(prop)).toBe("");
    }
  }

  const band = () => document.querySelector("[data-slot=keyboard-band]");

  it("시트 · 대화상자 · 확인창 · Menu Sheet 의 딤이 모두 넘침 범위를 쓴다", async () => {
    render(<Sheet />);
    expectDim(
      document.querySelector<HTMLElement>("[data-slot=bottom-sheet-overlay]"),
      sheet(),
    );
    render(
      <Dialog open>
        <DialogContent title="거래 상세">
          <DialogBody>내용</DialogBody>
        </DialogContent>
      </Dialog>,
    );
    expectDim(
      document.querySelector<HTMLElement>("[data-slot=dialog-overlay]"),
    );
    render(
      <AlertDialog open>
        <AlertDialogContent>
          <AlertDialogTitle>거래를 삭제할까요?</AlertDialogTitle>
          <AlertDialogFooter>
            <AlertDialogCancel>취소</AlertDialogCancel>
            <AlertDialogAction>삭제</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>,
    );
    expectDim(
      document.querySelector<HTMLElement>("[data-slot=alert-dialog-overlay]"),
    );
    render(
      <MenuSheet open>
        <MenuSheetContent title="제어">
          <MenuSheetGroup>
            <MenuSheetItem label="수정" />
          </MenuSheetGroup>
        </MenuSheetContent>
      </MenuSheet>,
    );
    expectDim(
      document.querySelector<HTMLElement>("[data-slot=bottom-sheet-overlay]"),
    );
  });

  it("시트 — 키보드가 떠도 딤은 그대로(거울 덮개를 만들지 않는다), 시트만 보이는 영역에 · 내리면 시트 값만 걷는다", async () => {
    render(<Sheet />);
    const overlay = document.querySelector<HTMLElement>(
      "[data-slot=bottom-sheet-overlay]",
    )!;
    const before = overlay.className;
    const bodyChildren = document.body.childElementCount;

    // 숫자 키패드(714 · 410 · 밀림 304) — 시트 아래 변은 보이는 영역 아래 끝(#613), 높이 상한은 보이는 높이의 90%(#612)
    setViewport({ layout: 714, visual: 410, top: 304 });
    await fire(vv, "resize");
    expect(sheet().getAttribute("data-keyboard")).toBe("fit");
    expect(sheet().style.bottom).toBe("0px");
    expect(sheet().style.maxHeight).toBe(`${Math.floor(410 * 0.9)}px`);
    expectDim(overlay, sheet());
    expect(overlay.className).toBe(before);
    expect(band()).toBeNull();
    expect(document.body.childElementCount).toBe(bodyChildren);

    // 한글 키보드(384 · 274) · 밀기만(scroll)도 같다
    setViewport({ layout: 714, visual: 384, top: 274 });
    await fire(vv, "resize");
    await fire(vv, "scroll");
    expect(sheet().style.maxHeight).toBe(`${Math.floor(384 * 0.9)}px`);
    expectDim(overlay, sheet());
    expect(band()).toBeNull();

    setViewport({ layout: 714, visual: 714 });
    await fire(vv, "resize");
    expect(sheet().hasAttribute("data-keyboard")).toBe(false);
    expect(sheet().style.bottom).toBe("");
    expect(sheet().style.maxHeight).toBe("");
    expectDim(overlay, sheet());
    expect(overlay.className).toBe(before);
    expect(document.body.childElementCount).toBe(bodyChildren);
  });

  it("대화상자 — 키보드가 뜨면 가운데만 옮기고 딤은 그대로, 거울 덮개 없음", async () => {
    render(
      <Dialog open form>
        <DialogContent title="거래 추가">
          <DialogBody>
            <input aria-label="금액" />
          </DialogBody>
        </DialogContent>
      </Dialog>,
    );
    const overlay = document.querySelector<HTMLElement>(
      "[data-slot=dialog-overlay]",
    )!;
    const box = document.querySelector<HTMLElement>(
      "[data-slot=dialog-content]",
    )!;
    setViewport({ layout: 1024, visual: 624, top: 100 });
    await fire(vv, "resize");
    expect(box.style.top).toBe(`${100 + 624 / 2}px`);
    expectDim(overlay, box);
    expect(band()).toBeNull();
  });
});
