/*
 * 이 화면에서 한 묻기 · 전체 지우기의 차례 — 실패한 전체 지우기의 [다시 시도] 가 "띠가 뜬 뒤 무슨 일이 있었나" 를 본다.
 * 이어 묻고 답이 오기 전이면 서버의 마지막 시각 · 물음 수가 아직 그대로라 목록만으로는 이어 말한 줄을 모른다.
 */
let asks = 0;
let allDeletes = 0;
/** 대화 표시 → 마지막으로 물은 차례 */
const askedAt = new Map<string, number>();
/** 답을 기다리는 묻기 — 새 대화면 표시가 없다(null) */
const waiting = new Set<{ conversation: string | null }>();

/** 묻기 시작 — 돌려준 함수를 끝에 부른다 */
export function noteAsk(conversation: string | null): () => void {
  asks++;
  if (conversation) askedAt.set(conversation, asks);
  const one = { conversation };
  waiting.add(one);
  return () => void waiting.delete(one);
}

export const noteAllDeleted = () => void allDeletes++;

export interface ChatMark {
  asks: number;
  allDeletes: number;
}
export const chatMark = (): ChatMark => ({ asks, allDeletes });

/** `mark` 뒤에 전체 지우기가 성공했나 */
export const allDeletedSince = (mark: ChatMark) => allDeletes > mark.allDeletes;

/** 그 대화에 `mark` 뒤에 물었거나 답을 기다리는 중인가 */
export const askedSince = (id: string, mark: ChatMark) =>
  (askedAt.get(id) ?? 0) > mark.asks ||
  [...waiting].some((w) => w.conversation === id);

/** `mark` 뒤에 무엇이든 물었거나 답을 기다리는 중인가(아직 목록에 없는 새 대화까지) */
export const anyAskSince = (mark: ChatMark) =>
  asks > mark.asks || waiting.size > 0;
