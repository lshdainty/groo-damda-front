// Side Panel 의 동작 — 모양 · 색은 scripts/check-ds-spec.mjs 가 크로미움에서 스펙 값과 맞춘다.
// 여기서는 검사기가 재지 못하는 것(문장으로 된 값의 클래스 · 역할 · 닫는 길 · 초점)을 본다.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Button } from "@/shared/ds/button";
import { SnackbarProvider } from "@/shared/ds/snackbar";

import {
  SidePanel,
  SidePanelBody,
  SidePanelContent,
  SidePanelFooter,
  SidePanelTrigger,
} from "./side-panel";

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
  window.matchMedia = ((query: string) => ({
    matches: query.includes("1280px"),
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

const panel = () =>
  document.querySelector<HTMLElement>("[data-slot=side-panel-content]");
const overlay = () =>
  document.querySelector<HTMLElement>("[data-slot=side-panel-overlay]");
const closeButton = () =>
  document.querySelector<HTMLButtonElement>("[data-slot=side-panel-close]");
const header = () =>
  document.querySelector<HTMLElement>("[data-slot=side-panel-header]");
const body = () =>
  document.querySelector<HTMLElement>("[data-slot=side-panel-body]");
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

function Panel({
  size,
  description = "이번 달 거래예요.",
  showCloseButton,
  onOpenChange,
}: {
  size?: "small" | "medium" | "large";
  description?: string;
  showCloseButton?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  return (
    <>
      <SidePanel onOpenChange={onOpenChange}>
        <SidePanelTrigger>열기</SidePanelTrigger>
        <SidePanelContent
          title="거래 상세"
          description={description}
          size={size}
          showCloseButton={showCloseButton}
        >
          <SidePanelBody>
            <input aria-label="메모" />
          </SidePanelBody>
          <SidePanelFooter>
            <Button variant="neutralWeak">취소</Button>
            <Button>저장</Button>
          </SidePanelFooter>
        </SidePanelContent>
      </SidePanel>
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

describe("역할 · 이름 · 모양", () => {
  it("role=dialog + aria-modal, 제목 aria-labelledby · 설명 aria-describedby", async () => {
    render(<Panel />);
    open();
    await tick();
    const p = panel()!;
    expect(p.getAttribute("role")).toBe("dialog");
    expect(p.getAttribute("aria-modal")).toBe("true");
    expect(
      document.getElementById(p.getAttribute("aria-labelledby")!)?.textContent,
    ).toBe("거래 상세");
    expect(
      document.getElementById(p.getAttribute("aria-describedby")!)?.textContent,
    ).toBe("이번 달 거래예요.");
  });

  it("설명이 없으면 aria-describedby 를 걷는다", async () => {
    render(
      <SidePanel defaultOpen>
        <SidePanelContent title="거래 상세">
          <SidePanelBody>본문</SidePanelBody>
        </SidePanelContent>
      </SidePanel>,
    );
    await tick();
    expect(panel()!.hasAttribute("aria-describedby")).toBe(false);
    expect(
      document.querySelector("[data-slot=side-panel-description]"),
    ).toBeNull();
  });

  it("오른쪽 끝 · 높이 전체(dvh) · 화면의 80% 까지 · 아래 안전 영역 — 문장으로 된 값", async () => {
    render(<Panel />);
    open();
    await tick();
    const cls = panel()!.className;
    expect(panel()!.dataset.side).toBe("right");
    expect(cls).toContain("right-0");
    expect(cls).toContain("h-dvh");
    expect(cls).toContain("max-w-[calc(80%+env(safe-area-inset-right))]");
    expect(cls).toContain("pb-[env(safe-area-inset-bottom)]");
  });

  it("크기 — small 480 · medium 720(기본) · large 960", async () => {
    for (const [size, px] of [
      [undefined, 720],
      ["small", 480],
      ["large", 960],
    ] as const) {
      act(() => root.unmount());
      root = createRoot(container);
      render(
        <SidePanel defaultOpen>
          <SidePanelContent title="거래 상세" size={size}>
            <SidePanelBody>본문</SidePanelBody>
          </SidePanelContent>
        </SidePanel>,
      );
      await tick();
      expect(panel()!.className).toContain(
        `w-[calc(${px}px+env(safe-area-inset-right))]`,
      );
    }
  });

  it("닫기 버튼 — 이름 '닫기', 아이콘 위 28 · 오른쪽 24 가 되게 상자를 15 당긴다 · 머리 오른쪽 52 를 비운다", async () => {
    render(<Panel />);
    open();
    await tick();
    const c = closeButton()!;
    expect(c.getAttribute("aria-label")).toBe("닫기");
    expect(c.className).toContain(
      "right-[calc(var(--spacing-x6)-15px+env(safe-area-inset-right))]",
    );
    expect(c.className).toContain(
      "top-[calc(var(--spacing-x6)+var(--text-t8--line-height)/2-26px+env(safe-area-inset-top))]",
    );
    expect(header()!.className).toContain("pr-x13");
  });

  it("showCloseButton={false} 면 닫기 버튼과 머리 오른쪽 자리가 없다", async () => {
    render(<Panel showCloseButton={false} />);
    open();
    await tick();
    expect(closeButton()).toBeNull();
    expect(header()!.className).not.toContain("pr-x13");
  });
});

describe("닫는 길", () => {
  it("닫기 버튼은 닫는다", async () => {
    const onOpenChange = vi.fn();
    render(<Panel onOpenChange={onOpenChange} />);
    open();
    await tick();
    act(() => closeButton()!.click());
    await tick();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("Esc 는 닫는다", async () => {
    const onOpenChange = vi.fn();
    render(<Panel onOpenChange={onOpenChange} />);
    open();
    await tick();
    key(panel()!, "Escape");
    await tick();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("바깥(딤)을 누르면 닫는다", async () => {
    const onOpenChange = vi.fn();
    render(<Panel onOpenChange={onOpenChange} />);
    open();
    await tick();
    onOpenChange.mockClear();
    pointerDown(overlay()!);
    await tick();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });
});

describe("초점 · 모달", () => {
  it("열면 초점이 패널로, 닫으면 연 자리(트리거)로", async () => {
    render(<Panel />);
    open();
    await tick();
    expect(document.activeElement).toBe(panel());
    key(panel()!, "Escape");
    await tick();
    expect(document.activeElement).toBe(byText("열기"));
  });

  it("트리거 없이 연 패널도 열 때 초점이 있던 곳으로 돌아간다", async () => {
    const Host = ({ shown }: { shown: boolean }) => (
      <>
        <button type="button" data-testid="opener">
          묻기
        </button>
        <SidePanel open={shown}>
          <SidePanelContent title="담다">
            <SidePanelBody>본문</SidePanelBody>
          </SidePanelContent>
        </SidePanel>
      </>
    );
    render(<Host shown={false} />);
    const opener = document.querySelector<HTMLElement>("[data-testid=opener]")!;
    act(() => opener.focus());
    render(<Host shown />);
    await tick();
    expect(document.activeElement).toBe(panel());
    render(<Host shown={false} />);
    await tick();
    await tick();
    expect(document.activeElement).toBe(opener);
  });

  it("뒤 화면을 보조 기술에서 숨기고 스크롤을 잠근다", async () => {
    render(<Panel />);
    open();
    await tick();
    expect(
      document.querySelector("[data-testid=behind]")!.closest("[aria-hidden]"),
    ).not.toBeNull();
    expect(document.body.hasAttribute("data-scroll-locked")).toBe(true);
  });

  it("열린 동안 Tab 이 패널 안을 돈다", async () => {
    render(<Panel />);
    open();
    await tick();
    const last = byText("저장");
    act(() => last.focus());
    key(last, "Tab");
    expect(panel()!.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(last);
  });
});

describe("본문 · 바닥", () => {
  it("본문은 이 안에서만 스크롤한다 — 위로 스크롤되면 data-scrolled(머리 아래 선)", async () => {
    render(<Panel />);
    open();
    await tick();
    const b = body()!;
    expect(b.className).toContain("overflow-y-auto");
    expect(b.hasAttribute("data-scrolled")).toBe(false);
    b.scrollTop = 30;
    act(() => {
      b.dispatchEvent(new Event("scroll"));
    });
    expect(b.hasAttribute("data-scrolled")).toBe(true);
    expect(header()!.className).toContain(
      "[&:has(~[data-slot=side-panel-body][data-scrolled])]:shadow-[inset_0_-1px_0_0_var(--side-panel-divider)]",
    );
  });

  it("끝 흐림을 켜면 본문 안 여백 위 20 · 아래 80 + 흐림 표시", async () => {
    render(
      <SidePanel defaultOpen>
        <SidePanelContent title="목록">
          <SidePanelBody scrollFog>본문</SidePanelBody>
        </SidePanelContent>
      </SidePanel>,
    );
    await tick();
    const b = body()!;
    expect(b.dataset.scrollFog).toBe("overlayBody");
    expect(b.className).toContain("pt-[20px]");
    expect(b.className).toContain("pb-[80px]");
  });

  it("바닥의 버튼은 크기를 주지 않으면 small 36 이다", async () => {
    render(<Panel />);
    open();
    await tick();
    expect(byText("저장").className).toContain("h-[36px]");
  });
});

// 머리 아래 16 나누기(groo-design#276) — 머리 바로 아래(닫기 버튼 건너)가 끝 흐림 없는 본문이면 머리 12 · 최소 66 + 본문 위 안쪽 4.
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

describe("머리 아래 16 나누기(머리 12 · 최소 66 + 본문 위 안쪽 4)", () => {
  const MIN_66 = "min-h-[calc(66px+env(safe-area-inset-top))]";
  function Split({
    scrollFog,
    showCloseButton,
    between,
  }: {
    scrollFog?: boolean;
    showCloseButton?: boolean;
    between?: boolean;
  }) {
    return (
      <SidePanel defaultOpen>
        <SidePanelContent title="목록" showCloseButton={showCloseButton}>
          {between && <div data-testid="between">사이 칸</div>}
          <SidePanelBody scrollFog={scrollFog}>
            <Button>첫 줄</Button>
          </SidePanelBody>
          <SidePanelFooter>
            <Button>저장</Button>
          </SidePanelFooter>
        </SidePanelContent>
      </SidePanel>
    );
  }

  it.each([
    ["닫기 버튼 건너", {}],
    ["닫기 버튼 없이 바로", { showCloseButton: false }],
  ])(
    "머리 바로 아래 끝 흐림 없는 본문(%s) — 머리 아래 12 · 최소 66 · 본문 위 4 · 스크롤 여유 위 4",
    async (_, props) => {
      render(<Split {...props} />);
      await tick();
      const h = header()!;
      expect(h.className).toMatch(/(^|\s)pb-x4(\s|$)/);
      expect(h.className).toContain(
        "min-h-[calc(70px+env(safe-area-inset-top))]",
      );
      expect(applies(h, "pb-x3")).toBe(true);
      expect(applies(h, MIN_66)).toBe(true);
      expect(applies(body()!, "pt-x1")).toBe(true);
      // 스크롤 여유 위 4 는 조건 선택자가 아니라 늘 건다(groo-design#281)
      expect(body()!.className.split(/\s+/)).toContain("scroll-pt-x1");
    },
  );

  it("끝 흐림 본문은 나누지 않는다 — 머리 아래 16 · 최소 70 그대로 · 본문 위 20", async () => {
    render(<Split scrollFog />);
    await tick();
    expect(applies(header()!, "pb-x3")).toBe(false);
    expect(applies(header()!, MIN_66)).toBe(false);
    expect(applies(body()!, "pt-x1")).toBe(false);
    expect(body()!.className).toContain("pt-[20px]");
  });

  it("머리와 본문 사이에 다른 칸이 있으면 나누지 않는다 — 스크롤 여유 위 4 는 그래도 둔다(groo-design#281)", async () => {
    render(<Split between />);
    await tick();
    expect(applies(header()!, "pb-x3")).toBe(false);
    expect(applies(header()!, MIN_66)).toBe(false);
    expect(applies(body()!, "pt-x1")).toBe(false);
    expect(body()!.className.split(/\s+/)).toContain("scroll-pt-x1");
  });
});

// 바닥 위 16 나누기(groo-design#279) — 끝 흐림 없는 본문 바로 아래가 바닥이면 본문 아래 안쪽 4 + 바닥 12. 키보드로 마지막 줄까지
// 내려가도 초점 고리가 스크롤 칸 아래 끝에 잘리지 않는다. 스크롤 여유 아래 4 는 바닥이 있든 없든(끝 흐림 없는 본문)
describe("바닥 위 16 나누기(본문 아래 안쪽 4 + 바닥 12)", () => {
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
      <SidePanel defaultOpen>
        <SidePanelContent title="목록">
          <SidePanelBody scrollFog={scrollFog}>
            <Button>끝 줄</Button>
          </SidePanelBody>
          {between && <div data-testid="between">사이 칸</div>}
          {footer && (
            <SidePanelFooter>
              <Button>저장</Button>
            </SidePanelFooter>
          )}
        </SidePanelContent>
      </SidePanel>
    );
  }
  const footer = () =>
    document.querySelector<HTMLElement>("[data-slot=side-panel-footer]")!;
  const has = (el: Element, cls: string) =>
    new RegExp(`(^|\\s)${cls.replace(/[[\]]/g, "\\$&")}(\\s|$)`).test(
      el.className,
    );

  it("끝 흐림 없는 본문 바로 아래 바닥 — 본문 아래 4 · 바닥 위 12 · 스크롤 여유 아래 4", async () => {
    render(<Split />);
    await tick();
    expect(applies(body()!, "pb-x1")).toBe(true);
    expect(has(body()!, "scroll-pb-x1")).toBe(true);
    expect(has(footer(), "pt-x4")).toBe(true);
    expect(applies(footer(), "pt-x3")).toBe(true);
  });

  it("바닥이 없으면 본문 아래 24(맨 끝) 그대로 · 스크롤 여유 아래 4", async () => {
    render(<Split footer={false} />);
    await tick();
    expect(body()!.className).toContain("last:pb-x6");
    expect(applies(body()!, "pb-x1")).toBe(false);
    expect(has(body()!, "scroll-pb-x1")).toBe(true);
  });

  it("끝 흐림 본문은 나누지 않는다 — 본문 아래 80 · 바닥 위 16 그대로", async () => {
    render(<Split scrollFog />);
    await tick();
    expect(applies(body()!, "pb-x1")).toBe(false);
    expect(has(body()!, "scroll-pb-x1")).toBe(false);
    expect(body()!.className).toContain("pb-[80px]");
    expect(has(footer(), "pt-x4")).toBe(true);
    expect(applies(footer(), "pt-x3")).toBe(false);
  });

  it("본문과 바닥 사이에 다른 칸이 있으면 나누지 않는다", async () => {
    render(<Split between />);
    await tick();
    expect(applies(body()!, "pb-x1")).toBe(false);
    expect(applies(footer(), "pt-x3")).toBe(false);
  });

  it("바닥은 스낵바가 피할 자리다 — 띠가 바닥 버튼 윗변 위 8 에 선다(시트 바닥과 같다)", async () => {
    vi.spyOn(document.documentElement, "clientHeight", "get").mockReturnValue(
      800,
    );
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      top: 740,
      width: 360,
      height: 36,
    } as DOMRect);
    render(
      <SnackbarProvider>
        <Split />
      </SnackbarProvider>,
    );
    await tick();
    const region = document.querySelector<HTMLElement>(
      "[data-slot=snackbar-region]",
    )!;
    expect(region.style.getPropertyValue("--snackbar-avoid")).toBe("60px");
    vi.restoreAllMocks();
  });
});
