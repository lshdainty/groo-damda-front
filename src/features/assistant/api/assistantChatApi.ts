/**
 * 담다 챗봇 대화 · 이력 API — 백엔드 약속 `groo-damda-back/docs/assistant-api.md` §3 ~ §5.
 *
 * 묻기는 흘려보내기(`lib/chat-stream.ts` — fetch)로 한다. 여기는 이력(목록 · 하나 · 지우기)과 흐름 주소다.
 * 실패는 화면이 `code` 로 고른 고정 글로 알린다 — 서버 원문 알림은 끈다(silent).
 * 질문 · 답 · 대화 표시를 주소의 쿼리에 싣지 않는다 — 대화 표시는 경로 한 칸으로만 간다(약속의 문 그대로).
 */
import {
  apiClient,
  isHttpStatus,
  SAFE_TO_RETRY,
  type QuietRequestConfig,
} from "@/shared/api";
import type { ApiResponse } from "@/shared/types";
import {
  allDeletedSince,
  anyAskSince,
  askedSince,
  noteAllDeleted,
  type ChatMark,
} from "../lib/chat-marks";
import { parseSources, type AssistantSource } from "../lib/sources";

const QUIET: QuietRequestConfig = { silent: true };

/** 목록 한 줄 — 시각은 오프셋 없는 `[UTC]` */
export interface AssistantConversationSummary {
  id: string;
  title: string;
  turnCount: number;
  lastTurnAt: string;
  closed: boolean;
}

export interface AssistantConversationPage {
  items: AssistantConversationSummary[];
  page: number;
  hasNext: boolean;
}

/** 답이 온 턴 하나(이력 · 지금 대화가 같은 모양) */
export interface AssistantTurn {
  question: string;
  answer: string;
  outcome: string;
  sources: AssistantSource[];
}

export interface AssistantConversation {
  id: string;
  title: string;
  closed: boolean;
  canContinue: boolean;
  turns: AssistantTurn[];
}

const str = (v: unknown) => (typeof v === "string" ? v : "");

export function turnOf(raw: unknown): AssistantTurn {
  const j = (raw ?? {}) as Record<string, unknown>;
  return {
    question: str(j.question),
    answer: str(j.answer),
    outcome: typeof j.outcome === "string" ? j.outcome : "answered",
    sources: parseSources(j.sources),
  };
}

/** 흘려보내기 문의 주소 — axios 와 같은 바탕 주소 */
export const chatStreamUrl = () =>
  `${apiClient.defaults.baseURL ?? ""}/v1/assistant/chat/stream`;

const DELETE_AT_ONCE = 5;

/**
 * `shown` 을 볼 때 이미 있었고 그 뒤 이어 말하지 않은 대화인가 — 시각은 서버가 준 값끼리만 견준다(기기 시계를 쓰지 않는다).
 * 보이던 줄은 마지막 시각 · 물음 수가 그대로일 때, 아직 안 받은 쪽의 줄은 보이던 가장 최근 줄보다 먼저일 때만이다. 같은 시각이면 남긴다
 */
function wasThere(
  c: AssistantConversationSummary,
  shown: readonly AssistantConversationSummary[],
): boolean {
  const seen = shown.find((s) => s.id === c.id);
  if (seen)
    return seen.lastTurnAt === c.lastTurnAt && seen.turnCount === c.turnCount;
  const newest = shown[0]?.lastTurnAt;
  return newest !== undefined && c.lastTurnAt < newest;
}

export const assistantChatApi = {
  listConversations: async (
    page: number,
    size = 20,
  ): Promise<AssistantConversationPage> => {
    const resp: ApiResponse<{
      content?: unknown[];
      meta?: { page?: number; totalPages?: number };
    }> = await apiClient.get(
      `/v1/assistant/conversations?page=${page}&size=${size}`,
      QUIET,
    );
    const content = Array.isArray(resp.data?.content) ? resp.data.content : [];
    const meta = resp.data?.meta ?? {};
    const at = typeof meta.page === "number" ? meta.page : page;
    const total = typeof meta.totalPages === "number" ? meta.totalPages : 0;
    return {
      items: content.map((r) => {
        const j = (r ?? {}) as Record<string, unknown>;
        return {
          id: str(j.id),
          title: str(j.title),
          turnCount: typeof j.turnCount === "number" ? j.turnCount : 0,
          lastTurnAt: str(j.lastTurnAt),
          closed: j.closed === true,
        };
      }),
      page: at,
      hasNext: at + 1 < total,
    };
  },

  getConversation: async (id: string): Promise<AssistantConversation> => {
    const resp: ApiResponse<Record<string, unknown>> = await apiClient.get(
      `/v1/assistant/conversations/${encodeURIComponent(id)}`,
      QUIET,
    );
    const j = resp.data ?? {};
    return {
      id: str(j.id) || id,
      title: str(j.title),
      closed: j.closed === true,
      canContinue: j.canContinue !== false,
      turns: Array.isArray(j.turns) ? j.turns.map(turnOf) : [],
    };
  },

  /** 하나 지우기 — 없는 대화여도 같은 성공(약속 §1). 다시 보내도 같은 결과 */
  deleteConversation: async (id: string): Promise<void> => {
    await apiClient.delete(
      `/v1/assistant/conversations/${encodeURIComponent(id)}`,
      { ...QUIET, ...SAFE_TO_RETRY },
    );
  },

  /** 지금 있는 대화를 전부 — 확인창에서 바로 누른 때만. 다시 시도는 `deleteShownConversations` 다 */
  deleteAllConversations: async (): Promise<void> => {
    await apiClient.delete("/v1/assistant/conversations", {
      ...QUIET,
      ...SAFE_TO_RETRY,
    });
    noteAllDeleted();
  },

  /**
   * 실패한 전체 지우기의 다시 시도 — `shown`(누를 때 보이던 목록) · `mark`(실패한 때) 뒤에 시작했거나 이어 말한 대화는
   * 남기고 하나씩 지운다. 서버의 전체 지우기는 "지금 있는 전부" 라, 다시 부르면 그 사이 시작한 대화까지 묻지 않고
   * 지운다(되살릴 수 없다). 목록을 끝까지 못 받거나 하나라도 못 지우면 던진다. 없는 대화(404)는 지운 것으로 본다.
   *
   * 돌려주는 값: `already` 그 뒤 전체 지우기가 이미 성공해 아무것도 하지 않음 · `all` 남긴 것 없음 · `kept` 남긴 대화가 있음
   */
  deleteShownConversations: async ({
    shown,
    mark,
  }: {
    shown: readonly AssistantConversationSummary[];
    mark: ChatMark;
  }): Promise<"already" | "all" | "kept"> => {
    if (allDeletedSince(mark)) return "already";
    const targets = new Set<string>();
    const kept = new Set<string>();
    for (let page = 0, more = true; more; page++) {
      const got = await assistantChatApi.listConversations(page);
      for (const c of got.items)
        (wasThere(c, shown) ? targets : kept).add(c.id);
      more = got.hasNext;
    }
    const ids = [...targets];
    for (let i = 0; i < ids.length; i += DELETE_AT_ONCE) {
      // 묻기는 보내는 순간에 본다 — 앞 묶음을 지우는 사이 이어 물었을 수 있다
      const now = ids.slice(i, i + DELETE_AT_ONCE).filter((id) => {
        if (!askedSince(id, mark)) return true;
        kept.add(id);
        return false;
      });
      const results = await Promise.allSettled(
        now.map((id) => assistantChatApi.deleteConversation(id)),
      );
      for (const r of results)
        if (r.status === "rejected" && !isHttpStatus(r.reason, 404))
          throw r.reason;
    }
    return kept.size > 0 || anyAskSince(mark) ? "kept" : "all";
  },
};
