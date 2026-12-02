/*
 * Groo Dialog 의 모양 — 수치 원본은 groo-design specs/components/dialog.yaml(값은 src/shared/ds/spec/dialog.json).
 * groo-design recipes/shadcn/components/ui/dialog.tsx 를 첫 판으로 가져왔다 — 이 파일은 모양 정의,
 * 컴포넌트는 dialog.tsx 다(컴포넌트 파일은 컴포넌트만 내보낸다 — 빠른 새로 고침).
 */
import { CLOSING_INERT } from "@/shared/ds/overlay/closing-surface";

import { OVERLAY_DIM_BOUNDS } from "@/shared/ds/overlay/dim-bounds";

// 딤 — 100ms 로 나타나고 사라진다. z-modal 100(L2)
export const DIALOG_OVERLAY = [
  // 덮는 범위 — 화면 위아래로 넘친다(키보드 아래 띠까지, overlay/dim-bounds.ts)
  OVERLAY_DIM_BOUNDS,
  "z-(--z-modal) bg-[var(--overlay-dim-light)] dark:bg-[var(--overlay-dim-dark)]",
  "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:[--tw-animation-duration:var(--motion-duration-d2)] data-[state=open]:ease-[var(--motion-ease-enter)]",
  "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:[--tw-animation-duration:var(--motion-duration-d2)] data-[state=closed]:ease-[var(--motion-ease-exit)]",
  // 사라지는 100ms 동안 누름을 흘려보낸다(overlay/closing-surface.ts)
  CLOSING_INERT,
].join(" ");

// 대화상자 — 정중앙, 좌우 20 은 남긴다, 높이는 화면의 80% 까지(dvh). z-modal-content 101. 열림 200ms enter-expressive 로 1.3 배에서
// 줄며 나타난다(모션 줄이기면 150ms 서서히). 닫힘 100ms exit 로 줄지 않고 사라진다.
// 길이는 --tw-animation-duration 으로 준다 — duration-* 는 transition-duration 도 바꿔 테마를 바꿀 때 색까지 번지게 한다
export const DIALOG_CONTENT = [
  "fixed left-1/2 top-1/2 z-(--z-modal-content) flex max-h-[80dvh] max-w-[calc(100%-var(--spacing-x5)*2)] -translate-x-1/2 -translate-y-1/2 flex-col",
  "overflow-hidden rounded-r5 bg-bg-layer-floating font-sans text-fg-neutral outline-none",
  "data-[state=open]:animate-in data-[state=open]:fade-in-0",
  "motion-safe:data-[state=open]:zoom-in-130 motion-safe:data-[state=open]:[--tw-animation-duration:var(--motion-duration-d4)] motion-safe:data-[state=open]:ease-[var(--motion-ease-enter-expressive)]",
  "motion-reduce:data-[state=open]:[--tw-animation-duration:var(--motion-duration-d3)] motion-reduce:data-[state=open]:ease-[var(--motion-ease-enter)]",
  "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:[--tw-animation-duration:var(--motion-duration-d2)] data-[state=closed]:ease-[var(--motion-ease-exit)]",
  // 사라지는 100ms 동안 누름을 흘려보낸다(overlay/closing-surface.ts)
  CLOSING_INERT,
].join(" ");

// 높이 상한 비율 — 위 max-h-[80dvh] 와 같은 값. 키보드가 떠 있는 동안은 보이는 영역 높이에 이 비율을 건다(useKeyboardViewport)
export const DIALOG_MAX_HEIGHT_RATIO = 0.8;

export const DIALOG_SIZE = { medium: "w-[480px]", large: "w-[800px]" } as const;

// 머리 — 위 24 · 좌우 24 · 아래 16 · 사이 6. 본문이 위로 스크롤되면 안쪽 아래 1px stroke-neutral-subtle(150ms) — 본문이 흐림 마스크를
// 걸어도 선이 흐려지지 않게 머리에 그린다. --dialog-divider 는 선 색의 이름표다(검사기가 색을 읽는다).
// 머리 바로 아래가 끝 흐림 없는 본문이면 아래 12 — 본문 위 안쪽 4 와 합쳐 16(dialog.yaml header.paddingBottom ·
// body.paddingTopBelowHeader, groo-design#280). 끝 흐림 본문 위면 16 그대로(본문 위 20 이 이미 초점 고리 자리)
export const DIALOG_HEADER = [
  "flex shrink-0 flex-col gap-x1_5 px-x6 pb-x4 pt-x6 [--dialog-divider:var(--color-stroke-neutral-subtle)]",
  "[&:has(+[data-slot=dialog-body]:not([data-scroll-fog]))]:pb-x3",
  "[transition:box-shadow_var(--motion-duration-color-transition)_var(--motion-ease-easing)]",
  "[&:has(~[data-slot=dialog-body][data-scrolled])]:shadow-[inset_0_-1px_0_0_var(--dialog-divider)]",
].join(" ");
// 닫기 버튼이 있으면 머리 오른쪽 52(24 + 아이콘 22 + 6)
export const DIALOG_HEADER_WITH_CLOSE = "pr-x13";
// 머리 오른쪽 동작(headerAction) — 닫기 단추가 있으면 그 왼쪽 사이 4, 없으면(입력 폼) 오른쪽 끝. 제목이 남은 폭에서 줄을 바꾼다.
// 머리 단추(닫기 · ⋮ · ←)는 모두 제목 첫 줄 가운데(위 24 + 제목 t8 줄 높이 ÷ 2 — 100% 에서 39)에 선다. 단추 · 아이콘은 px 그대로이고,
// 큰 글자에서 제목 줄이 높아지면 그 절반만큼 따라 내려간다(dialog.yaml close · groo-design #263)
export const DIALOG_HEADER_WITH_ACTION_CLOSE =
  "pr-[calc(var(--spacing-x13)+var(--spacing-x1)+36px+var(--spacing-x2))]";
export const DIALOG_HEADER_WITH_ACTION =
  "pr-[calc(var(--spacing-x4)+36px+var(--spacing-x2))]";
export const DIALOG_HEADER_ACTION_CLOSE =
  "absolute right-[calc(var(--spacing-x6)+22px+var(--spacing-x1))] top-[calc(var(--spacing-x6)+var(--text-t8--line-height)/2)] z-1 flex -translate-y-1/2 items-center";
export const DIALOG_HEADER_ACTION =
  "absolute right-x4 top-[calc(var(--spacing-x6)+var(--text-t8--line-height)/2)] z-1 flex -translate-y-1/2 items-center";
// 머리 왼쪽 뒤로 가기(onBack) — 시트와 같은 값: 보이는 40 · 아이콘 24 · 누르는 44, 아이콘이 왼쪽 24 에 오고 제목은 상자 오른쪽 사이 4 에서 시작한다
export const DIALOG_TITLE_WITH_BACK = "pl-[36px]";
export const DIALOG_BACK = [
  "absolute left-[calc(var(--spacing-x6)-8px)] top-[calc(var(--spacing-x6)+var(--text-t8--line-height)/2)] z-1 flex size-[40px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-fg-neutral [&>svg]:size-[24px]",
  "before:absolute before:left-1/2 before:top-1/2 before:size-[44px] before:-translate-x-1/2 before:-translate-y-1/2 before:content-['']",
  "[transition:background-color_var(--motion-duration-color-transition)_var(--motion-ease-easing)]",
  "hover:bg-bg-neutral-weak-pressed active:bg-bg-neutral-weak-pressed",
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stroke-focus-ring",
].join(" ");
export const DIALOG_TITLE = "m-0 text-t8 font-bold text-fg-neutral";
export const DIALOG_DESCRIPTION =
  "m-0 text-t5 font-normal text-fg-neutral-muted";

// 닫기 — 52 투명 상자 · 아이콘 22 fg-neutral-subtle. 상자 가운데가 제목 첫 줄 가운데(위 24 + 제목 줄 높이 ÷ 2)에 오고(100% 에서
// 아이콘 위 28), 아이콘이 오른쪽 24 에 오도록 상자를 (52 − 22) ÷ 2 = 15 만큼 당긴다. 글자가 커져도 닫기는 크기를 그대로 두고 첫 줄을 따른다.
// 누르면 bg-layer-floating-pressed + 2px 거리 축소(기준 52 → 0.962), 호버도 누름 색
export const DIALOG_CLOSE = [
  "absolute right-[calc(var(--spacing-x6)-15px)] top-[calc(var(--spacing-x6)+var(--text-t8--line-height)/2-26px)] flex size-[52px] cursor-pointer items-center justify-center",
  "rounded-r3 border-0 bg-transparent p-0 text-fg-neutral-subtle [&>svg]:size-[22px]",
  "[transition:background-color_var(--motion-duration-color-transition)_var(--motion-ease-easing),scale_var(--motion-duration-pressed-scale)_var(--motion-ease-pressed-scale)]",
  "hover:bg-bg-layer-floating-pressed active:bg-bg-layer-floating-pressed [--press-basis:52] active:[scale:calc(1-2/var(--press-basis))] motion-reduce:active:[scale:1]",
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stroke-focus-ring",
].join(" ");

// 본문 — 좌우 24, 이 안에서만 스크롤. 맨 앞 자식(머리가 없으면)이면 위 24, 바닥이 뒤따르지 않으면 아래 24.
// 끝에 닿아도 뒤 화면이 따라 스크롤되지 않는다(overscroll-behavior: contain — Scroll Area, 2026-10-10)
export const DIALOG_BODY = [
  "min-h-0 flex-1 overflow-y-auto overscroll-contain px-x6 first:pt-x6",
  "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-stroke-focus-ring",
].join(" ");
// 머리 바로 아래면 위 안쪽 4 — 머리 아래 12 와 합쳐 16. 첫 줄 컨트롤(36 이상)의 초점 고리가 스크롤 칸 안에 든다. 머리가 없으면 위 24 그대로.
// 바닥 바로 위면 아래 안쪽 4 — 바닥 위 12 와 합쳐 16(dialog.yaml body.paddingBottomAboveFooter · footer.paddingTop).
// 바닥이 뒤따르지 않으면 아래 24 — "맨 끝 자식" 으로 가리지 않는다. 보이는 제목이 없으면 숨은 제목이 본문 뒤에 붙어 본문이 맨 끝이
// 아니게 되기 때문이다(그때도 바닥이 없으니 아래 24, groo-design#281).
// 스크롤 여유 위 · 아래 4 는 머리 · 바닥이 있든 없든 — 키보드로 옮긴 칸이 칸 위 · 아래 끝에서 4 띄우고 멈춰 초점 고리가 잘리지 않는다
// (body.scrollPadding). 본문 안 여백과는 따로다 — 겉모습은 그대로
export const DIALOG_BODY_PLAIN = [
  "[&:not(:has(+[data-slot=dialog-footer]))]:pb-x6 [&:has(+[data-slot=dialog-footer])]:pb-x1 scroll-pt-x1 scroll-pb-x1",
  "[[data-slot=dialog-header]+&]:pt-x1",
].join(" ");
// 끝 흐림(scrollFog) — 본문 안 여백 위 20(머리가 없으면 24 그대로) · 아래 80(바닥이 있어도), 스크롤 여유도 위 20 · 아래 80
export const DIALOG_BODY_FOG =
  "pt-[20px] pb-[80px] scroll-pt-[20px] scroll-pb-[80px]";

// 바닥 — 위 16 · 좌우 24 · 아래 24, 오른쪽 정렬 [취소] [저장], 사이 8. Button small 36.
// 큰 글자로 나란한 버튼이 한 줄에 들지 않으면 세로로 쌓는다 — 줄바꿈 거꾸로라 뒤(주) 버튼이 위, 쌓인 줄 사이도 8. 한 버튼이 바닥 폭보다
// 길면 라벨 끝을 "…" 로 줄인다(button.md "글자 크기 설정" — 시트 · 확인창 바닥의 ResponsivePair 와 같은 규칙).
// 바로 위가 끝 흐림 없는 본문이면 위 12 — 본문 아래 안쪽 4 와 합쳐 16(dialog.yaml footer.paddingTop, groo-design#280).
// 끝 흐림 본문 위면 16 그대로(본문 아래 80 이 이미 초점 고리 자리)
export const DIALOG_FOOTER =
  "flex shrink-0 flex-wrap-reverse items-center justify-end gap-x2 px-x6 pb-x6 pt-x4 [[data-slot=dialog-body]:not([data-scroll-fog])+&]:pt-x3";
