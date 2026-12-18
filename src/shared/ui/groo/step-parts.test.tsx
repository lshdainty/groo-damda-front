// 한 단계 폼의 "완료"(StepDoneButton)는 ds 머리 동작(headerAction)으로 둔다 — 시트는 닫기 원을 끄고 그 자리를 쓴다.
// 머리가 제목 줄 안에 동작을 품으니 머리 바로 뒤가 본문이고, ds 의 머리 아래 나누기(머리 12 + 본문 위 안쪽 4 — DESIGN.md Layout ›
// 터치 영역 "스크롤 칸 가장자리")가 그대로 걸린다. 조건은 선택자(형제 · :has)라 jsdom 이 계산된 스타일을 주지 않으므로,
// 클래스의 선택자 변형(`[sel]:utility` 의 & 를 그 요소로 바꾼 선택자)이 어느 요소를 고르는지 본다.
// 닫기 원 자리에 따로 띄우던 칸(SheetStepDone)은 없앴다 — 어디에도 남지 않는다.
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

import { StepDoneButton } from "./step-parts";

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

function Step({ scrollFog }: { scrollFog?: boolean }) {
  return (
    <BottomSheet open onOpenChange={() => {}}>
      <BottomSheetContent
        title="금액"
        onBack={() => {}}
        showCloseButton={false}
        headerAction={
          <StepDoneButton
            onClick={() => {}}
            label="완료"
            className="-mr-x3_5"
          />
        }
      >
        <BottomSheetBody scrollFog={scrollFog}>
          <Button size="small">첫 줄</Button>
        </BottomSheetBody>
      </BottomSheetContent>
    </BottomSheet>
  );
}

describe('한 단계 "완료" — 시트 머리 동작', () => {
  it("제목과 한 줄(제목 줄) 안에 들고 닫기 원은 없다 — 머리 바로 뒤가 본문", async () => {
    render(<Step />);
    await tick();
    const header = q("bottom-sheet-header");
    const row = q("bottom-sheet-title-row");
    expect(row.parentElement).toBe(header);
    expect(row.children[0]).toBe(q("bottom-sheet-title"));
    expect(row.children[1]).toBe(q("bottom-sheet-header-action"));
    expect(
      document.querySelector("[data-slot=bottom-sheet-header-action] button")!
        .textContent,
    ).toBe("완료");
    expect(document.querySelector("[data-slot=bottom-sheet-close]")).toBeNull();
    expect(header.nextElementSibling).toBe(q("bottom-sheet-body"));
  });

  it("끝 흐림 없는 본문 — 머리 아래 12 · 본문 위 안쪽 4 · 스크롤 여유 위 4(ds 나누기 그대로)", async () => {
    render(<Step />);
    await tick();
    const header = q("bottom-sheet-header");
    const body = q("bottom-sheet-body");
    expect(header.className).toMatch(/(^|\s)pb-x4(\s|$)/);
    expect(styles(header, header, "pb-x3")).toBe(true);
    expect(styles(body, body, "pt-x1")).toBe(true);
    expect(body.className).toMatch(/(^|\s)scroll-pt-x1(\s|$)/);
  });

  it("끝 흐림 본문은 위 20 그대로 — 나누기가 걸리지 않는다", async () => {
    render(<Step scrollFog />);
    await tick();
    const header = q("bottom-sheet-header");
    const body = q("bottom-sheet-body");
    expect(styles(header, header, "pb-x3")).toBe(false);
    expect(body.className).toContain("pt-[20px]");
  });
});

// 닫기 원 자리에 "완료" 를 따로 띄우던 칸(SheetStepDone · 닫기 원 CSS 숨김)은 남지 않는다 — 별칭 · 호환 층 없이 참조 0
describe("따로 띄우던 단계 완료 칸은 없다", () => {
  const root = path.join(__dirname, "../../../..");
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = path.join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(name)) files.push(p);
    }
  };
  walk(path.join(root, "src"));
  const self = path.join(__dirname, "step-parts.test.tsx");

  it.each([
    "SheetStepDone",
    "sheet-step-done",
    "[&_[data-slot=bottom-sheet-close]]:hidden",
    "top-[calc(var(--spacing-x6)+14px)]",
  ])("%s 를 쓰는 파일이 없다", (needle) => {
    const hits = files.filter(
      (f) => f !== self && readFileSync(f, "utf8").includes(needle),
    );
    expect(hits.map((f) => path.relative(root, f))).toEqual([]);
  });
});

// 시트 머리의 "완료" 는 Card 머리 글 동작처럼 끝 블리드 14 — 부르는 쪽이 단추에 -mr-x3_5 를 준다(bottom-sheet.yaml headerAction.gap,
// groo-design #311). 대화상자 머리(1280 이상 입력 폼)는 주지 않는다 — 두 표면을 다 쓰는 곳은 넓은 표면에서 뺀다
describe("시트의 완료는 끝 블리드 14", () => {
  const root = path.join(__dirname, "../../../..");
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = path.join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx$/.test(name) && !/\.test\.tsx$/.test(name)) files.push(p);
    }
  };
  walk(path.join(root, "src"));
  const uses = files.flatMap((f) =>
    [...readFileSync(f, "utf8").matchAll(/<StepDoneButton\b[^>]*?\/>/gs)].map(
      (m) => ({ file: path.relative(root, f), jsx: m[0] }),
    ),
  );

  it("쓰는 곳이 있다", () => {
    expect(uses.length).toBeGreaterThanOrEqual(6);
  });

  it.each(uses.map((u) => [u.file, u.jsx] as const))(
    "%s — 단추에 -mr-x3_5",
    (_file, jsx) => {
      expect(jsx).toMatch(
        /className=(?:"-mr-x3_5"|\{wide \? undefined : "-mr-x3_5"\})/,
      );
    },
  );

  it("단추가 className 을 받아 끝 블리드를 건다", async () => {
    render(<Step />);
    await tick();
    const done = document.querySelector(
      "[data-slot=bottom-sheet-header-action] button",
    )!;
    expect(done.className.split(" ")).toEqual(
      expect.arrayContaining([
        "-mr-x3_5",
        "max-w-none",
        "font-bold",
        "px-x3_5",
      ]),
    );
  });
});
