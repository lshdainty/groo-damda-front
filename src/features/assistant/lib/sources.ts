/**
 * 근거 목록(약속 §3 `sources`) — 답 글의 `[n]` 이 가리키는 글. 글로만 그린다(누를 수 없다 · 링크 없음).
 * 받은 값을 화면이 다시 본다(앱 `parseAssistantSources` 와 같다): 배열이 아니면 빈 목록, 줄마다 `n` 이 1 ~ 99 정수 ·
 * `title` 이 비지 않은 글 · `from` 이 글(없으면 빈 글)일 때만 받고, 낯선 칸은 버린다. 10줄까지.
 */
export interface AssistantSource {
  n: number;
  title: string;
  from: string;
}

export const MAX_SOURCES = 10;

export function parseSources(raw: unknown): AssistantSource[] {
  if (!Array.isArray(raw)) return [];
  const out: AssistantSource[] = [];
  for (const e of raw) {
    if (out.length >= MAX_SOURCES) break;
    if (e == null || typeof e !== "object" || Array.isArray(e)) continue;
    const { n, title, from } = e as Record<string, unknown>;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 99)
      continue;
    if (typeof title !== "string" || title.trim() === "") continue;
    if (from != null && typeof from !== "string") continue;
    out.push({ n, title, from: from ?? "" });
  }
  return out;
}
