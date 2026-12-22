// 날짜 · 시각 조각의 큰 글자 세로 배치 — 번짐 = max(0, (44 − 값 줄 높이) ÷ 2), 두 줄 간격 = 번짐의 두 배(앱 FormPiece 와 같은 식).
// 고정 −11 · 22 이면 글자 200%(줄 높이 44)에서 조각 상자가 묶음 밖으로 11 씩 나가 줄 제목을 덮는다. jsdom 은 calc 를 풀지 못하므로
// 조각 · 묶음에 실린 식을 꺼내 토큰 값을 넣어 푼다(실측은 브라우저 그림 — 100% −11 · 22, 200% 0 · 0).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

const { Piece, PieceGroup } = await import("./sheet-body");

/** 토큰 값(px) — `--touch-min` 은 고정 44, `--text-t5--line-height` 는 1.375rem(글자 크기를 따른다) */
const tokens = (lineHeight: number): Record<string, number> => ({
  "--touch-min": 44,
  "--text-t5--line-height": lineHeight,
});

/** 클래스 `prefix[...]` 의 임의 값 식을 꺼낸다 — 없으면 null */
function arbitrary(className: string, prefix: string): string | null {
  const cls = className
    .split(/\s+/)
    .find((c) => c.startsWith(`${prefix}[`) && c.endsWith("]"));
  return cls ? cls.slice(prefix.length + 1, -1) : null;
}

/** CSS 길이 식(min · max · calc · var · px 만)을 토큰 값으로 푼다 — 단위 함수 */
function evalCssLength(expr: string, vars: Record<string, number>): number {
  const js = expr
    .replace(/var\((--[\w-]+)\)/g, (_, name: string) => {
      if (!(name in vars)) throw new Error(`모르는 토큰 ${name}`);
      return `(${vars[name]})`;
    })
    .replace(/(\d+(?:\.\d+)?)px/g, "$1")
    .replace(/calc\(/g, "(")
    .replace(/min\(/g, "Math.min(")
    .replace(/max\(/g, "Math.max(");
  if (!/^[\d\s.+\-*/(),Mathinmax]*$/.test(js))
    throw new Error(`풀 수 없는 식 ${expr}`);
  return Function(`"use strict"; return (${js});`)() as number;
}

function render() {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement("div");
  const root = createRoot(host);
  act(() =>
    root.render(
      <PieceGroup>
        <Piece label="날짜, 12월 22일 (화)" expanded={false} onClick={() => {}}>
          12월 22일 (화)
        </Piece>
        <Piece label="시각, 오후 1:35" expanded={false} onClick={() => {}}>
          오후 1:35
        </Piece>
      </PieceGroup>,
    ),
  );
  const group = host.firstElementChild as HTMLElement;
  const [day, time] = [...host.querySelectorAll("button")];
  if (!day || !time) throw new Error("조각 둘이 그려지지 않았다");
  return { root, group, pieces: [day, time] as const };
}

describe("Piece · PieceGroup 큰 글자 세로", () => {
  it("번짐 · 두 줄 간격이 값 줄 높이를 따른다 — 100% 는 −11 · 22 그대로, 150% 는 −5.5 · 11, 200% 이상은 0 · 0", () => {
    const { root, group, pieces } = render();
    const bleed = arbitrary(pieces[0].className, "my-");
    const gap = arbitrary(group.className, "gap-y-");
    expect(bleed, "조각에 번짐 식이 있다").not.toBeNull();
    expect(gap, "묶음에 두 줄 간격 식이 있다").not.toBeNull();
    // 조각마다 같은 번짐
    expect(arbitrary(pieces[1].className, "my-")).toBe(bleed);

    const at = (lineHeight: number) => ({
      bleed: evalCssLength(bleed!, tokens(lineHeight)),
      gap: evalCssLength(gap!, tokens(lineHeight)),
    });
    expect(at(22)).toEqual({ bleed: -11, gap: 22 }); // 100%
    expect(at(33)).toEqual({ bleed: -5.5, gap: 11 }); // 150%
    expect(at(44)).toEqual({ bleed: 0, gap: 0 }); // 200%
    expect(at(55)).toEqual({ bleed: 0, gap: 0 }); // 250% — 음수 간격 · 양수 번짐이 되지 않는다
    // 두 줄의 누르는 자리는 늘 맞닿는다 — 간격 = 번짐 × 2
    for (const lh of [22, 30, 44, 60])
      expect(at(lh).gap + 2 * at(lh).bleed).toBe(0);
    act(() => root.unmount());
  });

  it("조각의 누르는 자리는 touch-min 토큰(44) 이상이고 좌우 안쪽 여백 x1 이다", () => {
    const { root, pieces } = render();
    for (const p of pieces) {
      expect(p.className).toContain("min-h-(--touch-min)");
      expect(p.className).toContain("px-x1");
      expect(p.className).not.toMatch(/-my-\[11px\]|min-h-\[44px\]/);
    }
    act(() => root.unmount());
  });

  it('조각의 읽는 이름은 "날짜, …" · "시각, …" 로 따로 붙는다(time-picker.md #333)', () => {
    const { root, pieces } = render();
    expect(pieces.map((p) => p.getAttribute("aria-label"))).toEqual([
      "날짜, 12월 22일 (화)",
      "시각, 오후 1:35",
    ]);
    act(() => root.unmount());
  });
});
