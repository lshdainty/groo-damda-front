// 챗봇 틀 — 실제 Bottom Sheet · Side Panel 에 대화를 담았을 때: 부품 본문이 곧 스크롤 칸이고 머리 바로 아래라 위 안쪽 4 를 갖는다
// (groo-design#276), 입력 줄은 부품 바닥 칸, 본문 ↔ 입력 줄 20(시트 본문 12 + 바닥 8 · 패널 8 + 12 — 부품의 바닥 위 나누기
// groo-design#279 자리에서 본문 아래 안쪽만 키운다), 음수 여백 없음.
// 위 4 의 조건은 선택자라 jsdom 이 계산된 스타일을 주지 않는다 — 클래스의 선택자 변형이 이 DOM 에 맞는지를 matches 로 본다.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BottomSheet, BottomSheetContent } from "@/shared/ds/bottom-sheet";
import { SidePanel, SidePanelContent } from "@/shared/ds/side-panel";
import { SnackbarProvider } from "@/shared/ds/snackbar";
import { i18n } from "@/shared/i18n/config";
import { EMPTY_CHAT } from "@/features/assistant";
import { ChatView, type ChatFrame } from "./ChatView";
import { panelFrame, sheetFrame } from "./chat-frame";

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

const tick = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });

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
const has = (el: Element, cls: string) =>
  new RegExp(`(^|\\s)${cls.replace(/[[\]]/g, "\\$&")}(\\s|$)`).test(
    el.className,
  );

function chat(frame: ChatFrame) {
  return (
    <ChatView
      top={
        <div data-testid="top-bar">
          <button type="button">대화 목록</button>
        </div>
      }
      state={EMPTY_CHAT}
      input=""
      onInput={vi.fn()}
      onSend={vi.fn()}
      busy={false}
      maskNote={false}
      dailyLimit="0.30"
      onAction={vi.fn()}
      onContinueInNew={vi.fn()}
      onNewChat={vi.fn()}
      frame={frame}
    />
  );
}

function renderIn(surface: (children: ReactNode) => ReactNode) {
  act(() =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <SnackbarProvider>{surface(null)}</SnackbarProvider>
      </I18nextProvider>,
    ),
  );
}

const cases = [
  {
    name: "Bottom Sheet",
    slot: "bottom-sheet",
    bodyBottom: "pb-x3",
    footerTop: "pt-x2",
    render: (frame: ChatFrame | null) =>
      renderIn(() => (
        <BottomSheet open onOpenChange={() => {}}>
          <BottomSheetContent title="담다">
            {frame ? chat(frame) : sheetFrame(<p>목록</p>)}
          </BottomSheetContent>
        </BottomSheet>
      )),
    frame: sheetFrame,
    lastBottom: "last:pb-x4",
  },
  {
    name: "Side Panel",
    slot: "side-panel",
    bodyBottom: "pb-x2",
    footerTop: "pt-x3",
    render: (frame: ChatFrame | null) =>
      renderIn(() => (
        <SidePanel open onOpenChange={() => {}}>
          <SidePanelContent title="담다" size="small">
            {frame ? chat(frame) : panelFrame(<p>목록</p>)}
          </SidePanelContent>
        </SidePanel>
      )),
    frame: panelFrame,
    lastBottom: "last:pb-x6",
  },
] as const;

describe.each(cases)("$name 에 담은 대화", (c) => {
  const q = (s: string) =>
    document.querySelector<HTMLElement>(`[data-slot=${c.slot}-${s}]`)!;

  it("부품 본문이 곧 스크롤 칸 — 머리 바로 아래라 위 안쪽 4(머리 아래 12), 버튼 줄이 맨 위", async () => {
    c.render(c.frame);
    await tick();
    const body = q("body");
    expect(body.className).toContain("overflow-y-auto");
    expect(body.hasAttribute("data-scroll-fog")).toBe(false);
    expect(applies(body, "pt-x1")).toBe(true);
    // 스크롤 여유 위 4 는 조건 선택자가 아니라 부품 본문이 늘 건다(groo-design#281)
    expect(has(body, "scroll-pt-x1")).toBe(true);
    expect(applies(q("header"), "pb-x3")).toBe(true);
    const content = body.querySelector("[data-slot=assistant-chat]")!;
    expect(content.parentElement).toBe(body);
    expect(content.firstElementChild?.getAttribute("data-testid")).toBe(
      "top-bar",
    );
  });

  it("입력 줄은 부품 바닥 칸 — 본문 아래 안쪽 + 바닥 위 여백으로 사이 20, 음수 여백 없음", async () => {
    c.render(c.frame);
    await tick();
    const body = q("body");
    const footer = q("footer");
    const composer = document.querySelector<HTMLElement>(
      "[data-slot=assistant-composer]",
    )!;
    expect(footer.contains(composer)).toBe(true);
    expect(body.contains(composer)).toBe(false);
    expect(body.nextElementSibling).toBe(footer);
    // 본문 아래 안쪽 — 맨 아래 칩 · 버튼의 누르는 영역(아래로 4)이 넘침이 되지 않게, 바닥 위 여백과 합쳐 20.
    // 부품의 나누기(본문 아래 4 · 바닥 위 줄인 값)와 같은 선택자 변형이라 cn 이 부품의 pb-x1 을 이것으로 바꾼다
    expect(applies(body, c.bodyBottom)).toBe(true);
    expect(applies(body, "pb-x1")).toBe(false);
    expect(applies(footer, c.footerTop)).toBe(true);
    expect(has(body, "scroll-pb-x1")).toBe(true);
    for (const el of [body, footer, composer])
      expect(el.className).not.toMatch(/(^|\s)-m[xytblr]?-/);
  });

  it("바닥 칸이 없는 화면(목록 · 문)은 본문이 맨 끝 — 부품의 맨 끝 아래 여백 그대로", async () => {
    c.render(null);
    await tick();
    const body = q("body");
    expect(q("footer")).toBeNull();
    expect(body.className).toContain(c.lastBottom);
    expect(applies(body, c.bodyBottom)).toBe(false);
  });
});
