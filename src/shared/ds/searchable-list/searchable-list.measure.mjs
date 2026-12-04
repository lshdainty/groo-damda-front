// Searchable List 를 어디서 재나 — scripts/check-ds-spec.mjs(npm run ds:check)가 읽는다.
// [요소, 재는 법, CSS 속성, { skipIf }] — 형식은 검사기 머리 주석.
// 견본의 첫 요소는 묶음(div[data-slot=searchable-list])이다. 검색칸의 크기는 Input 밑줄형의 상자(text-input)가, 줄은 첫 결과 줄이 갖는다.
// 견본은 크기를 large · medium 으로 정해 둔다(카탈로그는 1440 폭 — responsive 는 medium 으로만 그려진다).
//
// 재지 않는 값
//   field.variant · results.role · groupHeader.variant · option.role · radio.display — 부품 이름 · 역할(문장)이다.
//     searchable-list.test.tsx 가 밑줄형 · listbox · option · 분류 머리(mediumWeak) · 라디오 켬을 본다.
//   results.debounce · results.maxHeight — 시간 · "놓인 자리"(문장). 300ms 는 searchable-list.test.tsx 가 가짜 시계로 본다.
//   option.touchTarget · option.press — 문장. 줄 전체가 눌리는 것 · 고르고 닫는 것(sheet) · 라디오만 바뀌는 것(inline)은 테스트가 본다.
//   highlight.background · insetX · radius — 줄의 ::before(바탕 층)라 요소 자신의 계산된 스타일로 읽을 수 없다.
//     클래스(before:inset-x-x1_5 · before:rounded-r2_5 · data-[highlighted]:before:bg-bg-layer-default-pressed)는 테스트가 본다.
//   option.scale — "2px 거리 축소"(문장). 기준 길이 · 모션 줄이기는 테스트가 본다.
//   prefix.size · prefix.width — 앞 붙이개는 쓰는 쪽이 넣는 Logo Tile · 카드 그림 · Avatar 이고 그 크기는 각자의 스펙이 잰다.
//     줄은 앞 붙이개와 글 사이 12 만 갖는다. 견본의 자리표시는 스펙 크기로 그려 눈으로 줄 높이(64 · 76 · 66)를 본다.
//   status.size · skeleton.size — Result Section · 스켈레톤 줄(문장 · 개수). 줄 높이 · 개수는 테스트가 본다.
//   status.align — "위 · 가로 가운데"(문장). grow-0 · items-center · py-x4 는 searchable-list.test.tsx 가 클래스로 본다.
//   root.height(placement sheet) — "표면의 가장 높은 높이"(문장). 표면(시트 · 팝오버)의 fixedHeight 를 bottom-sheet · popover 테스트와
//     쓰는 자리 테스트(AssetEditDialog.pickers · phone.interactions · AddTxSheet.flow)가 본다.
//   root.position 은 "sticky" 인 검색칸(field.position)에서 잰다.
// 바깥 칸(anchored) — 견본의 첫 요소는 칸과 표면을 담은 무대다(묶음은 display: contents). 표면은 무대 안에 띄운다(container).
//   root.gap 은 묶음이 자리를 차지하지 않아 재지 않는다(surface 가 있는 조합에서 건너뛴다).
//   field.variant · field.position · field.focus — 문장. 칸은 화면의 Input(상자형 medium)이고, 초점이 칸에 남는 것은 테스트가 본다.
//   field.marginX 는 묶음 안 검색칸(searchable-list-field)이 없어 재지 않는다 — 칸은 화면의 것 그대로다.
//   surface.open · placement · width · offset — 열림 · 자리 · 폭은 Radix 가 잰 자리(문장 · 위치)다. 칸 폭을 따르는 것(320 ~ 480 안)과
//     칸 아래 8 은 searchable-list.test.tsx(클래스 · sideOffset)와 브라우저 확인이 본다.
//   surface.shadow — 그림자 목록의 글 모양이 계산된 값과 달라 비교하지 않는다(Popover 와 같다).
//   results.pointerLeave · highlight.initial · option.press — 동작(문장)이다. 테스트가 본다.
const INPUT = "[data-slot=text-input]";
const FIELD = "[data-slot=searchable-list-field]";
const OPTION = "[data-slot=searchable-list-item]";
const CONTENT = "[data-slot=searchable-list-item-content]";
const TITLE = "[data-slot=searchable-list-item-title]";
const DETAIL = "[data-slot=searchable-list-item-detail]";
const SURFACE = "[data-slot=searchable-list-popover]";

export default {
  "root.gap": ["root", "px", "row-gap", { skipIf: "surface.offset" }],
  "field.height": [INPUT, "px", "height"],
  "field.marginX": [FIELD, "px", "padding-left"],
  "field.position": [FIELD, "exact", "position"],
  "option.paddingY": [CONTENT, "px", "padding-top"],
  "option.paddingX": [CONTENT, "px", "padding-left"],
  "option.cursor": [OPTION, "exact", "cursor"],
  "title.typography": [TITLE, "typography"],
  "title.fontWeight": [TITLE, "exact", "font-weight"],
  "title.foreground": [TITLE, "color", "color"],
  "detail.typography": [DETAIL, "typography"],
  "detail.foreground": [DETAIL, "color", "color"],
  "radio.size": ["[data-slot=searchable-list-item-radio]", "px", "width"],
  // 바깥 칸의 표면 · 앞 아이콘 — 그 표면이 있는 견본에서만 잡힌다
  "surface.radius": [SURFACE, "px", "border-top-left-radius"],
  "surface.background": [SURFACE, "color", "background-color"],
  "surface.paddingY": [
    "[data-slot=searchable-list-popover-body]",
    "px",
    "padding-top",
  ],
  "prefix.size": [
    `${SURFACE} [data-slot=searchable-list-item-prefix] > svg`,
    "px",
    "width",
  ],
};
