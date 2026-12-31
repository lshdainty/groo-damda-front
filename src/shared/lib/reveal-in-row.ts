import type * as React from "react";

import { isKeyboardFocus } from "./input-modality";

/**
 * 가로 스크롤 줄에서 칸 하나를 가까운 쪽으로 드러낸다 — 줄만 스크롤하고, 가장자리와 줄의 scroll-padding 만큼 띄운다.
 * 이미 그 안에 있으면 그대로다.
 */
export function revealInRow(
  row: HTMLElement,
  item: HTMLElement,
  behavior: ScrollBehavior = "auto",
) {
  if (row.scrollWidth <= row.clientWidth) return;
  const pad = parseFloat(getComputedStyle(row).scrollPaddingLeft) || 0;
  const start = item.offsetLeft - pad;
  const end = item.offsetLeft + item.offsetWidth + pad - row.clientWidth;
  const to = row.scrollLeft > start ? start : row.scrollLeft < end ? end : null;
  if (to !== null) row.scrollTo({ left: to, behavior });
}

/**
 * 키보드 초점이 온 칸을 드러낸다(가로 줄의 onFocus) — 크롬은 반쯤 보이는 칸에 초점이 오면 스크롤하지 않아 초점 링이 줄
 * 끝에서 잘린다. 칸은 줄의 바로 안 자식이다(입력값 칩은 지우기가 아니라 칩). 누른 초점은 그대로 둔다 — 누르는 자리가 밀리지 않게.
 */
export function revealFocusedInRow(e: React.FocusEvent<HTMLElement>) {
  const row = e.currentTarget;
  if (!isKeyboardFocus(e.target)) return;
  let item: HTMLElement | null = e.target as HTMLElement;
  while (item && item.parentElement !== row) item = item.parentElement;
  if (item) revealInRow(row, item);
}

/** 줄 밖에서 초점이 들어올 때만 — 줄 안에서 화살표로 옮기면 고른 칸을 미끄러지며 드러내는 탭 목록이 쓴다 */
export function revealEnteredInRow(e: React.FocusEvent<HTMLElement>) {
  const from = e.relatedTarget;
  // 줄 자신에서 오는 초점은 들어오는 길이다 — Radix 는 줄이 먼저 받아 고른 탭으로 넘긴다
  if (from !== e.currentTarget && e.currentTarget.contains(from)) return;
  revealFocusedInRow(e);
}
