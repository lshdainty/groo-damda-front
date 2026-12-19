import { useTranslation } from "react-i18next";

import { Button } from "@/shared/ds/button";
import { cn } from "@/shared/lib/utils";

/**
 * 같은 시트 · 대화상자 안에서 한 단계 들어가는 폼(I-09 29 · I-17 7 · I-20 C 19)의 공용 조각.
 * 왼쪽 ← 와 제목은 ds `ResponsiveDialogContent` 의 `onBack` 이 맡고, 오른쪽 "완료" 글 버튼은 머리 동작(`headerAction`)으로 준다.
 * 시트는 그 단계가 열린 동안 닫기 원을 끄고(`showCloseButton={false}`) 그 자리를 쓴다. 1280 이상 입력 폼 대화상자는 원래 닫기 단추가 없다.
 * 큰 글자에서 "완료" 가 제목 줄의 절반을 넘거나 제목의 가장 긴 낱말이 옆에 들지 않으면 ds 머리가 제목 아래 줄 오른쪽 끝으로 내린다.
 */
export function StepDoneButton({
  onClick,
  label,
  className,
}: {
  onClick: () => void;
  /** 기본 "완료" */
  label?: string;
  /**
   * 시트 머리에 둘 때 `-mr-x3_5` — Card 머리 글 동작처럼 끝 블리드 14 로 글자 끝이 화면 여백 24 에 선다(bottom-sheet.yaml headerAction.gap,
   * groo-design #311). 대화상자 머리는 주지 않는다(단추 상자가 오른쪽 16 — dialog.yaml headerAction.gap)
   */
  className?: string;
}) {
  const { t: tc } = useTranslation("common");
  return (
    <Button
      variant="ghost"
      ghostColor="neutral"
      size="small"
      onClick={onClick}
      // max-w-none — 머리 동작 자리(내용 폭으로 줄어드는 상자) 안에서 Button 의 max-w-full(100%)이 끝 블리드(-mr) 를 뺀 폭으로 풀려 단추 상자가
      // 14 줄어드는 것을 막는다(글자는 그대로라 오른쪽 안쪽 여백만 사라진다). "완료" 는 짧은 한 낱말이라 상한이 필요 없다
      className={cn("max-w-none font-bold", className)}
    >
      {label ?? tc("done")}
    </Button>
  );
}
