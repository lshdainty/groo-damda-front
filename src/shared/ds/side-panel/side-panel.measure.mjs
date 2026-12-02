// Side Panel 을 어디서 재나 — scripts/check-ds-spec.mjs(npm run ds:check)가 읽는다.
// [요소, 재는 법, CSS 속성, { skipIf }] — 형식은 검사기 머리 주석.
//
// 견본의 첫 요소(root)는 무대다(overlay-stage.tsx) — 패널은 무대 안에 열린 모달이라 모두 선택자로 잰다. 누름 견본은 첫 요소가
// 닫기 버튼 위의 작은 상자라 검사기가 닫기 버튼을 올리고 누른다. 이 레포는 오른쪽 패널만 옮겼다(왼쪽 서랍은 견본이 없다).
// 본문 여백은 "바닥이 없을 때만 아래 24 · 끝 흐림이면 20 · 80 · 머리 바로 아래일 때 위 4" 처럼 조건이 있다 — 선택자(:last-child · 흐림 속성)가 그 조건이라
// 맞지 않는 견본에서는 요소를 못 찾아 재지 않는다.
// 재지 않는 것 —
//   root.height · root.maxWidth · root.paddingBottom · root.position   "화면 높이 전체" · "80%" · "아래 안전 영역" · "오른쪽 끝" 은
//     문장이다(side-panel.test.tsx 가 클래스를 본다). 무대 안에서는 높이를 무대에 맞춰 연다
//   closeButton.top · closeButton.right   아이콘 기준 위 28 · 오른쪽 24 라 투명 상자(52)는 15 씩 당겨 놓는다 — 상자 자리와 값이 다르다(클래스를 테스트가 본다)
//   closeButton.touchTarget · closeButton.transition*   52 상자 자체가 누르는 영역이다 · 속성마다 시간이 달라 한 값으로 비교되지 않는다
//   closeButton.scale · fog.mask · fog.size · footer.buttonSize   문장 · 그라디언트라 재는 법으로 맞출 수 없다
//     (body.scrollPadding 은 아래쪽만 scroll-padding-bottom 으로 잰다 — 위쪽은 "머리 바로 아래일 때" 라 body.paddingTop 과 같은
//     값이고 거기서 scroll-padding-top 으로 잰다)
//   divider.height · divider.opacity · divider.transition*   머리 아래 선은 안쪽 그림자다 — 색만 --side-panel-divider 이름표로 잰다,
//     나타남은 테스트(data-scrolled)가 본다
//   motion   시간 · 곡선 · 미끄러짐은 CSS 값이 아니라 애니메이션이다
const PANEL = "[data-slot=side-panel-content]";
const HEADER = "[data-slot=side-panel-header]";
const CLOSE = "[data-slot=side-panel-close]";
const BODY = "[data-slot=side-panel-body]";
const FOOTER = "[data-slot=side-panel-footer]";
// 머리 바로 아래 본문 — 머리 다음 형제가 본문이거나, 그 사이에 머리 위에 떠 있는 닫기 버튼만 있다. 끝 흐림 본문은 자리와 상관없이 20
const BODY_UNDER_HEADER = `${BODY}:is([data-scroll-fog], ${HEADER} + *, ${CLOSE} + *)`;
const HEADER_OVER_BODY = `${HEADER}:has(+ ${BODY}, ~ ${CLOSE} + ${BODY})`;

// "위 4px · 아래 4px" → 4(아래). 아래가 없으면 문장으로 보고 재지 않는다
const scrollPaddingBottom = (value) => {
  const m = /아래\s*(\d+(?:\.\d+)?)px/.exec(String(value));
  return m ? Number(m[1]) : null;
};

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
  // 머리 아래 · 최소 높이는 바로 밑이 본문일 때만 스펙 규칙이 정한다(끝 흐림 없으면 12 · 66, 끝 흐림이면 16 · 70). 사이 칸이
  // 끼거나 본문이 없는 머리(16 · 70)는 스펙이 조합으로 나누지 않아 재지 않는다
  "header.paddingBottom": [HEADER_OVER_BODY, "px", "padding-bottom"],
  "header.minHeight": [HEADER_OVER_BODY, "px", "min-height"],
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
  // 본문 위 안쪽 — 머리 바로 아래 본문(끝 흐림 없으면 4) · 끝 흐림 본문(20). 스크롤 여유(scroll-padding-top)도 같은 값이다
  // (side-panel.yaml body.paddingTop "스크롤 여유도 위 4" · 끝 흐림 scrollPadding "위 20px")
  "body.paddingTop": [
    [BODY_UNDER_HEADER, "px", "padding-top"],
    [BODY_UNDER_HEADER, "px", "scroll-padding-top"],
  ],
  // 본문 아래 안쪽 — 끝 흐림 없는 본문 바로 아래가 바닥일 때 4(바닥 위 12 와 합쳐 16)
  "body.paddingBottomAboveFooter": [
    `${BODY}:not([data-scroll-fog]):has(+ ${FOOTER})`,
    "px",
    "padding-bottom",
  ],
  // 스크롤 여유 아래 — 끝 흐림 없으면 바닥이 있든 없든 4 · 끝 흐림이면 80. 값이 "위 4px · 아래 4px" 문장이라 아래 수만 푼다
  "body.scrollPadding": [
    BODY,
    "px",
    "scroll-padding-bottom",
    { lookup: scrollPaddingBottom },
  ],
  "body.paddingBottom": [
    `${BODY}:is(:last-child, [data-scroll-fog])`,
    "px",
    "padding-bottom",
  ],
  "body.overflowY": [BODY, "exact", "overflow-y"],
  "divider.background": [HEADER, "color", "--side-panel-divider"],
  // 바닥 위는 바로 위가 본문일 때만 스펙 규칙이 정한다(끝 흐림 없으면 12 · 끝 흐림이면 16 — groo-design#279). 사이 칸이 끼거나
  // 본문이 없는 바닥은 스펙이 조합으로 나누지 않아 재지 않는다
  "footer.paddingTop": [`${BODY} + ${FOOTER}`, "px", "padding-top"],
  "footer.paddingX": [FOOTER, "px", "padding-left"],
  "footer.paddingBottom": [FOOTER, "px", "padding-bottom"],
  "footer.gap": [FOOTER, "px", "column-gap"],
  "footer.justifyContent": [FOOTER, "exact", "justify-content"],
  "focusRing.width": [CLOSE, "px", "outline-width"],
  "focusRing.offset": [CLOSE, "px", "outline-offset"],
  "focusRing.color": [CLOSE, "color", "outline-color"],
};
