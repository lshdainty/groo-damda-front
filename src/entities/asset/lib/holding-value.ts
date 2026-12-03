import type { AssetHolding } from "../model/types";

/**
 * 수동 보유 줄(연동 아님 · 외화 예수금 줄 아님)의 평가액 — 서버 규칙 `holdingValue ?? totalCost` 와 같은 식.
 *
 * 전량 매도를 취소해 되살린 줄 · 매매로 처음 생긴 수동 줄은 `holdingValue` 가 null 이다. 서버는 그 줄을 원가로
 * 평가하는데 화면이 0 으로 세면 줄 · 줄 합계와 머리 평가액이 갈라진다(QA). 줄 표시 · 투자 평가 합계 · 편집 폼의
 * 처음 값 · 저장이 모두 이 함수 하나를 거친다 — 따로 `?? 0` 을 쓰면 다시 갈라진다.
 */
export function manualHoldingValue(
  h: Pick<AssetHolding, "holdingValue" | "totalCost">,
): number {
  return h.holdingValue ?? h.totalCost ?? 0;
}
