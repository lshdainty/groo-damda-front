/**
 * 줄을 바꾼 라벨 옆 아이콘의 자리 재기 — CSS 로는 형제의 줄 수도, 줄을 바꾼 글의 가장 긴 줄 폭도 읽을 수 없어 재서 버튼에 넘긴다.
 *
 * --label-lines 줄 수 — 아이콘이 첫 줄 가운데에 선다.
 * --label-slack 남는 폭 — 줄을 바꾼 글 칸은 놓인 폭을 다 써서 앞 · 뒤 아이콘이 글에서 떨어진다. 칸에서 가장 긴 줄을 뺀 폭의 절반만큼
 * 아이콘을 글 쪽으로 옮긴다(button-variants.ts) — 글 칸을 가장 긴 줄의 폭으로 둔 것과 같은 자리다.
 *
 * 글 칸의 폭은 건드리지 않는다. 폭을 잰 값으로 묶으면 버튼도 함께 좁아져, 자리가 다시 넓어져도 한 줄로 돌아오지 못한다. 칸이 그대로라
 * 넓어지면 저절로 한 줄이 되고, 그때 값도 지운다.
 *
 * 아이콘이 있는 버튼의 라벨만 지켜본다(button.tsx). 지켜보기는 화면을 그리기 직전, 자리가 정해진 뒤에 불려 따로 레이아웃을 일으키지 않고,
 * 한 줄이면 높이만 보고 끝낸다 — 줄마다 재는 것은 줄을 바꾼 라벨뿐이다.
 */
const SLACK = "--label-slack";
const LINES = "--label-lines";

function clear(button: HTMLElement) {
  button.style.removeProperty(SLACK);
  button.style.removeProperty(LINES);
}

// 지켜보는 라벨 — 값은 글꼴을 기다린 적이 있는가(라벨마다 한 번)
const watched = new Map<HTMLElement, boolean>();
let observer: ResizeObserver | undefined;

// 글꼴이 늦게 오면 칸의 크기는 그대로인 채 줄의 폭만 달라져 ResizeObserver 가 부르지 않는다 — 이 글의 글꼴을 기다렸다가 한 번 더 잰다.
// loadingdone 은 WebKit 이 알리지 않아 쓰지 않는다
function awaitFont(label: HTMLElement, style: CSSStyleDeclaration) {
  if (watched.get(label) !== false || document.fonts?.status !== "loading")
    return;
  watched.set(label, true);
  const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  document.fonts.load(font, label.textContent ?? "").then(
    () => {
      if (watched.has(label)) place(label);
    },
    () => {},
  );
}

function place(label: HTMLElement) {
  const button = label.parentElement;
  if (!button) return;
  const style = getComputedStyle(label);
  const lines = Math.round(label.offsetHeight / parseFloat(style.lineHeight));
  if (!(lines > 1)) return clear(button);
  const range = document.createRange();
  range.selectNodeContents(label);
  const longest = Math.max(
    0,
    ...Array.from(range.getClientRects(), (r) => r.width),
  );
  // 확인창이 커지며 열리는 동안 · 누르는 동안은 화면 값이 줄어 있다 — 배율을 걷어 낸다
  const box = label.getBoundingClientRect().width;
  if (longest === 0 || box === 0) return;
  const slack = (box - longest) * (label.offsetWidth / box);
  button.style.setProperty(LINES, String(lines));
  button.style.setProperty(SLACK, `${Math.max(0, slack).toFixed(2)}px`);
  awaitFont(label, style);
}

/** 라벨을 지켜본다. 돌려준 함수로 그만둔다. */
export function watchLabelSlack(label: HTMLElement): () => void {
  if (typeof ResizeObserver === "undefined") return () => {};
  observer ??= new ResizeObserver((entries) => {
    for (const e of entries) place(e.target as HTMLElement);
  });
  const button = label.parentElement;
  watched.set(label, false);
  observer.observe(label);
  return () => {
    observer?.unobserve(label);
    watched.delete(label);
    if (button) clear(button);
  };
}
