import * as React from "react";

import { readKeyboardViewport } from "@/shared/ds/overlay";

import { FOCUS_RING_OUTSET } from "../model/shell-insets";

/** 초점을 옮기는 키 */
const MOVE_KEYS = new Set([
  "Tab",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
]);

/** 머리 아래에 붙는 본문의 줄 — 달 줄 · 캘린더 머리 · Scroll Auto Hide(검색 칩 줄 · 원장 머리) */
const PINNED = "[data-shell-pinned], [data-scroll-auto-hide]";

const px = (value: string) => Number.parseFloat(value) || 0;

/** 붙은 줄이 덮는 끝(화면 y). expanded 면 숨은 부분까지 다 드러낸 높이로 본다 */
function pinnedBottom(main: HTMLElement, target: Element, expanded: boolean) {
  let bottom = 0;
  for (const row of main.querySelectorAll<HTMLElement>(PINNED)) {
    if (row.contains(target)) continue;
    const style = getComputedStyle(row);
    if (style.position !== "sticky") continue;
    const rect = row.getBoundingClientRect();
    const shift = /^matrix(3d)?\((.+)\)$/.exec(style.transform);
    const values = shift?.[2]?.split(",") ?? [];
    const hidden = px(values[shift?.[1] ? 13 : 5] ?? "0");
    // 아직 붙지 않고 본문 자리에 있는 줄은 덮지 않는다
    if (rect.top - hidden > px(style.top) + 1) continue;
    bottom = Math.max(bottom, rect.bottom - (expanded ? hidden : 0));
  }
  return bottom;
}

/**
 * 떠 있는 스낵바의 윗변(화면 y) — 없거나 사라지는 중이거나 [target] 과 가로로 겹치지 않으면 Infinity. 나타날 때 0.8 배에서 커지고 자리도 200ms 로 옮겨 가므로 그려진
 * 상자가 아니라 다 선 자리로 센다. 줄어든 탭 바를 따라 내려가 있어도 펼친 탭 바([bar]) 위로 본다.
 */
function snackbarTop(target: Element, bar: number) {
  const band = document.querySelector<HTMLElement>(
    '[data-slot="snackbar-region"] > [data-slot="snackbar"][data-state="open"]',
  );
  const region = band?.parentElement;
  if (!band || !region) return Infinity;
  // 배율은 가운데에서 줄어드니 가운데는 그대로다
  const drawn = band.getBoundingClientRect();
  const center = (drawn.left + drawn.right) / 2;
  const half = band.offsetWidth / 2 + FOCUS_RING_OUTSET;
  const rect = target.getBoundingClientRect();
  if (rect.right <= center - half || rect.left >= center + half)
    return Infinity;
  const style = getComputedStyle(region);
  const bottom = Math.max(
    bar,
    px(style.bottom),
    px(region.style.getPropertyValue("--snackbar-avoid")),
  );
  return (
    window.innerHeight - bottom - px(style.paddingBottom) - band.offsetHeight
  );
}

/**
 * 키보드로 온 초점이 머리 · 붙은 줄 · 탭 바 · 스낵바에 가리면 초점 고리까지 보일 만큼만 문서를 옮긴다(DESIGN.md "하단 탭 바에 가린 초점").
 *
 * - 브라우저는 화면 밖 요소를 가운데로 끌어와 필요보다 많이 옮기고, 본문 안에 붙은 줄은 모른다. 그래서 키를 누를 때의 스크롤 자리에서
 *   다시 셈한다. 위 · 아래 한계는 `<html>` 의 scroll-padding(머리 · 펼친 탭 바 + 고리), 붙은 줄, 떠 있는 스낵바다.
 * - 초점이 온 뒤에 뜬 스낵바 때문에는 움직이지 않는다 — 다음에 옮긴 초점부터 그 위에 보인다.
 * - 이미 다 보이면 움직이지 않는다. 보이는 자리보다 큰 요소는 윗변을 맞춘다.
 * - 키(Tab · 화살표 · Home · End)로 옮긴 초점만 본다. 붙은 줄 안의 초점, 화면 키보드가 떠 있을 때는 손대지 않는다.
 */
export function useFocusClearOfBars(enabled: boolean) {
  React.useEffect(() => {
    if (!enabled) return;
    const root = document.documentElement;
    let from: number | null = null;
    let target: HTMLElement | null = null;
    let frame = 0;

    const reveal = () => {
      const main = document.getElementById("main");
      if (from === null || !target?.isConnected || !main) return;
      if (readKeyboardViewport()) return;
      const pinned = target.closest(PINNED);
      if (pinned && getComputedStyle(pinned).position === "sticky") return;

      const arrived = root.scrollTop;
      const at = arrived + target.getBoundingClientRect().top;
      if (arrived !== from) root.scrollTop = from;
      // 붙은 줄 · 고정된 것 안의 요소는 문서를 옮겨도 화면 자리가 그대로다
      if (
        Math.abs(root.scrollTop + target.getBoundingClientRect().top - at) > 1
      )
        return;

      const style = getComputedStyle(root);
      const head = px(style.scrollPaddingTop);
      const covered = px(style.scrollPaddingBottom);
      const floor = Math.min(
        window.innerHeight - covered,
        snackbarTop(target, covered - FOCUS_RING_OUTSET) - FOCUS_RING_OUTSET,
      );
      // 위로 옮기면 숨었던 줄이 드러나고 붙는 줄도 달라진다 — 옮긴 자리에서 다시 본다
      for (let i = 0; i < 3; i++) {
        const rect = target.getBoundingClientRect();
        const visible = Math.max(
          head,
          pinnedBottom(main, target, false) + FOCUS_RING_OUTSET,
        );
        const full = Math.max(
          head,
          pinnedBottom(main, target, true) + FOCUS_RING_OUTSET,
        );
        let delta = 0;
        if (rect.top < visible) delta = rect.top - full;
        else if (rect.bottom > floor)
          delta = Math.min(rect.bottom - floor, rect.top - visible);
        if (Math.abs(delta) < 0.5) return;
        const before = root.scrollTop;
        root.scrollTop =
          before + (delta < 0 ? Math.floor(delta) : Math.ceil(delta));
        if (root.scrollTop === before) return;
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      from = MOVE_KEYS.has(event.key) ? root.scrollTop : null;
      target = null;
    };
    const onPointerDown = () => {
      from = null;
    };
    const onFocusIn = (event: FocusEvent) => {
      const main = document.getElementById("main");
      if (from === null || !(event.target instanceof HTMLElement)) return;
      if (event.target === main || !main?.contains(event.target)) return;
      target = event.target;
      // 브라우저가 초점 앞뒤 어느 쪽에서 스크롤하든 그리기 전에 맞춘다
      reveal();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        reveal();
        from = null;
      });
    };

    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [enabled]);
}
