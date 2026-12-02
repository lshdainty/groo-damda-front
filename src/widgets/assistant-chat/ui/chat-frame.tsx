import { BottomSheetBody, BottomSheetFooter } from "@/shared/ds/bottom-sheet";
import { SidePanelBody, SidePanelFooter } from "@/shared/ds/side-panel";
import type { ChatFrame } from "./ChatView";

/**
 * 담다 챗봇 패널 · 시트의 틀 — 대화 화면은 부품 본문(Body)이 곧 스크롤 칸이고 입력 줄은 부품 바닥 칸(Footer)에 둔다 — 입력 줄이 바닥에 고정된다
 * (2026-12-01 사용자 결정, 앱 `footerRow` 와 같은 길). 바닥 안전 영역은 패널 · 시트가 둔다. 시트는 높이를 내용에 맞추므로
 * (최대 90%) 대화가 짧으면 시트도 낮고, 입력 줄은 늘 시트 바닥이다.
 * DESIGN.md › 터치 영역 › "스크롤 칸 가장자리" — 본문이 스크롤 칸이라 좌우는 본문 여백 24 안에서 초점 고리(바깥 4)가 잘리지 않고,
 * 위 4 는 부품 본문이 머리 바로 아래에서 갖는다(groo-design#276). 화면이 더하는 것은 아래뿐이다 —
 *   - 아래 4 이상: 맨 아래 칩 · 버튼(보이는 36)의 누르는 영역 ::before(44)가 아래로 4 삐져나와 넘침이 되지 않게(#678).
 *   - 본문 ↔ 입력 줄 20 = 본문 아래 안쪽 + 바닥 칸 위 여백 — 시트 12 + 8, 패널 8 + 12. 부품이 "바닥 바로 위 끝 흐림 없는 본문" 에서
 *     바닥 위를 본문 아래 안쪽 4 + 바닥(시트 8 · 패널 12)으로 나누므로(groo-design#279) 그 나누기 자리(같은 선택자 변형)의 본문 아래 안쪽만
 *     키워 20 을 그대로 둔다 — 가만히 있을 때 겉모습은 바뀌지 않는다.
 *   - 입력 줄 아래는 바닥 칸 아래 여백 그대로 — 시트 16 · 패널 24.
 * 바닥 칸이 없는 화면(문 · 목록 · 불러오는 중)은 본문이 맨 끝이라 부품의 "맨 끝이면 아래 여백"(시트 16 · 패널 24)을 그대로 쓴다.
 */
// 바닥 칸(입력 줄)이 바로 아래일 때만 걸린다 — 부품 BODY_PLAIN 의 pb-x1 과 같은 변형이라 cn 이 이것으로 바꾼다
const SHEET_BODY_ABOVE_COMPOSER =
  "[&:has(+[data-slot=bottom-sheet-footer])]:pb-x3";
const PANEL_BODY_ABOVE_COMPOSER =
  "[&:has(+[data-slot=side-panel-footer])]:pb-x2";

export const sheetFrame: ChatFrame = (content, footer, bodyRef) => (
  <>
    <BottomSheetBody ref={bodyRef} className={SHEET_BODY_ABOVE_COMPOSER}>
      {content}
    </BottomSheetBody>
    {footer && <BottomSheetFooter>{footer}</BottomSheetFooter>}
  </>
);
export const panelFrame: ChatFrame = (content, footer, bodyRef) => (
  <>
    <SidePanelBody ref={bodyRef} className={PANEL_BODY_ABOVE_COMPOSER}>
      {content}
    </SidePanelBody>
    {footer && <SidePanelFooter>{footer}</SidePanelFooter>}
  </>
);
