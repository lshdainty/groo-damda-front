/**
 * 복사한 글에서 보이지 않는 줄바꿈 글자를 뺀다.
 *
 * 화면 줄바꿈을 맞추려고 글 속에 보이지 않는 글자를 넣는 자리가 있다 — 잇는 자리(부호 금액 "−₩13,900" 의 부호 뒤 · 숫자 앞 붙임표
 * "10-20")의 aria-hidden 상자 안 U+2060 WORD JOINER(shared/ds/i18n.ts `withJoiners`)와 끊을 자리를 여는 U+200B ZERO WIDTH SPACE(날짜 범위 등). 화면에서는
 * 맞는 글자지만 복사하면 그대로 따라가 붙여 넣은 곳(계산기 · 표 · 메모)에서 숫자로 읽히지 않는다(QA 실측).
 *
 * 그래서 문서의 `copy` 이벤트 하나에서 고른 글에 이 글자가 있을 때만 빼고 클립보드에 넣는다 — 글(text/plain)과 서식(text/html,
 * 고른 범위의 cloneContents 를 직렬화) 둘 다. 이 글자가 없으면 브라우저 기본 복사를 그대로 둔다(막지 않는다). 글을 넣는
 * 칸(input · textarea · contenteditable) 안의 복사는 사용자가 친 글이라 건드리지 않는다. 화면 글은 바꾸지 않으므로 줄바꿈은 그대로다.
 */

/** 복사에서 빼는 글자 — U+2060 WORD JOINER · U+200B ZERO WIDTH SPACE */
const INVISIBLE_BREAK_CHARS = /[\u2060\u200b]/g;

/** 글에서 {@link INVISIBLE_BREAK_CHARS} 를 뺀다 — 복사 글 · 서식 둘 다 이 함수 하나로 */
export const stripInvisibleBreaks = (text: string): string =>
  text.replace(INVISIBLE_BREAK_CHARS, "");

const hasInvisibleBreaks = (text: string): boolean =>
  /[\u2060\u200b]/.test(text);

const EDITABLE =
  'input, textarea, [contenteditable]:not([contenteditable="false"])';

/** 글을 넣는 칸 안인가 — 이벤트 대상 · 고른 범위의 양 끝 가운데 하나라도 칸 안이면 */
const inEditable = (nodes: (EventTarget | Node | null | undefined)[]) =>
  nodes.some((n) => {
    if (!n || !(n instanceof Node)) return false;
    const el = n instanceof Element ? n : n.parentElement;
    if (!el) return false;
    return (
      (el as HTMLElement).isContentEditable === true ||
      el.closest(EDITABLE) != null
    );
  });

/**
 * 읽는 원문 한 벌(ds `withReadableText` — `[data-readable-text]`, sr-only · select-none). 보이는 상자(aria-hidden)와 같은 글이라 복사에
 * 함께 들어가면 두 벌이 된다. user-select: none 은 고른 범위의 끝에 걸린 것만 빼고, 범위 가운데 든 것은 크로미움이 글에 넣는다(실측) —
 * 그래서 복사 처리가 뺀다.
 */
const READABLE_TEXT = "[data-readable-text]";

/** 고른 범위들을 서식(html)으로 — 범위마다 cloneContents 해서 이어 붙인다. 읽는 원문 한 벌은 뺀다 */
const selectionHtml = (doc: Document, sel: Selection): string => {
  const box = doc.createElement("div");
  for (let i = 0; i < sel.rangeCount; i++)
    box.appendChild(sel.getRangeAt(i).cloneContents());
  box.querySelectorAll(READABLE_TEXT).forEach((n) => n.remove());
  return box.innerHTML;
};

/** 고른 범위에 걸린 읽는 원문 한 벌 */
const selectedReadableText = (doc: Document, sel: Selection): HTMLElement[] =>
  [...doc.querySelectorAll<HTMLElement>(READABLE_TEXT)].filter((n) =>
    sel.containsNode(n, true),
  );

/** 고른 글 — 읽는 원문 한 벌은 잠깐 display: none 으로 두고 읽어 뺀다(글 모양 · 줄바꿈은 브라우저 직렬화 그대로) */
const selectionText = (sel: Selection, readable: HTMLElement[]): string => {
  if (readable.length === 0) return sel.toString();
  const saved = readable.map((n) => n.style.display);
  readable.forEach((n) => (n.style.display = "none"));
  try {
    return sel.toString();
  } finally {
    readable.forEach((n, i) => (n.style.display = saved[i]!));
  }
};

/** `copy` 이벤트 처리 — 바꿀 것이 있을 때만 클립보드에 넣고 기본 복사를 막는다 */
export function cleanCopy(event: ClipboardEvent, doc: Document = document) {
  const data = event.clipboardData;
  const sel = doc.getSelection();
  if (!data || !sel || sel.rangeCount === 0 || sel.isCollapsed) return;
  if (inEditable([event.target, sel.anchorNode, sel.focusNode])) return;
  const readable = selectedReadableText(doc, sel);
  const text = selectionText(sel, readable);
  if (!hasInvisibleBreaks(text) && readable.length === 0) return;
  data.setData("text/plain", stripInvisibleBreaks(text));
  data.setData("text/html", stripInvisibleBreaks(selectionHtml(doc, sel)));
  event.preventDefault();
}

const installed = new WeakSet<Document>();

/** 문서에 복사 처리를 한 번만 건다(앱 시작 — main.tsx). 떼는 함수를 돌려준다(시험용) */
export function installCopyClean(doc: Document = document): () => void {
  if (installed.has(doc)) return () => {};
  installed.add(doc);
  const onCopy = (e: Event) => cleanCopy(e as ClipboardEvent, doc);
  doc.addEventListener("copy", onCopy);
  return () => {
    doc.removeEventListener("copy", onCopy);
    installed.delete(doc);
  };
}
