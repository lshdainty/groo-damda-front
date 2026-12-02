/*
 * Groo Side Panel 의 모양 — 수치 원본은 groo-design specs/components/side-panel.yaml(값은 src/shared/ds/spec/side-panel.json).
 * groo-design recipes/shadcn/components/ui/side-panel.tsx 를 첫 판으로 가져왔다 — 이 파일은 모양 정의,
 * 컴포넌트는 side-panel.tsx 다(컴포넌트 파일은 컴포넌트만 내보낸다 — 빠른 새로 고침).
 */
import { CLOSING_INERT } from "@/shared/ds/overlay/closing-surface";
import { OVERLAY_DIM_BOUNDS } from "@/shared/ds/overlay/dim-bounds";

// 딤 — 300ms enter 로 나타나고 300ms exit 로 사라진다(모션 줄이기면 150ms). z-modal 100(L2)
export const SIDE_PANEL_OVERLAY = [
  // 덮는 범위 — 화면 위아래로 넘친다(키보드 아래 띠까지, overlay/dim-bounds.ts — Dialog 와 같다)
  OVERLAY_DIM_BOUNDS,
  "z-(--z-modal) bg-[var(--overlay-dim-light)] dark:bg-[var(--overlay-dim-dark)]",
  "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:[--tw-animation-duration:var(--motion-duration-d6)] data-[state=open]:ease-[var(--motion-ease-enter)]",
  "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:[--tw-animation-duration:var(--motion-duration-d6)] data-[state=closed]:ease-[var(--motion-ease-exit)]",
  "motion-reduce:data-[state]:[--tw-animation-duration:var(--motion-duration-d3)]",
  // 사라지는 동안 누름을 흘려보낸다(overlay/closing-surface.ts)
  CLOSING_INERT,
].join(" ");

// 패널 — 오른쪽 끝, 높이 전체(dvh), 모서리 · 그림자 · 선 없음, 아래 안전 영역. 화면의 80% 를 넘지 않는다(딤이 늘 20% 남는다).
// 붙은 쪽 안전 영역(가로 노치)은 폭에 더하고 그만큼 안쪽 여백을 둔다. 300ms enter-expressive 로 오른쪽에서 미끄러져 들어오고
// 300ms exit-expressive 로 나간다 — 모션 줄이기면 미끄러지지 않고 150ms 서서히
export const SIDE_PANEL_CONTENT = [
  "fixed inset-y-0 right-0 z-(--z-modal-content) flex h-dvh max-h-dvh max-w-[calc(80%+env(safe-area-inset-right))] flex-col",
  "bg-bg-layer-floating pb-[env(safe-area-inset-bottom)] pr-[env(safe-area-inset-right)] font-sans text-fg-neutral outline-none",
  "data-[state=open]:animate-in data-[state=closed]:animate-out",
  "data-[state=open]:[--tw-animation-duration:var(--motion-duration-d6)] data-[state=open]:ease-[var(--motion-ease-enter-expressive)]",
  "data-[state=closed]:[--tw-animation-duration:var(--motion-duration-d6)] data-[state=closed]:ease-[var(--motion-ease-exit-expressive)]",
  "motion-safe:data-[state=open]:slide-in-from-right motion-safe:data-[state=closed]:slide-out-to-right",
  "motion-reduce:data-[state=open]:fade-in-0 motion-reduce:data-[state=closed]:fade-out-0 motion-reduce:data-[state]:[--tw-animation-duration:var(--motion-duration-d3)] motion-reduce:data-[state]:ease-[var(--motion-ease-enter)]",
  CLOSING_INERT,
].join(" ");

// 폭 — small 480 · medium 720(기본) · large 960, 붙은 쪽 안전 영역을 더한다
export const SIDE_PANEL_SIZE = {
  small: "w-[calc(480px+env(safe-area-inset-right))]",
  medium: "w-[calc(720px+env(safe-area-inset-right))]",
  large: "w-[calc(960px+env(safe-area-inset-right))]",
} as const;

// 머리 — 위 24(+ 위 안전 영역) · 좌우 24 · 아래 16 · 최소 70 · 사이 6. 본문이 위로 스크롤되면 안쪽 아래 1px stroke-neutral-subtle(150ms) —
// 본문이 흐림 마스크를 걸어도 선이 흐려지지 않게 머리에 그린다. --side-panel-divider 는 선 색의 이름표다(검사기가 색을 읽는다).
// 머리 바로 아래(닫기 버튼 건너)가 끝 흐림 없는 본문이면 아래 12 · 최소 66 — 본문 위 안쪽 4 와 합쳐 16 · 70(side-panel.yaml, groo-design#276)
export const SIDE_PANEL_HEADER = [
  "flex min-h-[calc(70px+env(safe-area-inset-top))] shrink-0 flex-col gap-x1_5 px-x6 pb-x4 pt-[calc(var(--spacing-x6)+env(safe-area-inset-top))]",
  "[&:has(+[data-slot=side-panel-body]:not([data-scroll-fog]))]:pb-x3 [&:has(+[data-slot=side-panel-body]:not([data-scroll-fog]))]:min-h-[calc(66px+env(safe-area-inset-top))]",
  "[&:has(~[data-slot=side-panel-close]+[data-slot=side-panel-body]:not([data-scroll-fog]))]:pb-x3 [&:has(~[data-slot=side-panel-close]+[data-slot=side-panel-body]:not([data-scroll-fog]))]:min-h-[calc(66px+env(safe-area-inset-top))]",
  "[--side-panel-divider:var(--color-stroke-neutral-subtle)]",
  "[transition:box-shadow_var(--motion-duration-color-transition)_var(--motion-ease-easing)]",
  "[&:has(~[data-slot=side-panel-body][data-scrolled])]:shadow-[inset_0_-1px_0_0_var(--side-panel-divider)]",
].join(" ");
// 닫기 버튼이 있으면 머리 오른쪽 52(24 + 아이콘 22 + 6)
export const SIDE_PANEL_HEADER_WITH_CLOSE = "pr-x13";
export const SIDE_PANEL_TITLE = "m-0 text-t8 font-bold text-fg-neutral";
export const SIDE_PANEL_DESCRIPTION =
  "m-0 text-t5 font-normal text-fg-neutral-muted";

// 닫기 — 52 투명 상자 · 아이콘 22 fg-neutral-subtle(px — 글자 크기를 따르지 않는다). 상자 가운데가 제목 첫 줄 가운데(위 24 + 제목 줄
// 높이 ÷ 2)에 오고(100% 에서 아이콘 위 28), 아이콘이 오른쪽 24 에 오도록 상자를 (52 − 22) ÷ 2 = 15 만큼 당긴다(붙은 쪽 안전 영역을 더한다).
// 누르면 bg-layer-floating-pressed + 2px 거리 축소(기준 52 → 0.962), 호버도 누름 색
export const SIDE_PANEL_CLOSE = [
  "absolute right-[calc(var(--spacing-x6)-15px+env(safe-area-inset-right))] top-[calc(var(--spacing-x6)+var(--text-t8--line-height)/2-26px+env(safe-area-inset-top))] flex size-[52px] cursor-pointer items-center justify-center",
  "rounded-r3 border-0 bg-transparent p-0 text-fg-neutral-subtle [&>svg]:size-[22px]",
  "[transition:background-color_var(--motion-duration-color-transition)_var(--motion-ease-easing),scale_var(--motion-duration-pressed-scale)_var(--motion-ease-pressed-scale)]",
  "hover:bg-bg-layer-floating-pressed active:bg-bg-layer-floating-pressed [--press-basis:52] active:[scale:calc(1-2/var(--press-basis))] motion-reduce:active:[scale:1]",
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stroke-focus-ring",
].join(" ");

// 본문 — 좌우 24, 이 안에서만 스크롤. 맨 끝 자식(바닥이 없으면)이면 아래 24. 끝에 닿아도 뒤 화면이 따라 스크롤되지 않는다
export const SIDE_PANEL_BODY = [
  "min-h-0 flex-1 overflow-y-auto overscroll-contain px-x6",
  "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-stroke-focus-ring",
].join(" ");
// 머리 바로 아래(닫기 버튼 건너)면 위 안쪽 4 — 머리 아래 12 와 합쳐 16. 첫 줄 컨트롤(36 이상)의 초점 고리가 스크롤 칸 안에 든다.
// 스크롤 여유도 위 4 — 키보드로 옮긴 칸이 칸 위 끝에 붙지 않아 초점 고리가 잘리지 않는다.
// 바닥 바로 위면 아래 안쪽 4 — 바닥 위 12 와 합쳐 16(side-panel.yaml body.paddingBottomAboveFooter · footer.paddingTop, groo-design#279).
// 스크롤 여유 아래 4 는 바닥이 있든 없든 — 키보드로 내려간 칸이 칸 아래 끝에서 4 띄우고 멈춘다(body.scrollPadding)
export const SIDE_PANEL_BODY_PLAIN = [
  "last:pb-x6 [&:has(+[data-slot=side-panel-footer])]:pb-x1 scroll-pb-x1",
  "[[data-slot=side-panel-header]+&]:pt-x1 [[data-slot=side-panel-header]+&]:scroll-pt-x1",
  "[[data-slot=side-panel-close]+&]:pt-x1 [[data-slot=side-panel-close]+&]:scroll-pt-x1",
].join(" ");
// 끝 흐림(scrollFog) — 본문 안 여백 위 20 · 아래 80(바닥이 있어도), 스크롤 여유도 위 20 · 아래 80
export const SIDE_PANEL_BODY_FOG =
  "pt-[20px] pb-[80px] scroll-pt-[20px] scroll-pb-[80px]";

// 바닥 — 위 16 · 좌우 24 · 아래 24, 오른쪽 정렬 [취소] [저장], 사이 8. Button small 36.
// 바로 위가 끝 흐림 없는 본문이면 위 12 — 본문 아래 안쪽 4 와 합쳐 16(side-panel.yaml footer.paddingTop, groo-design#279).
// 끝 흐림 본문 위면 16 그대로(본문 아래 80 이 이미 초점 고리 자리)
export const SIDE_PANEL_FOOTER =
  "flex shrink-0 items-center justify-end gap-x2 px-x6 pb-x6 pt-x4 [[data-slot=side-panel-body]:not([data-scroll-fog])+&]:pt-x3";
