// 내보내기 · 가져오기 미리보기 표의 공통 꼴(table.md). 표는 768 이상만 — 767 이하는 같은 데이터를 List 줄로 그린다(table.md "768 미만은 List 줄로").

/** 칸이 글 폭만큼 서고 표 상자가 가로로 스크롤한다 — 줄을 바꿔 칸을 찌그러뜨리지 않는다 */
export const PREVIEW_TABLE =
  "[&_td]:whitespace-nowrap [&_th]:whitespace-nowrap";

/**
 * 표 상자를 카드 가장자리까지 — 카드 여백(p-x6)을 음수로 되돌려 표가 카드 안 끝에서 끝까지 선다. 표의 첫 칸 앞 ·
 * 끝 칸 뒤 24 가 카드 여백을 맡아 카드 제목과 첫 열 글자가 한 줄에 선다(table.md "머리 · 줄").
 */
export const PREVIEW_TABLE_BOX = "-mx-x6 w-auto";

/** 미리보기 목록 줄(767 이하)의 설명 줄 — Tag Group t3(list.md Detail), 말줄임하지 않고 줄을 바꾼다: 파일에 들어갈 값을 확인하는 자리다(tag-group.md "말줄임하면 읽기 어려워지는 자리는 줄바꿈") */
export const PREVIEW_DETAIL_SIZE = "t3";
