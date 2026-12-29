// Bottom Sheet 의 동작 — 모양 · 색은 scripts/check-ds-spec.mjs 가 크로미움에서 스펙 값과 맞춘다.
import * as React from "react";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Button } from "@/shared/ds/button";
import { SnackbarProvider } from "@/shared/ds/snackbar";
import {
  CLOSING_INERT,
  __resetClosingSurfaceForTest,
} from "@/shared/ds/overlay/closing-surface";

import {
  BottomSheet,
  BottomSheetBody,
  BottomSheetContent,
  BottomSheetFooter,
  BottomSheetTrigger,
} from "./bottom-sheet";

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
  window.history.replaceState(null, "");
  // 1280 미만(시트) — jsdom 에는 matchMedia 가 없다
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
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

const render = (node: ReactNode) => act(() => root.render(node));
const tick = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });

// vaul 이 넣은 CSS 의 내려가는 모션을 jsdom 은 끝내지 않는다 — Radix 가 animationend 를 기다리다 시트를 치우지 못한다.
// 모션이 끝났다고 알려 준다(시트 · 딤)
const settle = () =>
  act(async () => {
    for (const el of document.querySelectorAll<HTMLElement>(
      "[data-state=closed]",
    )) {
      const e = new Event("animationend", { bubbles: true });
      Object.assign(e, { animationName: getComputedStyle(el).animationName });
      el.dispatchEvent(e);
    }
    await new Promise((r) => setTimeout(r, 0));
  });

const sheet = () =>
  document.querySelector<HTMLElement>("[data-slot=bottom-sheet-content]");
const overlay = () =>
  document.querySelector<HTMLElement>("[data-slot=bottom-sheet-overlay]");
const closeButton = () =>
  document.querySelector<HTMLButtonElement>("[data-slot=bottom-sheet-close]");
const byText = (text: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find(
    (b) => b.textContent === text,
  )!;

function key(el: Element, k: string) {
  act(() => {
    el.dispatchEvent(
      new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }),
    );
  });
}
const pointerDown = (el: Element) =>
  act(() => {
    el.dispatchEvent(
      new MouseEvent("pointerdown", { bubbles: true, cancelable: true }),
    );
  });

function Sheet({
  form,
  dirty,
  dismissible,
  description,
  showCloseButton,
  snapPoints,
  onOpenChange,
  scrollFog,
  fixedHeight,
}: {
  form?: boolean;
  dirty?: boolean;
  dismissible?: boolean;
  description?: string;
  showCloseButton?: boolean;
  snapPoints?: string[];
  onOpenChange?: (open: boolean) => void;
  scrollFog?: boolean;
  fixedHeight?: boolean;
}) {
  return (
    <>
      <BottomSheet
        form={form}
        dirty={dirty}
        dismissible={dismissible}
        snapPoints={snapPoints}
        onOpenChange={onOpenChange}
      >
        <BottomSheetTrigger>열기</BottomSheetTrigger>
        <BottomSheetContent
          title="기간"
          description={description}
          showCloseButton={showCloseButton}
          fixedHeight={fixedHeight}
        >
          <BottomSheetBody scrollFog={scrollFog}>
            <input aria-label="메모" />
          </BottomSheetBody>
          <BottomSheetFooter>
            <Button variant="neutralWeak">초기화</Button>
            <Button>적용</Button>
          </BottomSheetFooter>
        </BottomSheetContent>
      </BottomSheet>
      <p data-testid="behind">뒤 화면</p>
    </>
  );
}

function open() {
  const trigger = byText("열기");
  act(() => {
    trigger.focus();
    trigger.click();
  });
}

describe("역할 · 이름 · 설명", () => {
  it("role=dialog + aria-modal, 제목 aria-labelledby · 설명 aria-describedby", async () => {
    render(<Sheet description="고른 기간의 거래만 보여요." />);
    open();
    await tick();
    const s = sheet()!;
    expect(s.getAttribute("role")).toBe("dialog");
    expect(s.getAttribute("aria-modal")).toBe("true");
    expect(
      document.getElementById(s.getAttribute("aria-labelledby")!)?.textContent,
    ).toBe("기간");
    expect(
      document.getElementById(s.getAttribute("aria-describedby")!)?.textContent,
    ).toBe("고른 기간의 거래만 보여요.");
  });

  it("설명이 없으면 aria-describedby 를 걷는다", async () => {
    render(<Sheet />);
    open();
    await tick();
    expect(sheet()!.hasAttribute("aria-describedby")).toBe(false);
  });

  it("닫기 버튼 이름은 '닫기', 손잡이는 없다(스냅 높이가 없으면)", async () => {
    render(<Sheet />);
    open();
    await tick();
    expect(closeButton()!.getAttribute("aria-label")).toBe("닫기");
    expect(
      document.querySelector("[data-slot=bottom-sheet-handle]"),
    ).toBeNull();
  });

  it("닫기 버튼을 끌 수 있고, 그러면 제목 오른쪽을 비우지 않는다", async () => {
    render(<Sheet showCloseButton={false} />);
    open();
    await tick();
    expect(closeButton()).toBeNull();
    expect(
      document.querySelector("[data-slot=bottom-sheet-title]")!.className,
    ).not.toContain("pr-x10");
  });

  it("제목은 닫기 버튼이 있으면 오른쪽 64 를 비운다", async () => {
    render(<Sheet />);
    open();
    await tick();
    expect(
      document.querySelector("[data-slot=bottom-sheet-title]")!.className,
    ).toContain("pr-x10");
  });
});

describe("닫는 길", () => {
  it("닫기 버튼은 닫는다", async () => {
    const onOpenChange = vi.fn();
    render(<Sheet onOpenChange={onOpenChange} />);
    open();
    await tick();
    act(() => closeButton()!.click());
    await tick();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("Esc 는 닫는다", async () => {
    const onOpenChange = vi.fn();
    render(<Sheet onOpenChange={onOpenChange} />);
    open();
    await tick();
    key(sheet()!, "Escape");
    await tick();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("조회 · 고르기 시트는 바깥(딤)을 누르면 닫는다", async () => {
    const onOpenChange = vi.fn();
    render(<Sheet onOpenChange={onOpenChange} />);
    open();
    await tick();
    onOpenChange.mockClear();
    pointerDown(overlay()!);
    await tick();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("입력 폼(form)은 바깥(딤)을 눌러도 닫지 않는다", async () => {
    const onOpenChange = vi.fn();
    render(<Sheet form onOpenChange={onOpenChange} />);
    open();
    await tick();
    onOpenChange.mockClear();
    pointerDown(overlay()!);
    await tick();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(sheet()).not.toBeNull();
  });

  it("dismissible=false(휠 시트)는 바깥(딤)을 눌러도 닫지 않고, 닫기 버튼은 닫는다", async () => {
    const onOpenChange = vi.fn();
    render(<Sheet dismissible={false} onOpenChange={onOpenChange} />);
    open();
    await tick();
    onOpenChange.mockClear();
    pointerDown(overlay()!);
    await tick();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(sheet()).not.toBeNull();
    act(() => closeButton()!.click());
    await tick();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("dismissible=false 여도 Esc · 뒤로 가기(popstate)는 닫는다", async () => {
    const onOpenChange = vi.fn();
    render(<Sheet dismissible={false} onOpenChange={onOpenChange} />);
    open();
    await tick();
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await tick();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    onOpenChange.mockClear();
    open();
    await tick();
    act(() => {
      sheet()!.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    await tick();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("뒤로 가기(popstate)는 닫는다", async () => {
    const onOpenChange = vi.fn();
    render(<Sheet onOpenChange={onOpenChange} />);
    open();
    await tick();
    expect(window.history.state?.grooOverlayBack).toBe(true);
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await tick();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });
});

describe("바뀐 값이 있으면 닫기 전에 묻는다", () => {
  it("dirty 에서 닫기 버튼 — 확인창이 뜨고 시트는 그대로", async () => {
    const onOpenChange = vi.fn();
    render(<Sheet form dirty onOpenChange={onOpenChange} />);
    open();
    await tick();
    onOpenChange.mockClear();
    act(() => closeButton()!.click());
    await tick();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(sheet()).not.toBeNull();
    const alert = document.querySelector("[role=alertdialog]")!;
    expect(alert.textContent).toContain("작성한 내용이 사라져요");
  });

  it("[계속 작성] 은 그대로 두고 초점을 묻기 전 자리로 돌린다", async () => {
    render(<Sheet form dirty />);
    open();
    await tick();
    const input = document.querySelector<HTMLInputElement>("input")!;
    act(() => input.focus());
    act(() => closeButton()!.click());
    await tick();
    act(() => byText("계속 작성").click());
    await tick();
    expect(sheet()).not.toBeNull();
    expect(document.activeElement).toBe(input);
  });

  it("[나가기] 는 시트를 닫는다", async () => {
    const onOpenChange = vi.fn();
    render(<Sheet form dirty onOpenChange={onOpenChange} />);
    open();
    await tick();
    act(() => closeButton()!.click());
    await tick();
    act(() => byText("나가기").click());
    await tick();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    await settle();
    expect(sheet()).toBeNull();
  });

  it("바뀐 값이 없으면 바로 닫는다", async () => {
    render(<Sheet form />);
    open();
    await tick();
    act(() => closeButton()!.click());
    await tick();
    expect(document.querySelector("[role=alertdialog]")).toBeNull();
    await settle();
    expect(sheet()).toBeNull();
  });
});

describe("초점 · 모달", () => {
  it("열면 초점이 시트로, 닫으면 연 자리(트리거)로", async () => {
    render(<Sheet />);
    open();
    await tick();
    expect(document.activeElement).toBe(sheet());
    act(() => closeButton()!.click());
    await settle();
    await tick();
    expect(document.activeElement).toBe(byText("열기"));
  });

  it("부모가 open 을 둔 채 시트를 통째로 지워 닫아도 연 줄로 초점이 돌아온다(가계부 상세 — I-wrap-b5 1-b)", async () => {
    const Host = () => {
      const [shown, setShown] = React.useState(false);
      return (
        <>
          <button
            type="button"
            data-testid="row"
            onClick={() => setShown(true)}
          >
            줄
          </button>
          {shown && (
            <BottomSheet open onOpenChange={(o) => !o && setShown(false)}>
              <BottomSheetContent title="상세">
                <BottomSheetBody>본문</BottomSheetBody>
              </BottomSheetContent>
            </BottomSheet>
          )}
        </>
      );
    };
    render(<Host />);
    const row = document.querySelector<HTMLElement>("[data-testid=row]")!;
    act(() => row.focus());
    act(() => row.click());
    await tick();
    expect(document.activeElement).toBe(sheet());
    act(() => {
      sheet()!.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    await settle();
    await tick();
    await tick();
    expect(document.activeElement).toBe(row);
  });

  it("뒤 화면을 보조 기술에서 숨기고 스크롤을 잠근다", async () => {
    render(<Sheet />);
    open();
    await tick();
    expect(
      document.querySelector("[data-testid=behind]")!.closest("[aria-hidden]"),
    ).not.toBeNull();
    expect(document.body.hasAttribute("data-scroll-locked")).toBe(true);
  });

  it("열린 동안 Tab 이 시트 안을 돈다", async () => {
    render(<Sheet />);
    open();
    await tick();
    const last = byText("적용");
    act(() => last.focus());
    key(last, "Tab");
    expect(sheet()!.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(last);
  });
});

describe("본문 · 바닥 · 손잡이", () => {
  it("scrollFog 면 위 20 · 아래 80 여백(마스크는 Scroll Fog 가 건다 — jsdom 에는 토큰이 없다)", async () => {
    render(<Sheet scrollFog />);
    open();
    await tick();
    const body = document.querySelector<HTMLElement>(
      "[data-slot=bottom-sheet-body]",
    )!;
    expect(body.getAttribute("data-scroll-fog")).toBe("overlayBody");
    expect(body.className).toContain("pb-[80px]");
    expect(body.className).toContain("pt-[20px]");
  });

  it("scrollFog 가 없으면 본문 끝 여백은 맨 끝일 때만(last:pb-x4)", async () => {
    render(<Sheet />);
    open();
    await tick();
    const body = document.querySelector<HTMLElement>(
      "[data-slot=bottom-sheet-body]",
    )!;
    expect(body.className).toContain("last:pb-x4");
    expect(body.hasAttribute("data-scroll-fog")).toBe(false);
  });

  it("바닥 버튼은 Button large 48 이고 반씩 나눠 가진다 — 라벨이 반 폭을 넘으면 세로로 쌓는다(ResponsivePair)", async () => {
    render(<Sheet />);
    open();
    await tick();
    expect(byText("적용").className).toContain("h-[48px]");
    expect(byText("초기화").className).toContain("h-[48px]");
    expect(
      document.querySelector("[data-slot=bottom-sheet-footer]")!.className,
    ).toMatch(/flex-wrap-reverse.*\[&>\*\]:grow/);
  });

  it("바닥은 스낵바가 피할 자리다 — 띠가 바닥 버튼 윗변 위 8 에 선다(--snackbar-avoid = 바닥 높이)", async () => {
    vi.spyOn(document.documentElement, "clientHeight", "get").mockReturnValue(
      800,
    );
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      top: 700,
      width: 360,
      height: 100,
    } as DOMRect);
    render(
      <SnackbarProvider>
        <Sheet />
      </SnackbarProvider>,
    );
    open();
    await tick();
    const region = document.querySelector<HTMLElement>(
      "[data-slot=snackbar-region]",
    )!;
    expect(region.style.getPropertyValue("--snackbar-avoid")).toBe("100px");
  });

  it("스냅 높이가 있으면 손잡이를 달고 보조 기술에서 숨긴다 — 누르면 다음 높이, 마지막에서 닫는다", async () => {
    const onOpenChange = vi.fn();
    render(
      <Sheet snapPoints={["300px", "500px"]} onOpenChange={onOpenChange} />,
    );
    open();
    await tick();
    const handle = document.querySelector<HTMLElement>(
      "[data-slot=bottom-sheet-handle]",
    )!;
    expect(handle.getAttribute("aria-hidden")).toBe("true");
    act(() => handle.click()); // 300 → 500
    await tick();
    expect(sheet()).not.toBeNull();
    act(() => handle.click()); // 가장 높은 높이 — 닫는다
    await tick();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("form 이면 스냅 높이를 쓰지 않는다 — 손잡이가 없다", async () => {
    render(<Sheet form snapPoints={["300px", "500px"]} />);
    open();
    await tick();
    expect(
      document.querySelector("[data-slot=bottom-sheet-handle]"),
    ).toBeNull();
  });
});

describe("높이 고정(fixedHeight — 검색 시트)", () => {
  it("fixedHeight 면 처음부터 화면 높이의 90% 로 고정하고 손잡이는 달지 않는다", async () => {
    render(<Sheet fixedHeight />);
    open();
    await tick();
    expect(sheet()!.className.split(" ")).toContain("h-[90dvh]");
    // 내용만큼 줄지 않을 뿐 상한은 그대로(키보드가 뜨면 useKeyboardViewport 가 보이는 높이의 90% 로 박는다)
    expect(sheet()!.className.split(" ")).toContain("max-h-[90dvh]");
    expect(
      document.querySelector("[data-slot=bottom-sheet-handle]"),
    ).toBeNull();
    // DOM 속성으로 새지 않는다
    expect(sheet()!.hasAttribute("fixedheight")).toBe(false);
  });

  it("기본(fixedHeight 없음)은 내용만큼 — 높이를 박지 않는다", async () => {
    render(<Sheet />);
    open();
    await tick();
    expect(sheet()!.className.split(" ")).not.toContain("h-[90dvh]");
  });
});

describe("띄울 자리 · 모달 끄기", () => {
  it("container 를 주고 modal={false} 면 그 안에 열리고 뒤 화면을 숨기지 않는다", async () => {
    const place = document.createElement("div");
    document.body.appendChild(place);
    render(
      <>
        <BottomSheet open modal={false} container={place}>
          <BottomSheetContent title="기간">
            <BottomSheetBody>본문</BottomSheetBody>
          </BottomSheetContent>
        </BottomSheet>
        <p data-testid="behind">뒤 화면</p>
      </>,
    );
    await tick();
    expect(place.contains(sheet())).toBe(true);
    expect(place.contains(overlay())).toBe(true);
    expect(
      document.querySelector("[data-testid=behind]")!.closest("[aria-hidden]"),
    ).toBeNull();
    expect(document.body.hasAttribute("data-scroll-locked")).toBe(false);
    place.remove();
  });
});

// F-1 — 문서가 스크롤하는 폰: vaul 의 iOS 잠금은 Trigger 로 열 때만 켜져 문서 스크롤을 0 으로 보냈다 되돌린다. 꺼 둔다
describe("Trigger 로 연 시트는 iOS 에서도 문서 스크롤을 건드리지 않는다", () => {
  const spoof = (key: "platform" | "userAgent", value: string) => {
    const prev = Object.getOwnPropertyDescriptor(navigator, key);
    Object.defineProperty(navigator, key, { configurable: true, value });
    return () => {
      if (prev) Object.defineProperty(navigator, key, prev);
      else delete (navigator as unknown as Record<string, unknown>)[key];
    };
  };

  it("window.scrollTo 를 부르지 않고 body 를 position:fixed 로 만들지 않는다(isIOS · isSafari 참)", async () => {
    const restore = [
      spoof("platform", "iPhone"),
      spoof(
        "userAgent",
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
      ),
    ];
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    try {
      render(<Sheet />);
      await tick();
      act(() => byText("열기")!.click());
      await tick();
      // 부정 대기 — "scrollTo 를 부르지 않는다" 는 설 조건이 없어 vaul 의 툴바 보정 타이머(300ms)를 넘겨 자고 본다
      await new Promise((r) => setTimeout(r, 400));
      expect(sheet()).not.toBeNull();
      expect(scrollTo).not.toHaveBeenCalled();
      expect(document.body.style.position).not.toBe("fixed");
      expect(document.body.style.top).toBe("");
    } finally {
      scrollTo.mockRestore();
      restore.forEach((r) => r());
    }
  });
});

/*
 * QA(iPhone 17 Pro · Safari 26, dev f70e3f87) — 시트를 [×] 로 닫은 직후(0.3초 안) 하단 탭을 누르면 첫 탭이 씹혔다(홈에 그대로,
 * 두 번째 탭에 이동). 내려가는 200ms 동안 딤(Radix 인라인 pointer-events: auto)이 누름을 받고 body 는 pointer-events: none 으로
 * 남았다. 반대로 예전 QA #14 · #36 · #37 · #57 — [저장] 따닥의 두 번째 탭이 사라지는 시트를 지나 뒤 화면(하단 탭)을 누르면 안
 * 된다. 둘 다 아니게: 다른 자리의 첫 탭은 정확히 한 번 동작하고, 닫은 자리의 따닥만 삼킨다(overlay/closing-surface.ts).
 * jsdom 은 히트 테스트가 없어 "어디에 떨어지나" 는 뒤 화면 요소에 직접 쏘고, 딤 · 몸통이 누름을 흘리는지는 클래스로 본다.
 */
describe("닫히는 동안 — 첫 탭은 한 번, 닫은 자리의 따닥만 삼킨다", () => {
  let now = 1_000_000;
  beforeEach(() => {
    __resetClosingSurfaceForTest();
    now = 1_000_000;
    // vaul 이 시트 안 pointerdown 에서 잡는다 — jsdom 에는 없다
    Element.prototype.setPointerCapture ??= () => {};
    Element.prototype.releasePointerCapture ??= () => {};
    vi.spyOn(Date, "now").mockImplementation(() => now);
  });
  afterEach(() => vi.restoreAllMocks());

  // 손가락 한 번 — 포인터(터치) → 호환 마우스 → click(detail 1)
  function tap(el: Element, x: number, y: number) {
    const at = { bubbles: true, cancelable: true, clientX: x, clientY: y };
    act(() => {
      el.dispatchEvent(
        new PointerEvent("pointerdown", { ...at, pointerType: "touch" }),
      );
      el.dispatchEvent(
        new PointerEvent("pointerup", { ...at, pointerType: "touch" }),
      );
      el.dispatchEvent(new MouseEvent("mousedown", { ...at, detail: 1 }));
      el.dispatchEvent(new MouseEvent("mouseup", { ...at, detail: 1 }));
      el.dispatchEvent(new MouseEvent("click", { ...at, detail: 1 }));
    });
  }

  function Screen({ onTab }: { onTab: () => void }) {
    return (
      <>
        <Sheet />
        <a
          href="/desk/expense"
          data-testid="tab"
          onClick={(e) => {
            e.preventDefault();
            onTab();
          }}
        >
          가계부
        </a>
      </>
    );
  }
  const tab = () => document.querySelector("[data-testid=tab]")!;
  // [×] 는 오른쪽 위(360, 40), 하단 탭은 아래(200, 780)
  const CLOSE = [360, 40] as const;
  const TAB = [200, 780] as const;

  it("[×] 로 닫으면 내려가는 동안 딤 · 시트는 누름을 흘리고 body 막기도 풀린다", async () => {
    render(<Screen onTab={() => {}} />);
    open();
    await tick();
    expect(document.body.style.pointerEvents).toBe("none"); // 열린 동안은 Radix 가 뒤 화면을 막는다
    tap(closeButton()!, ...CLOSE);
    await tick();
    // 아직 내려가는 중(애니메이션이 끝나기 전)
    expect(sheet()?.dataset.state).toBe("closed");
    expect(overlay()?.dataset.state).toBe("closed");
    expect(sheet()!.className).toContain(CLOSING_INERT);
    expect(overlay()!.className).toContain(CLOSING_INERT);
    expect(document.body.style.pointerEvents).not.toBe("none");
  });

  it("닫자마자 다른 자리(하단 탭)를 누르면 첫 탭이 정확히 한 번 동작한다", async () => {
    const onTab = vi.fn();
    render(<Screen onTab={onTab} />);
    open();
    await tick();
    tap(closeButton()!, ...CLOSE);
    await tick();
    now += 150;
    tap(tab(), ...TAB);
    expect(onTab).toHaveBeenCalledTimes(1);
  });

  it("[저장] 따닥처럼 닫은 자리에 곧바로 온 두 번째 탭은 뒤 화면에 닿지 않는다 — 그 다음 탭은 동작한다", async () => {
    const onTab = vi.fn();
    render(<Screen onTab={onTab} />);
    open();
    await tick();
    // 시트 바닥 [적용] 자리(하단 탭 바로 위)를 눌러 닫았다고 본다 — 닫은 누름의 자리가 하단 탭 근처
    tap(closeButton()!, ...TAB);
    await tick();
    now += 180;
    tap(tab(), TAB[0] + 6, TAB[1] - 8); // 따닥의 두 번째 — 삼킨다
    expect(onTab).not.toHaveBeenCalled();
    now += 400;
    tap(tab(), ...TAB); // 따로 누른 탭 — 동작한다
    expect(onTab).toHaveBeenCalledTimes(1);
  });

  it("닫은 지 FOLLOW_UP 이 지난 같은 자리 · 키보드로 누른 것은 삼키지 않는다", async () => {
    const onTab = vi.fn();
    render(<Screen onTab={onTab} />);
    open();
    await tick();
    tap(closeButton()!, ...TAB);
    await tick();
    // 키보드(Enter) 의 click 은 detail 0
    act(() => {
      tab().dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true }),
      );
    });
    expect(onTab).toHaveBeenCalledTimes(1);
    now += 600;
    tap(tab(), ...TAB);
    expect(onTab).toHaveBeenCalledTimes(2);
  });

  it("시트 위 확인창만 닫히면(계속 작성) 열린 시트의 뒤 화면 막기는 그대로다", async () => {
    render(<Sheet form dirty />);
    open();
    await tick();
    act(() => closeButton()!.click());
    await tick();
    act(() => byText("계속 작성").click());
    await tick();
    expect(sheet()?.dataset.state).toBe("open");
    expect(document.body.style.pointerEvents).toBe("none");
  });
});

// 머리 아래 16 나누기(groo-design#276) — 머리 바로 아래(머리 동작 · 닫기 버튼 건너)가 끝 흐림 없는 본문이면 머리 12 + 본문 위 안쪽 4.
// 조건은 선택자(:has · 형제)라 jsdom 이 계산된 스타일을 주지 않는다 — 클래스의 선택자 변형이 이 DOM 에 맞는지를 matches 로 본다
// (`[&:has(+X)]:pb-x3` 의 & 를 그 요소로 바꿔 element.matches)
function applies(el: Element, utility: string) {
  const sels = el.className
    .split(/\s+/)
    .filter((c) => c.startsWith("[") && c.endsWith(`]:${utility}`))
    .map((c) => c.slice(1, -(utility.length + 2)));
  el.setAttribute("data-probe", "");
  try {
    return sels.some((s) => el.matches(s.replace(/&/g, "[data-probe]")));
  } finally {
    el.removeAttribute("data-probe");
  }
}

describe("머리 아래 16 나누기(머리 12 + 본문 위 안쪽 4)", () => {
  function Split({
    scrollFog,
    showCloseButton,
    headerAction,
    between,
  }: {
    scrollFog?: boolean;
    showCloseButton?: boolean;
    headerAction?: boolean;
    between?: boolean;
  }) {
    return (
      <BottomSheet open onOpenChange={() => {}}>
        <BottomSheetContent
          title="기간"
          showCloseButton={showCloseButton}
          headerAction={
            headerAction ? <Button aria-label="더보기">⋮</Button> : undefined
          }
        >
          {between && <div data-testid="between">사이 칸</div>}
          <BottomSheetBody scrollFog={scrollFog}>
            <Button>첫 줄</Button>
          </BottomSheetBody>
          <BottomSheetFooter>
            <Button>적용</Button>
          </BottomSheetFooter>
        </BottomSheetContent>
      </BottomSheet>
    );
  }
  const header = () =>
    document.querySelector<HTMLElement>("[data-slot=bottom-sheet-header]")!;
  const body = () =>
    document.querySelector<HTMLElement>("[data-slot=bottom-sheet-body]")!;

  it.each([
    ["닫기 버튼 건너", {}],
    ["닫기 버튼 없이 바로", { showCloseButton: false }],
    ["머리 동작 · 닫기 버튼 건너", { headerAction: true }],
    ["머리 동작만 건너", { headerAction: true, showCloseButton: false }],
  ])(
    "머리 바로 아래 끝 흐림 없는 본문(%s) — 머리 아래 12 · 본문 위 4 · 스크롤 여유 위 4",
    async (_, props) => {
      render(<Split {...props} />);
      await tick();
      expect(header().className).toMatch(/(^|\s)pb-x4(\s|$)/);
      expect(applies(header(), "pb-x3")).toBe(true);
      expect(applies(body(), "pt-x1")).toBe(true);
      // 스크롤 여유 위 4 는 조건 선택자가 아니라 늘 건다(groo-design#281)
      expect(body().className.split(/\s+/)).toContain("scroll-pt-x1");
    },
  );

  it("끝 흐림 본문은 나누지 않는다 — 머리 아래 16 그대로 · 본문 위 20", async () => {
    render(<Split scrollFog />);
    await tick();
    expect(applies(header(), "pb-x3")).toBe(false);
    expect(applies(body(), "pt-x1")).toBe(false);
    expect(body().className).toContain("pt-[20px]");
  });

  it("머리와 본문 사이에 다른 칸이 있으면 나누지 않는다 — 스크롤 여유 위 4 는 그래도 둔다(groo-design#281)", async () => {
    render(<Split between />);
    await tick();
    expect(applies(header(), "pb-x3")).toBe(false);
    expect(applies(body(), "pt-x1")).toBe(false);
    expect(body().className.split(/\s+/)).toContain("scroll-pt-x1");
  });
});

// 바닥 위 12 나누기(groo-design#279) — 끝 흐림 없는 본문 바로 아래가 바닥이면 본문 아래 안쪽 4 + 바닥 8. 키보드로 마지막 줄까지
// 내려가도 초점 고리가 스크롤 칸 아래 끝에 잘리지 않는다. 스크롤 여유 아래 4 는 바닥이 있든 없든(끝 흐림 없는 본문)
describe("바닥 위 12 나누기(본문 아래 안쪽 4 + 바닥 8)", () => {
  function Split({
    scrollFog,
    footer = true,
    between,
  }: {
    scrollFog?: boolean;
    footer?: boolean;
    between?: boolean;
  }) {
    return (
      <BottomSheet open onOpenChange={() => {}}>
        <BottomSheetContent title="기간">
          <BottomSheetBody scrollFog={scrollFog}>
            <Button>끝 줄</Button>
          </BottomSheetBody>
          {between && <div data-testid="between">사이 칸</div>}
          {footer && (
            <BottomSheetFooter>
              <Button>적용</Button>
            </BottomSheetFooter>
          )}
        </BottomSheetContent>
      </BottomSheet>
    );
  }
  const body = () =>
    document.querySelector<HTMLElement>("[data-slot=bottom-sheet-body]")!;
  const footer = () =>
    document.querySelector<HTMLElement>("[data-slot=bottom-sheet-footer]")!;
  const has = (el: Element, cls: string) =>
    new RegExp(`(^|\\s)${cls.replace(/[[\]]/g, "\\$&")}(\\s|$)`).test(
      el.className,
    );

  it("끝 흐림 없는 본문 바로 아래 바닥 — 본문 아래 4 · 바닥 위 8 · 스크롤 여유 아래 4", async () => {
    render(<Split />);
    await tick();
    expect(applies(body(), "pb-x1")).toBe(true);
    expect(has(body(), "scroll-pb-x1")).toBe(true);
    expect(has(footer(), "pt-x3")).toBe(true);
    expect(applies(footer(), "pt-x2")).toBe(true);
  });

  it("바닥이 없으면 본문 아래 16(맨 끝) 그대로 · 스크롤 여유 아래 4", async () => {
    render(<Split footer={false} />);
    await tick();
    expect(body().className).toContain("last:pb-x4");
    expect(applies(body(), "pb-x1")).toBe(false);
    expect(has(body(), "scroll-pb-x1")).toBe(true);
  });

  it("끝 흐림 본문은 나누지 않는다 — 본문 아래 80 · 바닥 위 12 그대로", async () => {
    render(<Split scrollFog />);
    await tick();
    expect(applies(body(), "pb-x1")).toBe(false);
    expect(has(body(), "scroll-pb-x1")).toBe(false);
    expect(body().className).toContain("pb-[80px]");
    expect(body().className).toContain("scroll-pb-[80px]");
    expect(has(footer(), "pt-x3")).toBe(true);
    expect(applies(footer(), "pt-x2")).toBe(false);
  });

  it("본문과 바닥 사이에 다른 칸이 있으면 나누지 않는다", async () => {
    render(<Split between />);
    await tick();
    expect(applies(body(), "pb-x1")).toBe(false);
    expect(applies(footer(), "pt-x2")).toBe(false);
  });
});
