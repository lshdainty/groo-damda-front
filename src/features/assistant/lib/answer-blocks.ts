/**
 * 답 글을 그릴 조각으로 나눈다 — 문단 · 글머리 · 굵게뿐이다(디자인 "답 — 문단 · 글머리 · 굵게 · [1] 뿐"). 앱
 * `assistant_answer_blocks.dart` 와 같은 규칙이다.
 *
 * 글은 판정 뒤의 글 그대로다 — 낱말을 바꾸거나 빼지 않는다. HTML 로 해석하지 않고(글자로만 그린다), **주소를 링크로 만들지 않는다**.
 * `[1]` 같은 근거 번호도 글 그대로 둔다. 이력의 옛 답도 같은 해석기로 그린다(약속 §5).
 */
export interface AnswerSpan {
  text: string;
  bold: boolean;
}

export type AnswerBlock =
  | { kind: "paragraph"; spans: AnswerSpan[] }
  | { kind: "bullets"; items: AnswerSpan[][] };

const BULLET = /^\s*(?:[-*•])\s+/;

/** `**굵게**` 만 읽는다. 짝이 없는 `**` 는 글 그대로 둔다 */
export function parseAnswerSpans(text: string): AnswerSpan[] {
  const out: AnswerSpan[] = [];
  let rest = text;
  while (rest.length > 0) {
    const open = rest.indexOf("**");
    if (open < 0) break;
    const close = rest.indexOf("**", open + 2);
    if (close < 0 || close === open + 2) break;
    if (open > 0) out.push({ text: rest.slice(0, open), bold: false });
    out.push({ text: rest.slice(open + 2, close), bold: true });
    rest = rest.slice(close + 2);
  }
  if (rest.length > 0) out.push({ text: rest, bold: false });
  return out;
}

export function parseAnswerBlocks(raw: string): AnswerBlock[] {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const blocks: AnswerBlock[] = [];
  let para: string[] = [];
  let items: string[] = [];
  const flushPara = () => {
    if (para.length === 0) return;
    blocks.push({
      kind: "paragraph",
      spans: parseAnswerSpans(para.join("\n")),
    });
    para = [];
  };
  const flushItems = () => {
    if (items.length === 0) return;
    blocks.push({ kind: "bullets", items: items.map(parseAnswerSpans) });
    items = [];
  };
  for (const line of lines) {
    if (line.trim() === "") {
      flushPara();
      flushItems();
      continue;
    }
    const m = BULLET.exec(line);
    if (m) {
      flushPara();
      items.push(line.slice(m[0].length).trimEnd());
    } else {
      flushItems();
      para.push(line.trimEnd());
    }
  }
  flushPara();
  flushItems();
  return blocks;
}
