// Side Panel 을 어디서 재나 — scripts/check-ds-spec.mjs(npm run ds:check)가 읽는다.
// [요소, 재는 법, CSS 속성, { skipIf }] — 형식은 검사기 머리 주석.
//
// 견본의 첫 요소(root)는 무대다(overlay-stage.tsx) — 패널은 무대 안에 열린 모달이라 모두 선택자로 잰다. 누름 견본은 첫 요소가
// 닫기 버튼 위의 작은 상자라 검사기가 닫기 버튼을 올리고 누른다. 이 레포는 오른쪽 패널만 옮겼다(왼쪽 서랍은 견본이 없다).
// 본문 여백은 "바닥이 없을 때만 아래 24 · 끝 흐림이면 20 · 80" 처럼 조건이 있다 — 선택자(:last-child · 흐림 속성)가 그 조건이라
// 맞지 않는 견본에서는 요소를 못 찾아 재지 않는다.
// 재지 않는 것 —
//   root.height · root.maxWidth · root.paddingBottom · root.position   "화면 높이 전체" · "80%" · "아래 안전 영역" · "오른쪽 끝" 은
//     문장이다(side-panel.test.tsx 가 클래스를 본다). 무대 안에서는 높이를 무대에 맞춰 연다
//   closeButton.top · closeButton.right   아이콘 기준 위 28 · 오른쪽 24 라 투명 상자(52)는 15 씩 당겨 놓는다 — 상자 자리와 값이 다르다(클래스를 테스트가 본다)
//   closeButton.touchTarget · closeButton.transition*   52 상자 자체가 누르는 영역이다 · 속성마다 시간이 달라 한 값으로 비교되지 않는다
//   closeButton.scale · fog.mask · fog.size · body.scrollPadding · footer.buttonSize   문장 · 그라디언트라 재는 법으로 맞출 수 없다
//   divider.height · divider.opacity · divider.transition*   머리 아래 선은 안쪽 그림자다 — 색만 --side-panel-divider 이름표로 잰다,
//     나타남은 테스트(data-scrolled)가 본다
//   motion   시간 · 곡선 · 미끄러짐은 CSS 값이 아니라 애니메이션이다
const PANEL = "[data-slot=side-panel-content]";
const HEADER = "[data-slot=side-panel-header]";
const CLOSE = "[data-slot=side-panel-close]";
const BODY = "[data-slot=side-panel-body]";
const FOOTER = "[data-slot=side-panel-footer]";

export default {
  "overlay.background": [
    "[data-slot=side-panel-overlay]",
    "color",
    "background-color",
  ],
  "overlay.zIndex": ["[data-slot=side-panel-overlay]", "exact", "z-index"],
  "root.radius": [PANEL, "px", "border-top-left-radius"],
  "root.background": [PANEL, "color", "background-color"],
  "root.shadow": [PANEL, "exact", "box-shadow"],
  "root.zIndex": [PANEL, "exact", "z-index"],
  "root.width": [PANEL, "px", "width"],
  "header.paddingTop": [HEADER, "px", "padding-top"],
  "header.paddingX": [HEADER, "px", "padding-left"],
  "header.paddingBottom": [HEADER, "px", "padding-bottom"],
  "header.minHeight": [HEADER, "px", "min-height"],
  "header.gap": [HEADER, "px", "row-gap"],
  "title.typography": ["[data-slot=side-panel-title]", "typography"],
  "title.fontWeight": ["[data-slot=side-panel-title]", "exact", "font-weight"],
  "title.foreground": ["[data-slot=side-panel-title]", "color", "color"],
  "description.typography": [
    "[data-slot=side-panel-description]",
    "typography",
  ],
  "description.fontWeight": [
    "[data-slot=side-panel-description]",
    "exact",
    "font-weight",
  ],
  "description.foreground": [
    "[data-slot=side-panel-description]",
    "color",
    "color",
  ],
  "closeButton.size": [CLOSE, "px", "width"],
  "closeButton.radius": [CLOSE, "px", "border-top-left-radius"],
  "closeButton.iconSize": [`${CLOSE} > svg`, "px", "width"],
  "closeButton.color": [CLOSE, "color", "color"],
  "closeButton.background": [CLOSE, "color", "background-color"],
  "body.paddingX": [BODY, "px", "padding-left"],
  "body.paddingTop": [`${BODY}[data-scroll-fog]`, "px", "padding-top"],
  "body.paddingBottom": [
    `${BODY}:is(:last-child, [data-scroll-fog])`,
    "px",
    "padding-bottom",
  ],
  "body.overflowY": [BODY, "exact", "overflow-y"],
  "divider.background": [HEADER, "color", "--side-panel-divider"],
  "footer.paddingTop": [FOOTER, "px", "padding-top"],
  "footer.paddingX": [FOOTER, "px", "padding-left"],
  "footer.paddingBottom": [FOOTER, "px", "padding-bottom"],
  "footer.gap": [FOOTER, "px", "column-gap"],
  "footer.justifyContent": [FOOTER, "exact", "justify-content"],
  "focusRing.width": [CLOSE, "px", "outline-width"],
  "focusRing.offset": [CLOSE, "px", "outline-offset"],
  "focusRing.color": [CLOSE, "color", "outline-color"],
};
