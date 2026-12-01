import { useTranslation } from "react-i18next";
import { BottomSheet, BottomSheetContent } from "@/shared/ds/bottom-sheet";
import { useWideSurface } from "@/shared/ds/overlay";
import { SidePanel, SidePanelContent } from "@/shared/ds/side-panel";
import { useDeviceSize } from "@/shared/lib/groo/responsive";
import { AssistantChatBody } from "./AssistantChatBody";
import type { ChatFrame } from "./ChatView";
import { panelFrame, sheetFrame } from "./chat-frame";

/**
 * 담다 챗봇 표면(시트형) — 1280 이상은 오른쪽 Side Panel small 480(딤 깔린 모달), 미만은 Bottom Sheet(넓으면 폭 480 · 높이 90% 까지).
 * 안의 조합은 같다. 폰 전용 대화 화면은 없다. 닫으면 본문째 버린다 — 다시 열면 새 대화다(앞 대화는 목록에).
 * 폭이 1280 을 넘나들면 표면이 바뀌며 대화도 새로 시작한다(보던 대화는 목록에 남는다).
 * 대화 화면은 부품 본문(Body)이 곧 스크롤 칸이고 입력 줄은 부품 바닥 칸(Footer)에 둔다 — 틀은 chat-frame.tsx.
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
  const body = (frame: ChatFrame) => (
    <AssistantChatBody
      prefill={prefill}
      mobile={mobile}
      onClose={() => onOpenChange(false)}
      frame={frame}
    />
  );
  if (wide)
    return (
      <SidePanel open={open} onOpenChange={onOpenChange}>
        <SidePanelContent title={t("name")} size="small">
          {body(panelFrame)}
        </SidePanelContent>
      </SidePanel>
    );
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <BottomSheetContent title={t("name")}>
        {body(sheetFrame)}
      </BottomSheetContent>
    </BottomSheet>
  );
}
