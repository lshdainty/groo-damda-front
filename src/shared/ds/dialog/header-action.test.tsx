// 머리 오른쪽 동작(headerAction) — 제목과 한 줄(제목 줄)에 들고 카드 머리와 같은 줄바꿈 판정(바탕 50% · 최소 가장 긴 낱말 · 줄바꿈 —
// groo-design #308 ~ #312) · 첫 기준선 맞춤(높이 0 · 폭 0 t8 받침 — 단추는 세로 가운데, #316 · #317) · 끝 블리드(시트 ⋮ 닫기 있으면 8 ·
// 없으면 0, [완료] 14 / 대화상자 닫기 있으면 2 · 없으면 8) · 초점 차례(제목 → 동작 → 닫기). 실제 배치(내려가는 경계)는 크로미움에서
// 잰다(jsdom 은 배치를 하지 않는다) — 여기서는 클래스의 블리드 식을 브라우저처럼 풀어 오른쪽 끝 자리를 본다
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { Button } from "@/shared/ds/button";
import { StepDoneButton } from "@/shared/ui/groo/step-parts";

import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
} from "./dialog";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let container: HTMLDivElement;
let root: Root;
let wide = false;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
  window.history.replaceState(null, "");
  window.matchMedia = ((query: string) => ({
    matches: wide && query.includes("1280px"),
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
  await new Promise((r) => setTimeout(r, 50));
});

const mount = (form: boolean) =>
  act(() =>
    root.render(
      <ResponsiveDialog form={form} defaultOpen>
        <ResponsiveDialogContent
          title="아주 긴 제목 카페·간식·디저트 모임 카테고리 수정"
          headerAction={
            <Button
              variant="ghost"
              ghostColor="neutralSubtle"
              layout="iconOnly"
              size="small"
              aria-label="교통 더보기"
            >
              ⋮
            </Button>
          }
        >
          <ResponsiveDialogBody>본문</ResponsiveDialogBody>
        </ResponsiveDialogContent>
      </ResponsiveDialog>,
    ),
  );
const q = (sel: string) => document.querySelector<HTMLElement>(sel)!;

/** 여백 토큰(px) */
const SPACING: Record<string, number> = {
  x1: 4,
  x2: 8,
  x3: 12,
  x3_5: 14,
  x4: 16,
  x6: 24,
  x10: 40,
  x13: 52,
};
/** 클래스의 오른쪽 음수 여백(끝 블리드, px) — 없으면 0 */
function bleed(cls: string): number {
  const arb = cls.match(/(?:^|\s)-mr-\[([^\s]+)\]/);
  if (arb) {
    const expr = arb[1]!
      .replace(/^calc\((.*)\)$/, "$1")
      .replace(/var\(--spacing-(\w+)\)/g, (_, k: string) => String(SPACING[k]))
      .replace(/([\d.]+)px/g, "$1");
    if (!/^[\d\s.+\-*/()]+$/.test(expr)) throw new Error(`풀 수 없다: ${expr}`);
    return Function(`return (${expr});`)() as number;
  }
  const tok = cls.match(/(?:^|\s)-mr-(x[\d_]+)(?=\s|$)/);
  return tok ? SPACING[tok[1]!]! : 0;
}

const RECIPE = [
  "flex-wrap",
  "[&>:first-child:not(:last-child)]:min-w-auto",
  "[&>:first-child:not(:last-child)]:max-w-full",
  "[&>:first-child:not(:last-child)]:grow",
  "[&>:first-child:not(:last-child)]:basis-1/2",
  "[&>:last-child:not(:first-child)]:ml-auto",
];

describe("시트 머리 동작", () => {
  it("제목과 한 줄(카드 머리 판정 · 첫 기준선) · 닫기 원 몫 40 · ⋮ 끝 블리드 8 — 닫기 원(28) 왼쪽 사이 4", () => {
    wide = false;
    mount(true);
    const row = q("[data-slot=bottom-sheet-title-row]");
    expect(row.className.split(" ")).toEqual(
      expect.arrayContaining([
        ...RECIPE,
        "items-baseline",
        "gap-x-x3",
        "gap-y-x2",
      ]),
    );
    expect(row.className.split(" ")).toContain("pr-x10");
    expect([...row.children]).toEqual([
      q("[data-slot=bottom-sheet-title]"),
      q("[data-slot=bottom-sheet-header-action]"),
    ]);
    const box = q("[data-slot=bottom-sheet-header-action]");
    // 단추를 세로 가운데에 두는 자리(max-h 제목 첫 줄 − 2) — 맨 앞 높이 0 · 폭 0 t8 받침(위로 줄 높이 − 2 당김) + 단추 감싸개(groo-design #316)
    expect(box.className.split(" ")).toEqual(
      expect.arrayContaining([
        "flex",
        "shrink-0",
        "items-center",
        "max-h-[calc(var(--text-t8--line-height)-2px)]",
      ]),
    );
    const [anchor, button] = [...box.children] as HTMLElement[];
    expect(anchor!.getAttribute("aria-hidden")).toBe("true");
    expect(anchor!.className.split(" ")).toEqual([
      "h-0",
      "w-0",
      "text-t8",
      "-mt-[calc(var(--text-t8--line-height)-2px)]",
    ]);
    expect(button!.className).toBe("flex");
    expect(button!.querySelector("button")).not.toBeNull();
    // 보이는 단추 오른쪽 끝 = 화면 끝 24 + 닫기 몫 40 − 끝 블리드 = 24 + 28 + 4
    expect(bleed(box.className)).toBe(8);
    expect(24 + 40 - bleed(box.className)).toBe(24 + 28 + 4);
    // 옛 고정 비움 · 띄움이 남지 않는다
    expect(box.className).not.toContain("absolute");
    expect(box.className).not.toContain("translate");
    expect(q("[data-slot=bottom-sheet-title]").className).not.toContain("pr-");
  });

  it("⋮ 끝 블리드 — 닫기 버튼이 없으면 0(보이는 단추 끝이 화면 여백 24)", () => {
    wide = false;
    act(() =>
      root.render(
        <ResponsiveDialog defaultOpen>
          <ResponsiveDialogContent
            title="교통"
            showCloseButton={false}
            headerAction={
              <Button
                variant="ghost"
                ghostColor="neutralSubtle"
                layout="iconOnly"
                size="small"
                aria-label="교통 더보기"
              >
                ⋮
              </Button>
            }
          >
            <ResponsiveDialogBody>본문</ResponsiveDialogBody>
          </ResponsiveDialogContent>
        </ResponsiveDialog>,
      ),
    );
    const box = q("[data-slot=bottom-sheet-header-action]");
    expect(bleed(box.className)).toBe(0);
    expect(
      bleed(q("[data-slot=bottom-sheet-header-action] button").className),
    ).toBe(0);
  });

  it("한 단계 [완료] — 끝 블리드 14 로 글자 끝이 화면 여백 24(단추 상자는 화면 끝 10)", () => {
    wide = false;
    act(() =>
      root.render(
        <ResponsiveDialog form defaultOpen>
          <ResponsiveDialogContent
            title="금액"
            showCloseButton={false}
            onBack={() => {}}
            headerAction={
              <StepDoneButton onClick={() => {}} className="-mr-x3_5" />
            }
          >
            <ResponsiveDialogBody>본문</ResponsiveDialogBody>
          </ResponsiveDialogContent>
        </ResponsiveDialog>,
      ),
    );
    const box = q("[data-slot=bottom-sheet-header-action]");
    const done = q("[data-slot=bottom-sheet-header-action] button");
    const total = bleed(box.className) + bleed(done.className);
    expect(total).toBe(14);
    // 단추 상자 오른쪽 = 24 − 14 = 10, 글자 끝 = 상자 끝 + 글 버튼 안쪽 여백 14 = 24
    expect(24 - total).toBe(10);
    expect(24 - total + 14).toBe(24);
    expect(done.className.split(" ")).toContain("px-x3_5");
  });

  it('닫기 원이 없으면 줄 오른쪽을 비우지 않는다(한 단계 "완료")', () => {
    wide = false;
    act(() =>
      root.render(
        <ResponsiveDialog form defaultOpen>
          <ResponsiveDialogContent
            title="금액"
            showCloseButton={false}
            onBack={() => {}}
            headerAction={<Button size="small">완료</Button>}
          >
            <ResponsiveDialogBody>본문</ResponsiveDialogBody>
          </ResponsiveDialogContent>
        </ResponsiveDialog>,
      ),
    );
    const row = q("[data-slot=bottom-sheet-title-row]");
    expect(row.className.split(" ")).not.toContain("pr-x10");
    expect(row.className.split(" ")).toContain("pl-[36px]");
    expect(document.querySelector("[data-slot=bottom-sheet-close]")).toBeNull();
  });

  it("초점 차례는 제목 → 동작 → 닫기(DOM 차례)", () => {
    wide = false;
    mount(true);
    const title = q("[data-slot=bottom-sheet-title]");
    const action = q("[data-slot=bottom-sheet-header-action] button");
    const close = q("[data-slot=bottom-sheet-close]");
    const pos = (a: Node, b: Node) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING;
    expect(pos(title, action)).toBeTruthy();
    expect(pos(action, close)).toBeTruthy();
  });

  it("동작이 없으면 제목 줄을 만들지 않는다 — 제목이 닫기 몫만 비운다", () => {
    wide = false;
    act(() =>
      root.render(
        <ResponsiveDialog defaultOpen>
          <ResponsiveDialogContent title="기간">
            <ResponsiveDialogBody>본문</ResponsiveDialogBody>
          </ResponsiveDialogContent>
        </ResponsiveDialog>,
      ),
    );
    expect(
      document.querySelector("[data-slot=bottom-sheet-title-row]"),
    ).toBeNull();
    expect(q("[data-slot=bottom-sheet-title]").className).toContain("pr-x10");
  });
});

describe("대화상자 머리 동작", () => {
  it("입력 폼(닫기 단추 없음)이면 사이 8 · 끝 블리드 8(단추 상자가 오른쪽 16) — 오른쪽 60 고정 비움은 없다", () => {
    wide = true;
    mount(true);
    expect(document.querySelector("[data-slot=dialog-close]")).toBeNull();
    const row = q("[data-slot=dialog-title-row]");
    expect(row.className.split(" ")).toEqual(
      expect.arrayContaining([
        ...RECIPE,
        "items-baseline",
        "gap-x-x2",
        "gap-y-x2",
      ]),
    );
    const box = q("[data-slot=dialog-header-action]");
    expect(bleed(box.className)).toBe(8);
    expect(24 - bleed(box.className)).toBe(16);
    // 단추를 세로 가운데에 두는 자리(max-h 제목 첫 줄) — 맨 앞 높이 0 · 폭 0 t8 받침(위로 줄 높이 당김) + 단추 감싸개(groo-design #317)
    expect(box.className.split(" ")).toEqual(
      expect.arrayContaining([
        "flex",
        "shrink-0",
        "items-center",
        "max-h-(--text-t8--line-height)",
      ]),
    );
    const [anchor, button] = [...box.children] as HTMLElement[];
    expect(anchor!.className.split(" ")).toEqual([
      "h-0",
      "w-0",
      "text-t8",
      "-mt-(--text-t8--line-height)",
    ]);
    expect(button!.className).toBe("flex");
    expect(box.className).not.toContain("absolute");
    expect(q("[data-slot=dialog-header]").className).not.toMatch(/pr-\[calc/);
  });

  it("조회 대화상자(닫기 있음)면 사이 14 · 끝 블리드 2(닫기 아이콘 22 왼쪽 사이 4) · 설명은 닫기 몫만 비운다 · 초점 차례 제목 → 동작 → 닫기", () => {
    wide = true;
    act(() =>
      root.render(
        <ResponsiveDialog defaultOpen>
          <ResponsiveDialogContent
            title="거래 상세"
            description="설명 한 줄"
            headerAction={
              <Button
                variant="ghost"
                ghostColor="neutralSubtle"
                layout="iconOnly"
                size="small"
                aria-label="교통 더보기"
              >
                ⋮
              </Button>
            }
          >
            <ResponsiveDialogBody>본문</ResponsiveDialogBody>
          </ResponsiveDialogContent>
        </ResponsiveDialog>,
      ),
    );
    const row = q("[data-slot=dialog-title-row]");
    expect(row.className.split(" ")).toContain("gap-x-x3_5");
    const box = q("[data-slot=dialog-header-action]");
    expect(bleed(box.className)).toBe(2);
    // 머리 오른쪽 52 안쪽에서 2 바깥 = 50 = 24 + 22 + 4
    expect(52 - bleed(box.className)).toBe(24 + 22 + 4);
    const header = q("[data-slot=dialog-header]");
    expect(header.className.split(" ")).toContain("pr-x13");
    expect(header.className).not.toMatch(/pr-\[calc/);
    // 설명은 제목 줄 밖 — 제 오른쪽 여백을 따로 두지 않는다(머리 pr-x13 = 닫기 몫만)
    const desc = q("[data-slot=dialog-description]");
    expect(desc.parentElement).toBe(header);
    expect(desc.className).not.toMatch(/(?:^|\s)pr-/);
    const title = q("[data-slot=dialog-title]");
    const close = q("[data-slot=dialog-close]");
    const pos = (a: Node, b: Node) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING;
    expect(pos(title, box)).toBeTruthy();
    expect(pos(box, close)).toBeTruthy();
  });
});
