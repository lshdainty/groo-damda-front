/**
 * 담다 챗봇 대화 · 이력 API — 백엔드 약속 `groo-damda-back/docs/assistant-api.md` §3 ~ §5.
 *
 * 묻기는 흘려보내기(`lib/chat-stream.ts` — fetch)로 한다. 여기는 이력(목록 · 하나 · 지우기)과 흐름 주소다.
 * 실패는 화면이 `code` 로 고른 고정 글로 알린다 — 서버 원문 알림은 끈다(silent).
 * 질문 · 답 · 대화 표시를 주소의 쿼리에 싣지 않는다 — 대화 표시는 경로 한 칸으로만 간다(약속의 문 그대로).
 */
import {
  apiClient,
  SAFE_TO_RETRY,
  type QuietRequestConfig,
} from "@/shared/api";
import type { ApiResponse } from "@/shared/types";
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

  deleteAllConversations: async (): Promise<void> => {
    await apiClient.delete("/v1/assistant/conversations", {
      ...QUIET,
      ...SAFE_TO_RETRY,
    });
  },
};
