import type { ReactNode } from "react";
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
import { cn } from "@/shared/lib/cn";
import { useDeviceSize } from "@/shared/lib/groo/responsive";
import { AssistantChatBody } from "./AssistantChatBody";

/**
 * 담다 챗봇 표면(시트형) — 1280 이상은 오른쪽 Side Panel small 480(딤 깔린 모달), 미만은 Bottom Sheet(넓으면 폭 480 · 높이 90% 까지).
 * 안의 조합은 같다. 폰 전용 대화 화면은 없다. 닫으면 본문째 버린다 — 다시 열면 새 대화다(앞 대화는 목록에).
 * 폭이 1280 을 넘나들면 표면이 바뀌며 대화도 새로 시작한다(보던 대화는 목록에 남는다).
 * 본문은 세로 flex(배치만 — 여백 · 색은 부품 그대로) — 대화 화면이 그 안을 스크롤 영역(flex-1 · min-h-0) + 입력 줄로 나눠
 * 입력 줄을 바닥에 고정한다(2026-12-01 사용자 결정). 바닥 안전 영역은 패널 · 시트가 둔다.
 * 시트는 높이를 내용에 맞추므로(최대 90%) 대화가 짧으면 시트도 낮고, 입력 줄은 늘 시트 바닥이다.
 *
 * 대화 화면(edged)일 때만 본문 좌우 여백을 4(spacing-x1) 줄인다 — DESIGN.md › 터치 영역 › "스크롤 칸 가장자리"의
 * "칸 안쪽에 여백을 두고, 칸 바깥 간격에서 같은 만큼 뺀다"(groo-design#275). 대화의 스크롤 칸은 본문 여백 안쪽에 있어 맨 왼쪽
 * 버튼 · 칩의 초점 고리(바깥 4)가 잘린다 — 그 칸이 안쪽에 px-x1 을 두고(ChatView), 칸 바깥 간격인 본문 좌우 여백에서 4 를 뺀다.
 * 입력 줄도 px-x1 을 두어 글 · 칸의 왼쪽 선은 스크롤 칸 안의 글과 같은 선(여백 24)에 선다. 목록 · 문(켜기 · 키) 화면은 그대로다.
 */
// 본문 좌우 여백(패널 x6 · 시트 global-gutter) − x1 — "스크롤 칸 가장자리"의 바깥 간격 빼기
const PANEL_EDGE = "px-[calc(var(--spacing-x6)-var(--spacing-x1))]";
const SHEET_EDGE = "px-[calc(var(--spacing-global-gutter)-var(--spacing-x1))]";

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
  const body = (frame: (content: ReactNode, edged: boolean) => ReactNode) => (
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
          {body((content, edged) => (
            <SidePanelBody className={cn("flex flex-col", edged && PANEL_EDGE)}>
              {content}
            </SidePanelBody>
          ))}
        </SidePanelContent>
      </SidePanel>
    );
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <BottomSheetContent title={t("name")}>
        {body((content, edged) => (
          <BottomSheetBody className={cn("flex flex-col", edged && SHEET_EDGE)}>
            {content}
          </BottomSheetBody>
        ))}
      </BottomSheetContent>
    </BottomSheet>
  );
}
