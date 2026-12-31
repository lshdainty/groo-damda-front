/*
 * 차트 툴팁이 놓일 수 있는 세로 자리 — 위 끝은 고정된 머리 · 탭의 아랫변, 아래 끝은 메뉴 막대의 윗변(디자인시스템 판정 2026-12-31 T1).
 * 선 · 막대 · 도넛(chart.tsx)과 열지도(chart-heatmap.tsx)가 같은 계산을 쓴다.
 */

/** 툴팁과 놓일 자리 끝 사이(chart.md 열지도 "좌우는 화면 끝에서 8 안으로") */
export const TOOLTIP_EDGE = 8;

/** 이름을 한 줄("…")로 줄인 툴팁 — 툴팁 상자에 붙이고 ChartTooltipRow 의 이름이 읽는다 */
const ONE_LINE_ATTR = "data-one-line";

const isStuckCandidate = (el: Element): el is HTMLElement => {
  if (!(el instanceof HTMLElement)) return false;
  const style = getComputedStyle(el);
  return style.position === "sticky" && style.top !== "auto";
};

/** [chart] 가 든 스크롤 영역에서 고정된 줄 · 메뉴 막대를 뺀 위아래 끝(화면 좌표) */
export function tooltipRoom(chart: HTMLElement): {
  top: number;
  bottom: number;
} {
  let top = 0;
  let bottom = window.innerHeight;
  const pinned: DOMRect[] = [];
  // 차트보다 앞에 있는 sticky 줄만 차트를 덮는다 — 조상마다 앞 형제를 본다
  for (
    let node: HTMLElement | null = chart;
    node && node !== document.body;
    node = node.parentElement
  ) {
    for (
      let el = node.previousElementSibling;
      el;
      el = el.previousElementSibling
    )
      if (isStuckCandidate(el)) pinned.push(el.getBoundingClientRect());
    const parent: HTMLElement | null = node.parentElement;
    if (
      parent &&
      parent !== document.body &&
      /auto|scroll/.test(getComputedStyle(parent).overflowY)
    ) {
      const r = parent.getBoundingClientRect();
      top = Math.max(top, r.top);
      bottom = Math.min(bottom, r.bottom);
      break;
    }
  }
  // 위에서부터 이어 붙은 줄 — 아직 제자리에 있는(붙지 않은) 줄은 세지 않는다
  pinned.sort((a, b) => a.top - b.top);
  for (const r of pinned)
    if (r.height > 0 && r.top <= top + 1) top = Math.max(top, r.bottom);

  // 메뉴 막대 — 덮였거나(inert) 숨은 막대는 세지 않는다
  for (const nav of document.querySelectorAll<HTMLElement>(
    "[data-slot=bottom-navigation]",
  )) {
    if (nav.closest("[inert], [aria-hidden=true]")) continue;
    if (getComputedStyle(nav).visibility === "hidden") continue;
    const r = nav.getBoundingClientRect();
    if (r.height > 0) bottom = Math.min(bottom, r.top);
  }
  return { top, bottom };
}

/**
 * 툴팁 윗변의 화면 좌표 — [top] 에 두려던 툴팁을 놓일 자리 안(끝에서 8)으로 옮긴다. 그래도 다 안 들어가면 이름을 한 줄로 줄이고,
 * 그것도 안 들어가는 아주 낮은 화면은 맨 아래 금액 줄이 보이게 아래 끝에 맞춘다.
 */
export function fitTooltipTop(
  tip: HTMLElement,
  chart: HTMLElement,
  top: (height: number, room: { top: number; bottom: number }) => number,
): number {
  const room = tooltipRoom(chart);
  tip.removeAttribute(ONE_LINE_ATTR);
  if (tip.offsetHeight > room.bottom - room.top - TOOLTIP_EDGE * 2)
    tip.setAttribute(ONE_LINE_ATTR, "");
  const height = tip.offsetHeight;
  return Math.min(
    Math.max(top(height, room), room.top + TOOLTIP_EDGE),
    room.bottom - TOOLTIP_EDGE - height,
  );
}
