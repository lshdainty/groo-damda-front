/*
 * Groo Searchable List 의 줄 · 검색칸 자리 상수 — 수치 원본은 groo-design specs/components/searchable-list.yaml
 * (값은 src/shared/ds/spec/searchable-list.json). 줄 · 검색칸의 나머지 값은 list.yaml · input.yaml 이다.
 * 컴포넌트와 규칙은 searchable-list.tsx 머리 주석이다.
 */

// 줄 — 바탕 층(::before — 강조 · 누름, 줄지 않는다)과 콘텐츠 층(누르면 2px 거리 축소). 바탕은 줄 폭 전체(0 · 모서리 0)에서
// 짚으면 좌우 6 · 모서리 10 으로 들어오며 150ms 에 색과 함께 바뀐다(Menu · List, Q-009-3). 화살표로 옮기는 동안은 전환 없이 바로
export const OPTION = [
  "group/sl-option relative flex w-full cursor-pointer select-none outline-none",
  "before:pointer-events-none before:absolute before:inset-y-0 before:inset-x-0 before:rounded-none before:bg-transparent before:content-['']",
  "data-[highlighted]:before:inset-x-x1_5 data-[highlighted]:before:rounded-r2_5 data-[highlighted]:before:bg-bg-layer-default-pressed",
  "active:before:inset-x-x1_5 active:before:rounded-r2_5 active:before:bg-bg-layer-default-pressed",
  "before:[transition:background-color_var(--motion-duration-color-transition)_var(--motion-ease-easing),inset_var(--motion-duration-color-transition)_var(--motion-ease-easing),border-radius_var(--motion-duration-color-transition)_var(--motion-ease-easing)]",
  "[[data-highlight-source=keyboard]_&]:before:transition-none",
].join(" ");

export const OPTION_CONTENT = [
  "relative flex min-h-x12 w-full items-center px-global-gutter py-x3",
  "[transition:scale_var(--motion-duration-pressed-scale)_var(--motion-ease-pressed-scale)]",
  "group-active/sl-option:[scale:calc(1-2/var(--press-basis))] motion-reduce:group-active/sl-option:[scale:1]",
].join(" ");

// 검색칸 자리 — 위에 붙는다(목록만 스크롤). 좌우 24 안에 두어 돋보기와 줄의 앞 붙이개가 한 줄에 선다. 바탕은 놓인 자리의 면
export const FIELD_STICKY = "sticky top-0 z-1 px-global-gutter";
// 0건 · 실패는 결과 자리 위(검색칸 바로 아래)에 붙인다 — Result Section 의 남는 높이 채우기(grow · 세로 가운데)를 끈다.
// 높이를 고정한 시트 · 팝오버에서도 세로 가운데로 내리지 않는다(폰 키보드에 가리지 않고, 치는 손 바로 위에 뜬다). 위아래 16 · 가로 가운데는
// 그대로(searchable-list.yaml status.align)
export const STATUS_TOP = "grow-0";
export const FIELD_SURFACE = {
  sheet: "bg-bg-layer-floating",
  inline: "bg-bg-layer-default",
  // 바깥 칸은 묶음 안 검색칸을 두지 않는다(화면의 Input) — 쓰면 시트 · 팝오버와 같은 면
  anchored: "bg-bg-layer-floating",
} as const;

// 바깥 칸(anchored)의 표면 — Popover 를 칸 아래 8 · 칸 왼쪽 끝에, 폭은 칸 폭(Popover 의 320 ~ 480 안). 목록은 위아래 8 안에서 스크롤
export const ANCHORED_SURFACE = "w-(--radix-popover-trigger-width)";
export const ANCHORED_BODY =
  "min-h-0 flex-1 overflow-y-auto overscroll-contain py-x2";
// 바깥 칸 줄의 앞 아이콘 — List 줄의 앞 아이콘 22(searchable-list.yaml#placement prefix.size)
export const ANCHORED_PREFIX_ICON = "[&>svg]:size-[22px]";

// 누르는 순간 기준 길이 max(높이, 폭 ÷ 4, 24) 를 --press-basis 로 — 줄은 폭 ÷ 4 가 커서 세로로는 2px 보다 덜 준다(List 와 같다)
export function measurePress(el: HTMLElement) {
  el.style.setProperty(
    "--press-basis",
    String(Math.max(el.offsetHeight, el.offsetWidth / 4, 24)),
  );
}
