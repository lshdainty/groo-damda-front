/*
 * Groo Bottom Sheet 의 모양 — 수치 원본은 groo-design specs/components/bottom-sheet.yaml(값은 src/shared/ds/spec/bottom-sheet.json).
 * groo-design recipes/shadcn/components/ui/bottom-sheet.tsx 를 첫 판으로 가져왔다 — 이 파일은 모양 정의,
 * 컴포넌트는 bottom-sheet.tsx 다(컴포넌트 파일은 컴포넌트만 내보낸다 — 빠른 새로 고침).
 */
import { CLOSING_INERT } from "@/shared/ds/overlay/closing-surface";

import { OVERLAY_DIM_BOUNDS } from "@/shared/ds/overlay/dim-bounds";

// 딤 — 300ms enter 로 나타나고 200ms exit 로 사라진다(모션 줄이기면 150ms). 끌다 놓아 제자리로 갈 때도 200ms exit 로 돌아오고,
// 끄는 동안(바로 뒤 시트에 .vaul-dragging)은 손가락을 바로 따른다
export const SHEET_OVERLAY = [
  // 덮는 범위 — 화면 위아래로 넘친다(키보드 아래 띠까지, overlay/dim-bounds.ts)
  OVERLAY_DIM_BOUNDS,
  "z-(--z-modal) bg-[var(--overlay-dim-light)] dark:bg-[var(--overlay-dim-dark)]",
  "[animation-duration:var(--sheet-anim-duration)]! [animation-timing-function:var(--sheet-anim-ease)]!",
  "data-[state=open]:[--sheet-anim-duration:var(--motion-duration-d6)] data-[state=open]:[--sheet-anim-ease:var(--motion-ease-enter)]",
  "data-[state=closed]:[--sheet-anim-duration:var(--motion-duration-d4)] data-[state=closed]:[--sheet-anim-ease:var(--motion-ease-exit)]",
  "motion-reduce:data-[state]:[--sheet-anim-duration:var(--motion-duration-d3)]",
  "[&:not(:has(+.vaul-dragging))]:[transition:opacity_var(--motion-duration-d4)_var(--motion-ease-exit)]!",
  // 내려가는 200ms 동안 누름을 흘려보낸다 — 닫자마자 누른 하단 탭이 씹히지 않게(overlay/closing-surface.ts)
  CLOSING_INERT,
].join(" ");

// 시트 — 최대 480 가운데, 위 모서리 r6, 내용만큼(최대 화면 높이의 90%), 바닥 아래 안전 영역. z-modal-content 101.
// 열림 300ms enter-expressive · 닫힘 200ms exit(vaul 의 slideFromBottom · slideToBottom 그대로, 시간 · 곡선만).
// vaul 이 넣는 0.5s 는 덮는다 — vaul 의 CSS 는 나중에 들어오고 끌다 놓을 때는 인라인으로 넣으므로 !important 로 이긴다
export const SHEET_CONTENT = [
  "fixed inset-x-0 bottom-0 z-(--z-modal-content) mx-auto flex max-h-[90dvh] w-full max-w-[480px] flex-col",
  "rounded-t-r6 bg-bg-layer-floating pb-[env(safe-area-inset-bottom)] font-sans text-fg-neutral outline-none",
  "[animation-duration:var(--sheet-anim-duration)]! [animation-timing-function:var(--sheet-anim-ease)]!",
  "data-[state=open]:[--sheet-anim-duration:var(--motion-duration-d6)] data-[state=open]:[--sheet-anim-ease:var(--motion-ease-enter-expressive)]",
  "data-[state=closed]:[--sheet-anim-duration:var(--motion-duration-d4)] data-[state=closed]:[--sheet-anim-ease:var(--motion-ease-exit)]",
  // 끌다 놓아 제자리로 200ms exit · 스냅 높이 사이 300ms enter-expressive. 끄는 동안은 손가락을 바로 따른다
  "[&:not(.vaul-dragging)]:[transition:transform_var(--sheet-move-duration)_var(--sheet-move-ease)]!",
  "[--sheet-move-duration:var(--motion-duration-d4)] [--sheet-move-ease:var(--motion-ease-exit)]",
  "data-[vaul-snap-points=true]:[--sheet-move-duration:var(--motion-duration-d6)] data-[vaul-snap-points=true]:[--sheet-move-ease:var(--motion-ease-enter-expressive)]",
  // 모션 줄이기 — 미끄러지지 않고 150ms 서서히 나타나고 사라진다. 제자리 · 스냅 이동은 바로
  "motion-reduce:data-[state=open]:[animation-name:fadeIn]! motion-reduce:data-[state=closed]:[animation-name:fadeOut]!",
  "motion-reduce:data-[state]:data-[vaul-drawer]:[--sheet-anim-duration:var(--motion-duration-d3)]",
  "motion-reduce:data-[vaul-drawer]:data-[vaul-snap-points]:[--sheet-move-duration:0s]",
  // 키보드 · 넘침으로 표면이 스크롤 상자가 되면(머리가 본문과 함께 스크롤 · 좁을 때 — overlay/use-keyboard-viewport.ts) vaul 이 시트
  // 아래에 까는 바탕 늘림(::after, top 100% · 높이 200%)이 스크롤 내용과 함께 올라와 본문을 덮는다 — 그동안 걷는다(시트 아래는 키보드
  // · 화면 아래 끝이다)
  "data-[keyboard=head-scroll]:after:hidden! data-[keyboard=cramped]:after:hidden!",
  "data-[overflow=head-scroll]:after:hidden! data-[overflow=cramped]:after:hidden!",
  CLOSING_INERT,
].join(" ");

// 높이 고정 — 화면 높이의 90%(위 max-h 와 같은 값). 스냅 높이가 있는 시트와 검색 시트(fixedHeight — Searchable List)에 건다.
// 키보드가 떠 있는 동안은 useKeyboardViewport 가 보이는 높이의 90% 로 max-height 를 박아 그 안에서 고정된다
export const SHEET_FIXED_HEIGHT = "h-[90dvh]";

// 높이 상한 비율 — 위 max-h-[90dvh] 와 같은 값. 키보드가 떠 있는 동안은 보이는 영역 높이에 이 비율을 건다(useKeyboardViewport)
export const SHEET_MAX_HEIGHT_RATIO = 0.9;

// 머리 — 위 24 · 아래 16 · 좌우 화면 여백 24 · 제목 ↔ 설명 8. 머리 바로 아래(닫기 버튼 건너)가 끝 흐림 없는 본문이면
// 아래 12 — 본문 위 안쪽 4 와 합쳐 16(bottom-sheet.yaml header.paddingBottom · body.paddingTop, groo-design#276)
export const SHEET_HEADER = [
  "flex shrink-0 flex-col gap-x2 px-global-gutter pb-x4 pt-x6",
  "[&:has(+[data-slot=bottom-sheet-body]:not([data-scroll-fog]))]:pb-x3",
  "[&:has(~[data-slot=bottom-sheet-close]+[data-slot=bottom-sheet-body]:not([data-scroll-fog]))]:pb-x3",
].join(" ");
// 제목 t8 22 / 30 · 700 — 닫기 버튼이 있으면 오른쪽 64(24 + 원 28 + 12)를 비운다(머리 동작이 있으면 제목 줄이 비운다)
export const SHEET_TITLE = "m-0 text-t8 font-bold text-fg-neutral";
export const SHEET_TITLE_WITH_CLOSE = "pr-x10";
// 머리 오른쪽 동작(headerAction — ⋮ 36 · 한 단계의 [완료] 글 버튼)이 있으면 제목과 동작을 한 줄(제목 줄)에 둔다(bottom-sheet.yaml 축
// headerAction · groo-design #311). 카드 머리와 같은 판정(#308 ~ #310) — 동작(보이는 폭 − 끝 블리드 + 사이 12)이 제목 줄 폭의 절반을 넘거나
// 제목의 가장 긴 낱말이 동작 옆 남는 칸에 들지 않으면 동작이 제목 아래 줄 오른쪽 끝으로 내려간다(제목 flex 바탕 50% · 최소 폭은 가장 긴
// 낱말(min-w-auto, 상한 max-w-full) · 줄바꿈). 내려가면 제목 끝 ↔ 보이는 단추 8. 줄은 첫 기준선으로 맞춘다(아래 SHEET_HEADER_ACTION 의 받침).
// ← 가 있으면 줄 왼쪽 36, 닫기 원이 있으면 줄 오른쪽 40(닫기 몫 — 내려간 동작도 닫기 아래를 비운다)
export const SHEET_TITLE_ROW =
  "flex flex-wrap items-baseline gap-x-x3 gap-y-x2 [&>:first-child:not(:last-child)]:min-w-auto [&>:first-child:not(:last-child)]:max-w-full [&>:first-child:not(:last-child)]:grow [&>:first-child:not(:last-child)]:basis-1/2 [&>:last-child:not(:first-child)]:ml-auto";
export const SHEET_TITLE_ROW_WITH_CLOSE = "pr-x10";
export const SHEET_TITLE_ROW_WITH_BACK = "pl-[36px]";
// 동작 자리 — 단추를 세로 가운데(items-center)에 두고, 맨 앞에 높이 0 받침(SHEET_HEADER_ACTION_ANCHOR)을 둔다. 받침의 기준선이 자리
// 가운데에서 제목 첫 줄의 기준선 ↔ 가운데 거리 + 1 아래에 오므로, 줄의 기준선 맞춤으로 단추 가운데가 닫기 원 가운데(제목 첫 줄 가운데 − 1)에
// 선다 — 단추 높이(⋮ 36 · [완료] 36 ~ 큰 글자 54)와 상관없고, 큰 글자에서는 제목 첫 줄을 따라 내려간다. 자리 높이는 제목 첫 줄 높이 − 2 를
// 넘지 않아(max-h) 한 줄일 때 머리 높이를 늘리지 않고, 그보다 큰 단추(글자 100% 의 36)는 위아래로 넘친다. 내려갔을 때는 자리가 단추 높이
// 그대로라 제목 끝 ↔ 보이는 단추 8 이다(groo-design #316)
export const SHEET_HEADER_ACTION =
  "flex shrink-0 items-center max-h-[calc(var(--text-t8--line-height)-2px)]";
// 받침 — 제목과 같은 글(t8) · 같은 줄 높이의 높이 0 상자를 위로 (줄 높이 − 2) 당겨, 글 줄이 자리 가운데 − 줄 높이 ÷ 2 + 1 에서 시작하게 한다
export const SHEET_HEADER_ACTION_ANCHOR =
  "h-0 w-0 text-t8 -mt-[calc(var(--text-t8--line-height)-2px)]";
// 닫기 버튼이 있으면 동작은 닫기 몫으로 8 내어 걸어 닫기 원(28) 왼쪽 사이 4 에 선다. 없으면 닫기 자리(오른쪽 화면 여백)에 그대로 선다 —
// 한 단계 시트의 [완료] 글 버튼은 부르는 쪽이 단추에 -mr-x3_5 를 준다(Card 머리 글 동작처럼 끝 블리드 14 — 글자 끝이 화면 여백 24)
export const SHEET_HEADER_ACTION_CLOSE_BLEED =
  "-mr-[calc(var(--spacing-x10)-28px-var(--spacing-x1))]";
// 머리 왼쪽 뒤로 가기(onBack) — 보이는 40 · 아이콘 24 · 누르는 44(::before). 아이콘이 화면 여백 24 에 오도록 상자를 8 당기고,
// 세로는 제목 첫 줄(30) 가운데에 맞춘다(위 24 + 15 — 15 는 0.9375rem 이라 큰 글자에서 제목 첫 줄을 따라 내려간다). 제목은 상자 오른쪽
// 사이 4 에서 시작한다(36 px)
export const SHEET_TITLE_WITH_BACK = "pl-[36px]";
export const SHEET_BACK = [
  "absolute left-[calc(var(--spacing-global-gutter)-8px)] top-[calc(var(--spacing-x6)+0.9375rem)] z-1 flex size-[40px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-fg-neutral [&>svg]:size-[24px]",
  "before:absolute before:left-1/2 before:top-1/2 before:size-[44px] before:-translate-x-1/2 before:-translate-y-1/2 before:content-['']",
  "[transition:background-color_var(--motion-duration-color-transition)_var(--motion-ease-easing)]",
  "hover:bg-bg-neutral-weak-pressed active:bg-bg-neutral-weak-pressed",
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stroke-focus-ring",
].join(" ");
// 설명 t5 16 / 22 · fg-neutral-muted
export const SHEET_DESCRIPTION =
  "m-0 text-t5 font-normal text-fg-neutral-muted";

// 닫기 — 28 원 · 아이콘 14(px), 누르는 영역 44(::before). 누르면 bg-neutral-weak-pressed + 2px 거리 축소(기준 28 → 0.929), 호버도 누름 색.
// 원 위 24(글자 100%) — 큰 글자에서는 크기를 그대로 두고 제목 첫 줄 가운데(줄 높이 30 = 1.875rem 의 절반)를 따라 내려간다
export const SHEET_CLOSE = [
  "absolute right-global-gutter top-[calc(var(--spacing-x6)+0.9375rem-15px)] flex size-[28px] cursor-pointer items-center justify-center rounded-full border-0 bg-bg-neutral-weak p-0 text-fg-neutral [&>svg]:size-[14px]",
  "before:absolute before:left-1/2 before:top-1/2 before:size-[44px] before:-translate-x-1/2 before:-translate-y-1/2 before:content-['']",
  "[transition:background-color_var(--motion-duration-color-transition)_var(--motion-ease-easing),scale_var(--motion-duration-pressed-scale)_var(--motion-ease-pressed-scale)]",
  "hover:bg-bg-neutral-weak-pressed active:bg-bg-neutral-weak-pressed [--press-basis:28] active:[scale:calc(1-2/var(--press-basis))] motion-reduce:active:[scale:1]",
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stroke-focus-ring",
].join(" ");

// 손잡이 — 36 × 4 · 위 6 가운데, 누르는 영역 44. 누름 색은 두지 않는다(bottom-sheet.yaml)
export const SHEET_HANDLE = [
  "absolute left-1/2 top-x1_5 h-[4px] w-[36px] -translate-x-1/2 cursor-pointer rounded-full bg-stroke-neutral-weak",
  "before:absolute before:left-1/2 before:top-1/2 before:size-[44px] before:-translate-x-1/2 before:-translate-y-1/2 before:content-['']",
].join(" ");

// 본문 — 좌우 화면 여백 24, 넘치면 이 안에서 스크롤. 바닥이 없어 맨 끝이면 아래 16(바닥의 아래 여백).
// 끝에 닿아도 뒤 화면이 따라 스크롤되지 않는다(overscroll-behavior: contain — Scroll Area, 2026-10-10)
export const SHEET_BODY =
  "min-h-0 flex-1 overflow-y-auto overscroll-contain px-global-gutter";
// 머리 바로 아래(닫기 버튼 건너)면 위 안쪽 4 — 머리 아래 12 와 합쳐 16. 첫 줄 컨트롤(36 이상)의 초점 고리가 스크롤 칸 안에 든다.
// 바닥 바로 위면 아래 안쪽 4 — 바닥 위 8 과 합쳐 12(bottom-sheet.yaml body.paddingBottomAboveFooter · footer.paddingTop, groo-design#279).
// 스크롤 여유 위 · 아래 4 는 머리 바로 아래이든 아니든(사이 칸이 끼어도) · 바닥이 있든 없든 — 키보드로 옮긴 칸이 칸 위 · 아래 끝에서
// 4 띄우고 멈춰 초점 고리가 잘리지 않는다(body.scrollPadding, groo-design#281). 본문 안 여백과는 따로다 — 겉모습은 그대로
export const SHEET_BODY_PLAIN = [
  "last:pb-x4 [&:has(+[data-slot=bottom-sheet-footer])]:pb-x1 scroll-pt-x1 scroll-pb-x1",
  "[[data-slot=bottom-sheet-header]+&]:pt-x1",
  "[[data-slot=bottom-sheet-close]+&]:pt-x1",
].join(" ");
// 끝 흐림(scrollFog) — 본문 안 여백 위 20 · 아래 80(바닥이 있어도), 스크롤 여유도 위 20 · 아래 80
export const SHEET_BODY_FOG =
  "pt-[20px] pb-[80px] scroll-pt-[20px] scroll-pb-[80px]";

// 바닥 — 위 12 · 아래 16(그 아래 안전 영역은 시트가 둔다), 버튼 하나면 폭 전체 · 둘이면 반씩(사이 8). Button large 48
// 짝 버튼은 ResponsivePair(03A-013 A): 한 라벨이 반 폭을 넘으면(min-content = 한 줄 라벨) 세로로 쌓고 뒤 버튼(주)이 위로 간다 — wrap-reverse
// 짝 버튼 판정은 ResponsivePair(button 폴더)가 맡는다 — 여기는 바닥 자리 여백만(I-01 결정 6A).
// 바로 위가 끝 흐림 없는 본문이면 위 8 — 본문 아래 안쪽 4 와 합쳐 12(bottom-sheet.yaml footer.paddingTop, groo-design#279).
// 끝 흐림 본문 위면 12 그대로(본문 아래 80 이 이미 초점 고리 자리)
export const SHEET_FOOTER =
  "shrink-0 px-global-gutter pb-x4 pt-x3 [[data-slot=bottom-sheet-body]:not([data-scroll-fog])+&]:pt-x2";

// 시트 위의 시트(폼 시트 위 고르기 시트 — bottom-sheet.md "폼 시트 위에는 고르기 시트와 확인창만") — 같은 층(100 · 101)이면 딤이 아래 시트 뒤에 가려
// 두 시트가 한 면처럼 붙어 보인다. 딤을 아래 시트(101) 바로 위로, 위 시트를 그 딤 위로 올린다(Popover 200 · Alert Dialog 300 보다 아래).
export const SHEET_NESTED_OVERLAY = "z-[calc(var(--z-modal-content)+1)]";
export const SHEET_NESTED_CONTENT = "z-[calc(var(--z-modal-content)+2)]";
