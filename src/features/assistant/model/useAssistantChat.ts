import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { invalidateFor } from "@/shared/config/invalidation";
import { detect } from "@/shared/lib/groo/viewport";
import {
  assistantChatApi,
  chatStreamUrl,
  type AssistantTurn,
} from "../api/assistantChatApi";
import {
  AssistantAskCancelled,
  AssistantAskError,
  CUT_CODE,
  streamAsk,
  type AssistantStep,
  type ClientLayout,
} from "../lib/chat-stream";
import { noteAsk } from "../lib/chat-marks";
import {
  CLOSED_CODES,
  REQUEUE_CODES,
  STATUS_STALE_CODES,
} from "../lib/chat-failure";

/*
 * 담다 챗봇 대화 하나 — 앱 `AssistantChatController` 와 같은 동작.
 *
 * **질문 · 답 · 대화 표시는 이 훅의 메모리에만 있다** — 저장소(localStorage · sessionStorage) · 콘솔 · 주소에 쓰지 않는다.
 * 화면(패널 · 시트)이 닫히면 버린다 — 다시 열면 새 대화다(앞 대화는 목록에). 흐르던 묻기도 끊는다(abort).
 * 자동으로 다시 묻지 않는다 — [다시 묻기]는 사람이 누를 때만(같은 질문에 요금이 두 번 든다).
 */

export interface AssistantPending {
  question: string;
  step: AssistantStep | null;
}

/** 답이 오지 않은 턴 — 질문과 코드. 화면이 코드로 문장 · 동작을 고른다 */
export interface AssistantFailure {
  question: string;
  code: string;
}

export interface AssistantChatState {
  /** 다음 턴에 그대로 보낼 대화 표시. null 이면 새 대화 */
  conversation: string | null;
  /** 더 이을 수 없다(ASSIST_013 · canContinue false) — 입력 줄 자리에 [이 주제로 새 대화] */
  closed: boolean;
  turns: AssistantTurn[];
  pending: AssistantPending | null;
  failure: AssistantFailure | null;
  /** 목록에서 고른 대화를 받는 중 */
  loading: boolean;
  /** 대화를 받지 못했다 — 다시 불러올 대화 표시 */
  loadError: string | null;
  /**
   * 받지 못한 그 대화를 다시 받는 중 — 실패 자리를 그대로 두고 [다시 시도] 버튼에 로딩(skeleton.md "다시 시도").
   * 이때 `loadError` 는 그대로 남고 `loading` 은 켜지지 않는다
   */
  reloading: boolean;
}

export const EMPTY_CHAT: AssistantChatState = {
  conversation: null,
  closed: false,
  turns: [],
  pending: null,
  failure: null,
  loading: false,
  loadError: null,
  reloading: false,
};

/** 화면 언어 → 답의 언어(ko · en, 그 밖은 ko) */
export const answerLanguage = (lang: string | undefined) =>
  lang?.toLowerCase().startsWith("en") ? "en" : "ko";

/**
 * 묻는 순간의 셸 → `X-Client-Layout`. 셸(`useDeviceSize` · AppLayout 의 `mobile`)과 같은 `detect()` 를 보내는 순간 부른다 —
 * 훅 상태는 matchMedia 변화 뒤 다시 그려져야 따라오지만 `detect()` 는 지금 창 폭을 바로 읽는다(대화 중 창을 줄이거나 폰을 돌렸을 수 있다).
 */
export const clientLayout = (): ClientLayout =>
  detect() === "mobile" ? "mobile" : "desktop";

export function useAssistantChat({
  onRequeue,
  fetchImpl,
}: {
  /** 모델을 부르기 전 거절(ASSIST_003 · ASSIST_012 · key_missing) — 질문을 입력 칸으로 되돌린다 */
  onRequeue?: (question: string, code: string) => void;
  /** 시험용 */
  fetchImpl?: typeof fetch;
} = {}) {
  const { i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [state, setState] = useState<AssistantChatState>(EMPTY_CHAT);
  const current = useRef<AbortController | null>(null);
  // 같은 프레임의 두 번째 보내기 — 다시 그리기 전이라 state.pending 이 아직 비어 있다
  const busyRef = useRef(false);
  const requeueRef = useRef(onRequeue);
  useEffect(() => {
    requeueRef.current = onRequeue;
  });

  // 화면을 떠나면 흐르던 묻기를 끊는다
  useEffect(
    () => () => {
      current.current?.abort();
      current.current = null;
    },
    [],
  );

  const cancel = () => {
    current.current?.abort();
    current.current = null;
    busyRef.current = false;
  };

  const ask = async (
    question: string,
    { fresh = false }: { fresh?: boolean } = {},
  ) => {
    const q = question.trim();
    if (q === "" || busyRef.current) return;
    busyRef.current = true;
    const base = fresh ? EMPTY_CHAT : state;
    const conversation = base.conversation;
    setState({
      ...base,
      loading: false,
      loadError: null,
      failure: null,
      pending: { question: q, step: null },
    });
    const controller = new AbortController();
    current.current = controller;
    let answered = false;
    const endAsk = noteAsk(conversation);
    try {
      await streamAsk({
        url: chatStreamUrl(),
        question: q,
        conversation,
        language: answerLanguage(i18n.resolvedLanguage ?? i18n.language),
        layout: clientLayout(),
        signal: controller.signal,
        fetchImpl,
        onEvent: (event) => {
          if (current.current !== controller) return;
          if (event.type === "progress") {
            setState((s) =>
              s.pending
                ? { ...s, pending: { ...s.pending, step: event.step } }
                : s,
            );
          } else if (event.type === "answer") {
            answered = true;
            const a = event.answer;
            setState((s) => ({
              ...s,
              conversation: a.conversation,
              pending: null,
              failure: null,
              turns: [
                ...s.turns,
                {
                  question: q,
                  answer: a.answer,
                  outcome: a.outcome,
                  sources: a.sources,
                },
              ],
            }));
            // 목록에 새 대화 · 턴이 생겼다
            invalidateFor(queryClient, "assistant-history");
          }
        },
      });
    } catch (error) {
      if (error instanceof AssistantAskCancelled) return;
      if (current.current !== controller || answered) return;
      const code = error instanceof AssistantAskError ? error.code : CUT_CODE;
      if (REQUEUE_CODES.has(code)) {
        setState((s) => ({ ...s, pending: null, failure: null }));
        requeueRef.current?.(q, code);
        return;
      }
      // 하루 상한 거절 — 상태를 다시 받아 안내 문장의 상한을 서버 값으로(질문은 다시 보내지 않는다)
      if (STATUS_STALE_CODES.has(code)) invalidateFor(queryClient, "assistant");
      setState((s) => ({
        ...s,
        pending: null,
        failure: { question: q, code },
        closed: s.closed || CLOSED_CODES.has(code),
      }));
    } finally {
      endAsk();
      if (current.current === controller) {
        current.current = null;
        busyRef.current = false;
      }
    }
  };

  /** [다시 묻기] — 사람이 누를 때만. 같은 대화로 같은 질문을 다시 보낸다 */
  const retry = () => {
    const f = state.failure;
    if (!f) return;
    void ask(f.question);
  };

  /** 새 대화 — 흐르던 묻기는 끊는다(답이 백엔드에 왔으면 그쪽에 남는다) */
  const newChat = () => {
    cancel();
    setState(EMPTY_CHAT);
  };

  /** [이 주제로 새 대화] — 답이 오지 않은 질문이 있으면 그 질문을 대화 표시 없이 보낸다. 없으면 빈 새 대화 */
  const continueInNew = () => {
    const f = state.failure;
    if (f) {
      cancel();
      void ask(f.question, { fresh: true });
    } else newChat();
  };

  /** 목록에서 고른 대화를 연다 */
  const open = async (id: string) => {
    cancel();
    // 받지 못한 그 대화를 다시 받으면 실패를 그대로 두고 버튼에 로딩 — 진행 원으로 바꾸지 않는다
    setState((prev) =>
      prev.loadError === id
        ? { ...EMPTY_CHAT, loadError: id, reloading: true }
        : { ...EMPTY_CHAT, loading: true },
    );
    try {
      const c = await assistantChatApi.getConversation(id);
      setState({
        ...EMPTY_CHAT,
        conversation: c.id,
        closed: c.closed || !c.canContinue,
        turns: c.turns,
      });
    } catch {
      setState({ ...EMPTY_CHAT, loadError: id });
    }
  };

  return {
    state,
    busy: state.pending != null,
    ask,
    retry,
    newChat,
    continueInNew,
    open,
  };
}
