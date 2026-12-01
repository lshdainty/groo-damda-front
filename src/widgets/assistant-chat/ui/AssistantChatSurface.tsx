import { useTranslation } from "react-i18next";
import {
  BottomSheet,
  BottomSheetBody,
  BottomSheetContent,
} from "@/shared/ds/bottom-sheet";
import { useWideSurface } from "@/shared/ds/overlay";
import {
  SidePanel,
  SidePanelBody,
  SidePanelContent,
} from "@/shared/ds/side-panel";
import { useDeviceSize } from "@/shared/lib/groo/responsive";
import { AssistantChatBody } from "./AssistantChatBody";

/**
 * 담다 챗봇 표면(시트형) — 1280 이상은 오른쪽 Side Panel small 480(딤 깔린 모달), 미만은 Bottom Sheet(넓으면 폭 480 · 높이 90% 까지).
 * 안의 조합은 같다. 폰 전용 대화 화면은 없다. 닫으면 본문째 버린다 — 다시 열면 새 대화다(앞 대화는 목록에).
 * 폭이 1280 을 넘나들면 표면이 바뀌며 대화도 새로 시작한다(보던 대화는 목록에 남는다).
 * 본문은 세로 flex(배치만 — 여백 · 색은 부품 그대로) — 대화 화면이 그 안을 스크롤 영역(flex-1 · min-h-0) + 입력 줄로 나눠
 * 입력 줄을 바닥에 고정한다(2026-12-01 사용자 결정). 바닥 안전 영역은 패널 · 시트가 둔다.
 * 시트는 높이를 내용에 맞추므로(최대 90%) 대화가 짧으면 시트도 낮고, 입력 줄은 늘 시트 바닥이다.
 */
export function AssistantChatSurface({
  open,
  prefill,
  onOpenChange,
}: {
  open: boolean;
  prefill: string;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation("assistant");
  const wide = useWideSurface();
  const mobile = useDeviceSize() === "mobile";
  const body = (
    <AssistantChatBody
      prefill={prefill}
      mobile={mobile}
      onClose={() => onOpenChange(false)}
    />
  );
  if (wide)
    return (
      <SidePanel open={open} onOpenChange={onOpenChange}>
        <SidePanelContent title={t("name")} size="small">
          <SidePanelBody className="flex flex-col">{body}</SidePanelBody>
        </SidePanelContent>
      </SidePanel>
    );
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <BottomSheetContent title={t("name")}>
        <BottomSheetBody className="flex flex-col">{body}</BottomSheetBody>
      </BottomSheetContent>
    </BottomSheet>
  );
}
