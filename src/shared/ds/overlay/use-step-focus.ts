import * as React from "react";

import {
  findBySignature,
  focusSurfaceTitle,
  focusWithin,
  pressSignature,
  recentPressIn,
  sameHead,
  takeStepBack,
  type PressSignature,
} from "./overlay-utils";

interface StepMark {
  el: Element;
  signature: PressSignature;
}

/*
 * 두 단계 표면(시트 · 대화상자 안의 단계)의 초점 — bottom-sheet.md "두 단계 시트의 머리 ← · 초점 · 뒤로 가기". 앱 PStepFocus 와
 * 같은 규칙이다.
 *
 *   - 다음 단계로 들어가면 앞 단계에서 누른 자리를 그 단계에 맡겨 두고, 초점을 새 단계의 제목으로 옮긴다.
 *   - 지나온 단계로 돌아오면(← · [완료] · 저장 뒤 상세) 그 단계에서 누른 자리 — 다시 그려져 요소가 바뀌었으면 표지가 같은 자리 —
 *     로, 없으면 돌아온 단계의 제목으로. 지나온 적 없는 단계라도 깊이가 작아졌거나 ← 를 누르고 바뀌었으면 돌아오기다.
 *
 * 단계는 깊이(`step`, 기본은 ← 가 있으면 1)와 열쇠(`stepKey`)로 가른다. 들어간 단계가 제 첫 자리를 정했으면(새 자산 2단계의 이름
 * 칸 · 거래 추가 2단계의 거래처 칸 — I-17 7) 그대로 둔다 — 초점이 이미 표면 안의 다른 자리(누른 단추가 아닌 곳)에 있으면 내용이
 * 옮긴 것이다. 표면이 처음 열릴 때는 건드리지 않는다 — 여는 초점은 표면의 몫이다. 화면 낭독은 제목으로 옮긴 초점(tabindex -1)을
 * 따라 새 단계 제목을 읽는다.
 */
interface StepEntry {
  depth: number;
  key: React.Key;
  /** 이 단계를 떠날 때(다음 단계로 들어갈 때) 누른 자리 */
  mark: StepMark | null;
}

export function useStepFocus(
  surface: HTMLElement | null,
  depth: number,
  key: React.Key,
) {
  const stack = React.useRef<StepEntry[]>([{ depth, key, mark: null }]);
  React.useEffect(() => {
    const entries = stack.current;
    const top = entries[entries.length - 1]!;
    if (top.depth === depth && top.key === key) return;
    const backPressed = surface ? takeStepBack(surface) : false;
    const pressed = surface ? recentPressIn(surface) : null;
    let earlier = -1;
    entries.forEach((e, i) => {
      if (e.depth === depth && e.key === key) earlier = i;
    });
    const back =
      (earlier >= 0 && earlier < entries.length - 1) ||
      depth < top.depth ||
      (depth === top.depth && backPressed);
    if (!back) {
      top.mark = pressed;
      entries.push({ depth, key, mark: null });
      if (surface && !placedByContent(surface, pressed?.el ?? null))
        focusSurfaceTitle(surface);
      return;
    }
    const at =
      earlier >= 0 ? earlier : entries.length >= 2 ? entries.length - 2 : -1;
    const mark = at >= 0 ? entries[at]!.mark : null;
    stack.current = [
      ...(at >= 0 ? entries.slice(0, at) : []),
      { depth, key, mark: null },
    ];
    if (!surface) return;
    // 누른 요소가 그대로 남아 같은 이름(값만 바뀐 줄도)이면 그 요소, 아니면(지워짐 · 다른 단추로 고쳐 씀) 표지가 같은 자리
    const same =
      mark?.el.isConnected &&
      surface.contains(mark.el) &&
      sameHead(pressSignature(mark.el), mark.signature);
    const target = mark
      ? same
        ? mark.el
        : findBySignature(surface, mark.signature)
      : null;
    if (target && focusWithin(target)) return;
    focusSurfaceTitle(surface);
  }, [surface, depth, key]);
}

/** 새 단계의 내용이 초점을 이미 제 자리에 두었다 — 표면 안의 붙어 있는 곳이고, 표면 자체 · 누른 단추가 아니다 */
function placedByContent(surface: HTMLElement, pressed: Element | null) {
  const active = surface.ownerDocument.activeElement;
  return (
    active instanceof HTMLElement &&
    active !== surface &&
    active !== pressed &&
    active.isConnected &&
    surface.contains(active)
  );
}
