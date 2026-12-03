// 모달(Bottom Sheet · Dialog · Side Panel)에서 초점이 처음 ↔ 끝을 넘어갈 때 넘어간 칸을 본문 안에 드러낸다.
//
// Radix FocusScope(`loop`)는 넘김을 `focus({ preventScroll: true })` 로 해서 브라우저가 스크롤하지 않는다 — 바닥 단추가 없는
// 조회 창에서 머리 닫기 → Shift+Tab 으로 본문 마지막 칸에 가면 그 칸이 칸 밖에 숨은 채 초점을 받았다(2026-12-02 QA, 412 시트에서
// 칸 146~800 · 칸 1014~1050). 세 본문이 같은 훅(useRevealKeyboardFocus)을 걸어 다음 프레임에 본문만 스크롤하는지 잠근다.
// jsdom 은 배치를 하지 않으니 본문 · 칸의 상자를 심고, 넘김은 Radix 의 키 처리 그대로(닫기 단추에서 Shift+Tab keydown) 일으킨다.
import * as React from "react";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  BottomSheet,
  BottomSheetBody,
  BottomSheetContent,
} from "@/shared/ds/bottom-sheet";
import { Dialog, DialogBody, DialogContent } from "@/shared/ds/dialog";
import { Field } from "@/shared/ds/field";
import { Input } from "@/shared/ds/input";
import { Textarea } from "@/shared/ds/textarea";
import {
  SidePanel,
  SidePanelBody,
  SidePanelContent,
} from "@/shared/ds/side-panel";

import { useRevealKeyboardFocus } from "./use-reveal-keyboard-focus";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let container: HTMLDivElement;
let root: Root;

/** 본문 보이는 칸 100~500 · 칸은 본문 안 자리(위 · 아래, 스크롤 0 기준). */
const BOX = { top: 100, bottom: 500 };
const PLACES: Record<string, { top: number; bottom: number }> = {
  처음: { top: 104, bottom: 140 },
  중간: { top: 300, bottom: 336 },
  끝: { top: 1000, bottom: 1036 },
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
  // 넓은 화면(1280 이상) — Dialog · Side Panel 이 제 모양으로 뜬다. Bottom Sheet 는 폭과 상관없다
  window.matchMedia = ((query: string) => ({
    matches: query.includes("1280px"),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  // 다음 프레임을 바로 돌린다
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    cb(0);
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  document.body.removeAttribute("style");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Object.defineProperty(window, "visualViewport", {
    value: undefined,
    configurable: true,
  });
  await new Promise((r) => setTimeout(r, 100));
});

const render = (node: ReactNode) => act(() => root.render(node));

/** 본문의 스크롤 자리와 상자를 심는다 — 칸의 상자는 스크롤만큼 올라간다. */
function layOut(body: HTMLElement) {
  let scrollTop = 0;
  Object.defineProperty(body, "scrollTop", {
    get: () => scrollTop,
    set: (v: number) => {
      scrollTop = Math.max(0, v);
    },
    configurable: true,
  });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      if (this === body) return DOMRect.fromRect({ y: BOX.top, height: 400 });
      const place = PLACES[this.textContent ?? ""];
      if (place && body.contains(this)) {
        return DOMRect.fromRect({
          y: place.top - scrollTop,
          height: place.bottom - place.top,
        });
      }
      return DOMRect.fromRect({ y: 0, height: 0 });
    },
  );
  return {
    scrollTop: () => scrollTop,
    setScrollTop: (v: number) => (scrollTop = v),
  };
}

const rows = (
  <>
    <button type="button">처음</button>
    <button type="button">중간</button>
    <button type="button">끝</button>
  </>
);

/** 바닥 단추 없는 조회 창 세 가지 — 머리 닫기가 처음, 본문 끝 칸이 마지막 초점 칸이다. */
const SURFACES: Array<{ name: string; slot: string; node: ReactNode }> = [
  {
    name: "Bottom Sheet",
    slot: "bottom-sheet-body",
    node: (
      <BottomSheet open>
        <BottomSheetContent title="거래 상세">
          <BottomSheetBody>{rows}</BottomSheetBody>
        </BottomSheetContent>
      </BottomSheet>
    ),
  },
  {
    name: "Dialog",
    slot: "dialog-body",
    node: (
      <Dialog open>
        <DialogContent title="거래 상세">
          <DialogBody>{rows}</DialogBody>
        </DialogContent>
      </Dialog>
    ),
  },
  {
    name: "Side Panel",
    slot: "side-panel-body",
    node: (
      <SidePanel open>
        <SidePanelContent title="거래 상세">
          <SidePanelBody>{rows}</SidePanelBody>
        </SidePanelContent>
      </SidePanel>
    ),
  },
];

const byText = (text: string) =>
  Array.from(document.querySelectorAll("button")).find(
    (b) => b.textContent === text,
  )!;
const closeButton = (slot: string) =>
  document
    .querySelector(`[data-slot=${slot}]`)!
    .parentElement!.querySelector<HTMLButtonElement>("button[aria-label]")!;

/** 키보드 · 마우스 — 마지막 입력이 무엇이었나. */
const press = (key: string, shiftKey = false) =>
  act(() => {
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent("keydown", { key, shiftKey, bubbles: true }),
    );
  });
const pointer = () =>
  act(() => {
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  });
const focus = (el: HTMLElement) => act(() => el.focus());

describe.each(SURFACES)("$name — 처음 ↔ 끝 넘김", ({ slot, node }) => {
  it("머리 닫기에서 Shift+Tab(Radix 넘김) — 끝 칸 전체가 본문 보이는 칸 안으로", async () => {
    render(node);
    const body = document.querySelector<HTMLElement>(`[data-slot=${slot}]`)!;
    const scroll = layOut(body);
    const close = closeButton(slot);
    expect(close).toBeTruthy();
    await focus(close);
    expect(document.activeElement).toBe(close);

    // Radix 가 preventScroll 로 끝 칸에 초점을 준다 — 브라우저는 스크롤하지 않는다
    await press("Tab", true);
    const last = byText("끝");
    expect(document.activeElement).toBe(last);
    // 끝 칸 아랫변(1036)을 칸 아랫변(500)에 — 가장 가까운 쪽까지만
    expect(scroll.scrollTop()).toBe(536);
    const r = last.getBoundingClientRect();
    expect(r.top).toBeGreaterThanOrEqual(BOX.top);
    expect(r.bottom).toBeLessThanOrEqual(BOX.bottom);
  });

  it("끝에서 처음으로 — 위로 숨은 칸은 윗변을 칸 위에", async () => {
    render(node);
    const body = document.querySelector<HTMLElement>(`[data-slot=${slot}]`)!;
    const scroll = layOut(body);
    scroll.setScrollTop(536);
    await press("Tab");
    await focus(byText("처음"));
    expect(scroll.scrollTop()).toBe(4);
  });

  it("이미 보이는 칸은 움직이지 않는다", async () => {
    render(node);
    const body = document.querySelector<HTMLElement>(`[data-slot=${slot}]`)!;
    const scroll = layOut(body);
    await press("Tab");
    await focus(byText("중간"));
    expect(scroll.scrollTop()).toBe(0);
  });

  it("마우스 · 손가락으로 누른 초점은 본문을 움직이지 않는다", async () => {
    render(node);
    const body = document.querySelector<HTMLElement>(`[data-slot=${slot}]`)!;
    const scroll = layOut(body);
    await press("Tab");
    pointer();
    await focus(byText("끝"));
    expect(scroll.scrollTop()).toBe(0);
  });
});

/** 훅만 건 본문 — 시트 · 대화상자의 키보드 규칙(useKeyboardViewport)이 끼지 않는다. */
function Harness() {
  const ref = React.useRef<HTMLDivElement>(null);
  useRevealKeyboardFocus(ref);
  return (
    <div ref={ref} data-slot="harness-body">
      {rows}
    </div>
  );
}

describe("화면 키보드", () => {
  it("화면 키보드가 떠 있으면 손대지 않는다 — 그때는 useKeyboardViewport 가 드러내고 넣은 스크롤을 기억한다", async () => {
    Object.defineProperty(document.documentElement, "clientHeight", {
      value: 844,
      configurable: true,
    });
    Object.defineProperty(window, "visualViewport", {
      value: Object.assign(new EventTarget(), {
        height: 494,
        offsetTop: 0,
        scale: 1,
      }),
      configurable: true,
    });
    render(<Harness />);
    const body = document.querySelector<HTMLElement>(
      "[data-slot=harness-body]",
    )!;
    const scroll = layOut(body);
    await press("Tab");
    await focus(byText("끝"));
    expect(scroll.scrollTop()).toBe(0);
    delete (document.documentElement as { clientHeight?: number }).clientHeight;
  });

  it("키보드가 없으면 같은 본문이 드러낸다(대조)", async () => {
    render(<Harness />);
    const body = document.querySelector<HTMLElement>(
      "[data-slot=harness-body]",
    )!;
    const scroll = layOut(body);
    await press("Tab");
    await focus(byText("끝"));
    expect(scroll.scrollTop()).toBe(536);
  });
});

/*
 * Field 한 벌 — 초점 요소가 Field 안이면 머리(라벨) → 입력 → 꼬리(설명)까지가 드러낼 상자다. 입력만 보이면 라벨이 머리 밑에
 * 가린다(2026-12-03 QA, 이음 부서 수정 대화상자 1280 — 끝 칸 → Tab 두 번: 넘김으로 머리 닫기, 보통 Tab 으로 첫 칸. 브라우저가
 * 입력만 보이게 scrollTop 52 → 30 에서 멈춰 "한글 이름" 라벨이 위로 숨음). 보통 Tab · Shift+Tab 은 브라우저가 입력을 먼저
 * 스크롤한 뒤라, 그 자리(입력은 보이고 라벨 · 꼬리는 숨은)를 심고 다음 프레임의 보정을 본다.
 */
describe("Field 한 벌 — 라벨부터 꼬리까지", () => {
  /** 본문 보이는 칸 100~500 기준, 스크롤 0 일 때 자리. Field · 입력은 data-place 로 자리를 받는다. */
  const FIELD_PLACES: Record<string, { top: number; bottom: number }> = {
    "위-field": { top: 160, bottom: 260 }, // 라벨 160~184 · 입력 192~232 · 설명 ~260
    "위-input": { top: 192, bottom: 232 },
    "보임-field": { top: 300, bottom: 400 },
    "보임-input": { top: 332, bottom: 372 },
    "아래-field": { top: 440, bottom: 520 }, // 입력 452~492 · 설명 ~520
    "아래-input": { top: 452, bottom: 492 },
    "긴글-field": { top: 600, bottom: 1100 }, // 보이는 칸(400)보다 크다
    "긴글-input": { top: 632, bottom: 1060 },
  };

  function layOutFields(body: HTMLElement) {
    let scrollTop = 0;
    Object.defineProperty(body, "scrollTop", {
      get: () => scrollTop,
      set: (v: number) => {
        scrollTop = Math.max(0, v);
      },
      configurable: true,
    });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        if (this === body) return DOMRect.fromRect({ y: BOX.top, height: 400 });
        const place = FIELD_PLACES[this.getAttribute("data-place") ?? ""];
        if (place && body.contains(this)) {
          return DOMRect.fromRect({
            y: place.top - scrollTop,
            height: place.bottom - place.top,
          });
        }
        return DOMRect.fromRect({ y: 0, height: 0 });
      },
    );
    return {
      scrollTop: () => scrollTop,
      setScrollTop: (v: number) => (scrollTop = v),
    };
  }

  const setUp = () => {
    render(
      <Dialog open>
        <DialogContent title="부서 수정">
          <DialogBody>
            {["위", "보임", "아래"].map((name) => (
              <Field
                key={name}
                label={name}
                description="설명"
                data-place={`${name}-field`}
              >
                <Input data-place={`${name}-input`} />
              </Field>
            ))}
            <Field label="긴 글" data-place="긴글-field">
              <Textarea data-place="긴글-input" />
            </Field>
          </DialogBody>
        </DialogContent>
      </Dialog>,
    );
    return layOutFields(
      document.querySelector<HTMLElement>("[data-slot=dialog-body]")!,
    );
  };
  const control = (name: string) =>
    document.querySelector<HTMLElement>(`[data-place=${name}-input]`)!;
  const fieldBox = (name: string) =>
    document
      .querySelector<HTMLElement>(`[data-place=${name}-field]`)!
      .getBoundingClientRect();

  it("보통 Tab — 입력은 보여도 라벨이 위로 숨었으면 Field 윗변을 칸 위에(QA 재현)", async () => {
    const scroll = setUp();
    // 브라우저가 입력만 보이게 멈춘 자리 — 라벨 80 은 칸 위 100 밖, 입력 112 는 안
    scroll.setScrollTop(80);
    await press("Tab");
    await focus(control("위"));
    expect(scroll.scrollTop()).toBe(60);
    expect(fieldBox("위").top).toBeGreaterThanOrEqual(BOX.top);
  });

  it("Shift+Tab 으로 위 Field — 라벨까지 보인다", async () => {
    const scroll = setUp();
    scroll.setScrollTop(80);
    await press("Tab");
    await focus(control("보임"));
    expect(scroll.scrollTop()).toBe(80);
    await press("Tab", true);
    await focus(control("위"));
    expect(scroll.scrollTop()).toBe(60);
  });

  it("아래 Field — 입력은 보여도 꼬리(설명)가 숨었으면 Field 아랫변을 칸 아래에", async () => {
    const scroll = setUp();
    await press("Tab");
    await focus(control("아래"));
    expect(scroll.scrollTop()).toBe(20);
    expect(fieldBox("아래").bottom).toBeLessThanOrEqual(BOX.bottom);
  });

  it("Field 가 보이는 칸보다 크면(긴 Textarea) 입력 요소 기준 — 입력 위를 칸 위에", async () => {
    const scroll = setUp();
    await press("Tab");
    await focus(control("긴글"));
    // 입력(428)도 칸(400)보다 커 입력 윗변 632 를 칸 위 100 에 — Field 윗변 600 이 아니다
    expect(scroll.scrollTop()).toBe(532);
  });

  it("Field 한 벌이 이미 보이면 움직이지 않는다", async () => {
    const scroll = setUp();
    scroll.setScrollTop(10);
    await press("Tab");
    await focus(control("보임"));
    expect(scroll.scrollTop()).toBe(10);
  });

  it("마우스 · 손가락으로 누른 초점은 라벨이 숨어 있어도 움직이지 않는다", async () => {
    const scroll = setUp();
    scroll.setScrollTop(80);
    pointer();
    await focus(control("위"));
    expect(scroll.scrollTop()).toBe(80);
  });
});
