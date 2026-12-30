// 내보내기 · 가져오기 미리보기 표의 공통 꼴(table.md).

/** 칸이 글 폭만큼 서고 표 상자가 가로로 스크롤한다(0 ~ 767 도 표) — 줄을 바꿔 칸을 찌그러뜨리지 않는다 */
export const PREVIEW_TABLE =
  "[&_td]:whitespace-nowrap [&_th]:whitespace-nowrap";

/**
 * 표 상자를 카드 가장자리까지 — 카드 여백(p-x6)을 음수로 되돌려 표가 카드 안 끝에서 끝까지 선다. 표의 첫 칸 앞 ·
 * 끝 칸 뒤 24 가 카드 여백을 맡아 카드 제목과 첫 열 글자가 한 줄에 선다(table.md "머리 · 줄"). 768 이상만 —
 * 768 미만(폰)은 지금 그대로 둔다(폰의 표 꼴은 디자인시스템이 따로 정한다).
 */
export const previewTableBox = (mobile: boolean) =>
  mobile ? undefined : "-mx-x6 w-auto";
