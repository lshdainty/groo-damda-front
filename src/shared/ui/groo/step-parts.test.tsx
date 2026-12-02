// 단계 완료 칸 뒤 본문의 스크롤 칸 가장자리(DESIGN.md Layout › 터치 영역 "스크롤 칸 가장자리").
// 단계 완료 칸이 머리와 본문 사이에 끼면 ds Bottom Sheet 의 머리 아래 나누기(머리 12 + 본문 위 안쪽 4)가 걸리지 않는다 —
// 그 나누기를 단계 완료 칸이 대신 건다. 조건은 선택자(형제 · :has)라 jsdom 이 계산된 스타일을 주지 않으므로,
// 단계 완료 칸 클래스의 선택자 변형(`[sel]:utility` 의 & 를 단계 완료 칸으로 바꾼 선택자)이 어느 요소를 고르는지 본다.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { Button } from "@/shared/ds/button";
import {
  BottomSheet,
  BottomSheetBody,
  BottomSheetContent,
} from "@/shared/ds/bottom-sheet";

import { SheetStepDone } from "./step-parts";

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

const q = (slot: string) =>
  document.querySelector<HTMLElement>(`[data-slot=${slot}]`)!;

/** `from` 의 클래스 중 `[sel]:utility` 변형이 `target` 을 고르는지 */
function styles(from: Element, target: Element, utility: string) {
  const sels = from.className
    .split(/\s+/)
    .filter((c) => c.startsWith("[") && c.endsWith(`]:${utility}`))
    .map((c) => c.slice(1, -(utility.length + 2)));
  from.setAttribute("data-probe", "");
  try {
    return sels.some((s) =>
      [...document.querySelectorAll(s.replace(/&/g, "[data-probe]"))].includes(
        target,
      ),
    );
  } finally {
    from.removeAttribute("data-probe");
  }
}

function Step({
  scrollFog,
  hiddenClose,
}: {
  scrollFog?: boolean;
  /** 닫기 원을 DOM 에 둔 채 CSS 로 숨기는 화면(거래 추가 · 상세) — 머리와 단계 완료 칸 사이에 닫기 버튼이 있다 */
  hiddenClose?: boolean;
}) {
  return (
    <BottomSheet open onOpenChange={() => {}}>
      <BottomSheetContent
        title="금액"
        onBack={() => {}}
        showCloseButton={hiddenClose === true}
        className={
          hiddenClose ? "[&_[data-slot=bottom-sheet-close]]:hidden" : undefined
        }
      >
        <SheetStepDone onClick={() => {}} label="완료" />
        <BottomSheetBody scrollFog={scrollFog}>
          <Button size="small">첫 줄</Button>
        </BottomSheetBody>
      </BottomSheetContent>
    </BottomSheet>
  );
}

describe("단계 완료 칸 뒤 본문 — 스크롤 칸 가장자리", () => {
  it("ds 부품만으로는 나누기가 걸리지 않는다(단계 완료 칸이 머리와 본문 사이)", async () => {
    render(<Step />);
    await tick();
    const header = q("bottom-sheet-header");
    const body = q("bottom-sheet-body");
    expect(header.nextElementSibling).toBe(q("sheet-step-done"));
    expect(styles(header, header, "pb-x3")).toBe(false);
    expect(styles(body, body, "pt-x1")).toBe(false);
  });

  it.each([
    ["닫기 원 없이", {}],
    ["숨긴 닫기 원 건너", { hiddenClose: true }],
  ])(
    "끝 흐림 없는 본문(%s) — 머리 아래 12 · 본문 위 안쪽 4 · 스크롤 여유 위 4",
    async (_, props) => {
      render(<Step {...props} />);
      await tick();
      const done = q("sheet-step-done");
      const header = q("bottom-sheet-header");
      const body = q("bottom-sheet-body");
      // 바깥 간격(머리 아래 16)에서 4 를 빼고
      expect(header.className).toMatch(/(^|\s)pb-x4(\s|$)/);
      expect(styles(done, header, "pb-x3")).toBe(true);
      // 본문(스크롤 칸) 안쪽 위에 같은 4 — 보이는 거리는 그대로
      expect(styles(done, body, "pt-x1")).toBe(true);
      // 스크롤 여유 위 4 는 부품 본문이 늘 둔다(groo-design#281) — 이 칸이 따로 걸지 않는다
      expect(styles(done, body, "scroll-pt-x1")).toBe(false);
      expect(body.className).toMatch(/(^|\s)scroll-pt-x1(\s|$)/);
    },
  );

  it("끝 흐림 본문은 건드리지 않는다 — 위 20 을 이미 가진다", async () => {
    render(<Step scrollFog />);
    await tick();
    const done = q("sheet-step-done");
    const header = q("bottom-sheet-header");
    const body = q("bottom-sheet-body");
    expect(styles(done, header, "pb-x3")).toBe(false);
    expect(styles(done, body, "pt-x1")).toBe(false);
    expect(styles(done, body, "scroll-pt-x1")).toBe(false);
    expect(body.className).toContain("pt-[20px]");
  });
});

// 단계 완료 칸을 화면마다 따로 짜면 위 나누기가 빠진다 — 닫기 원 자리 "완료" 는 이 부품 하나로만 둔다
describe("단계 완료 칸은 한 곳", () => {
  const src = path.join(__dirname, "../../../..");
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = path.join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name))
        files.push(p);
    }
  };
  walk(path.join(src, "src"));

  it("닫기 원 자리 위치(오른쪽 여백 24 − 8 · 머리 위 24 + 14)는 step-parts 에만 있다", () => {
    const own = path.join(__dirname, "step-parts.tsx");
    const copies = files.filter(
      (f) =>
        f !== own &&
        readFileSync(f, "utf8").includes("top-[calc(var(--spacing-x6)+14px)]"),
    );
    expect(copies.map((f) => path.relative(src, f))).toEqual([]);
  });
});
