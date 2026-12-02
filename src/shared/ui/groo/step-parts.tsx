import { useTranslation } from "react-i18next";

import { Button } from "@/shared/ds/button";

/**
 * 같은 시트 · 대화상자 안에서 한 단계 들어가는 폼(I-09 29 · I-17 7 · I-20 C 19)의 공용 조각.
 * 왼쪽 ← 와 제목은 ds `ResponsiveDialogContent` 의 `onBack` 이 맡고, 오른쪽은 "완료" 글 버튼이다.
 * 시트는 닫기 원 자리를 쓰고(그 단계가 열린 동안 닫기 원은 없다 — `showCloseButton={false}`), 1280 이상 입력 폼 대화상자는
 * 닫기 단추가 없어 머리 오른쪽 동작 자리(`headerAction`)를 쓴다.
 */
export function StepDoneButton({
  onClick,
  label,
}: {
  onClick: () => void;
  /** 기본 "완료" */
  label?: string;
}) {
  const { t: tc } = useTranslation("common");
  return (
    <Button
      variant="ghost"
      ghostColor="neutral"
      size="small"
      onClick={onClick}
      className="font-bold"
    >
      {label ?? tc("done")}
    </Button>
  );
}

/**
 * 스크롤 칸 가장자리(DESIGN.md Layout › 터치 영역) — 단계 완료 칸은 머리 오른쪽에 떠 있지만 DOM 으로는 머리와 본문 사이에 끼어,
 * ds Bottom Sheet 의 "머리 바로 아래 끝 흐림 없는 본문이면 머리 아래 16 = 머리 12 + 본문 위 안쪽 4" 나누기가 걸리지 않는다
 * (부품은 머리 동작 · 닫기 버튼만 건너 본다). 그러면 본문 첫 줄 컨트롤(36 · 40)의 초점 고리 · 누르는 영역이 스크롤 칸 위 끝에 잘린다.
 * 그래서 이 칸 바로 뒤가 끝 흐림 없는 본문이면 같은 나누기를 여기서 건다 — 본문(스크롤 칸) 위 안쪽 4 · 스크롤 여유 위 4,
 * 바깥 간격(머리 아래)에서 같은 4 를 뺀다. 보이는 거리는 그대로, 음수 여백 없음. 숨긴 닫기 버튼이 사이에 있어도 맞는다(~).
 * 끝 흐림 본문은 위 20 을 이미 가져 건드리지 않는다.
 */
const STEP_DONE_SCROLL_EDGE = [
  "[&+[data-slot=bottom-sheet-body]:not([data-scroll-fog])]:pt-x1",
  "[&+[data-slot=bottom-sheet-body]:not([data-scroll-fog])]:scroll-pt-x1",
  "[[data-slot=bottom-sheet-header]:has(~&+[data-slot=bottom-sheet-body]:not([data-scroll-fog]))]:pb-x3",
].join(" ");

/** 시트 머리 오른쪽(닫기 원 자리)에 "완료" 를 얹는다 — 시트 안에서만 */
export function SheetStepDone({
  onClick,
  label,
}: {
  onClick: () => void;
  label?: string;
}) {
  return (
    <div
      data-slot="sheet-step-done"
      className={`absolute right-[calc(var(--spacing-global-gutter)-8px)] top-[calc(var(--spacing-x6)+14px)] z-1 -translate-y-1/2 ${STEP_DONE_SCROLL_EDGE}`}
    >
      <StepDoneButton onClick={onClick} label={label} />
    </div>
  );
}
