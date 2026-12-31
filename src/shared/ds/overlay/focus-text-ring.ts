/**
 * 단추가 아닌 글(구역의 제목 · 이름)에 초점을 둘 때의 링 — 두께 2 · 띄움 2 · 모서리 4, 글을 감싼 만큼(디자인시스템 판정 2026-12-31,
 * footer.yaml 의 글 링과 같은 값). 제목 상자는 한 줄을 다 차지하거나 화면 여백까지 품고 있어 상자에 링을 그리면 화면 폭으로 퍼지고
 * 끝이 잘린다. 그래서 초점이 있는 동안만 글이 놓인 자리를 재어 index.css 의 `[data-focus-text]` 가 그 자리에 그린다 — 자리마다
 * 폭을 맞추지 않아도 되고, 초점이 없을 때의 화면은 그대로다. 링의 조건(키보드로 왔을 때만)과 색도 index.css 한 곳에 있다.
 *
 * 화면 제목(data-screen-title)은 상자가 이미 글 폭이라 재지 않는다 — 제 상자에 같은 모양을 그린다(top-navigation-variants FOCUS_TITLE).
 * 말줄임(넘침을 자름)이라 상자 안의 ::after 로 그리면 링이 잘린다.
 */
const TEXT =
  "h1,h2,h3,h4,h5,h6,[role=heading],p,span,[data-slot=list-header],[data-slot=card-hero-label]";
const SIDES = ["top", "right", "bottom", "left"] as const;

function measure(el: HTMLElement) {
  const box = el.getBoundingClientRect();
  if (!box.width || !el.offsetWidth) return;
  // 창이 커지며 나타나는 동안에도 맞게 — 화면에 보이는 크기를 제 크기로 되돌린다
  const scale = box.width / el.offsetWidth;
  const css = getComputedStyle(el);
  const range = el.ownerDocument.createRange();
  range.selectNodeContents(el);
  const text = range.getBoundingClientRect();
  const inset = {
    // 위아래는 줄 높이 그대로(글자 높이가 아니라) — 안쪽 여백만 걷는다
    top: parseFloat(css.paddingTop) || 0,
    bottom: parseFloat(css.paddingBottom) || 0,
    left: Math.max(0, (text.left - box.left) / scale),
    right: Math.max(0, (box.right - text.right) / scale),
  };
  for (const side of SIDES)
    el.style.setProperty(`--focus-text-${side}`, `${inset[side]}px`);
}

/** 막 초점을 둔 `el` 이 글이면 링 자리를 잰다 — 폭 · 글자 크기가 바뀌면 다시 재고, 초점이 떠나면 흔적을 걷는다 */
export function fitFocusText(el: HTMLElement) {
  if (!el.matches(TEXT) || el.matches("[data-screen-title]")) return;
  // 단추를 함께 품은 머리 줄은 글이 아니다
  if (el.querySelector("a[href],button,input,select,textarea")) return;
  if (el.hasAttribute("data-focus-text")) return;
  measure(el);
  el.setAttribute("data-focus-text", "");
  const observer =
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver(() => measure(el));
  observer?.observe(el);
  el.addEventListener(
    "blur",
    () => {
      observer?.disconnect();
      el.removeAttribute("data-focus-text");
      for (const side of SIDES) el.style.removeProperty(`--focus-text-${side}`);
    },
    { once: true },
  );
}
