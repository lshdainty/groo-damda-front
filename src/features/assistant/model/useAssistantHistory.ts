import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { LIST_END_META } from "@/shared/api";
import { assistantKeys } from "@/shared/config";
import { invalidateFor } from "@/shared/config/invalidation";
import {
  assistantChatApi,
  type AssistantConversationSummary,
} from "../api/assistantChatApi";

export const HISTORY_PAGE_SIZE = 20;

/**
 * 대화 목록 — 최근 순, 쪽을 이어 붙인다. 목록을 열 때만 받는다(enabled).
 * 다음 쪽은 모든 폭에서 목록 끝(InfiniteListEnd)이 받고, 그 실패도 목록 끝이 말한다 — 공용 "새로 고치지 못했어요." 스낵바 ·
 * 망 복귀 다시 받기에서 뺀다(LIST_END_META).
 */
export function useAssistantHistory(options?: { enabled?: boolean }) {
  return useInfiniteQuery({
    queryKey: assistantKeys.conversations(),
    queryFn: ({ pageParam }) =>
      assistantChatApi.listConversations(pageParam, HISTORY_PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.hasNext ? last.page + 1 : undefined),
    enabled: options?.enabled ?? true,
    meta: LIST_END_META,
  });
}

/** 하나 지우기 — 지우면 되살릴 수 없다. 끝나면 목록을 다시 받는다 */
export function useDeleteAssistantConversation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => assistantChatApi.deleteConversation(id),
    onSuccess: () => invalidateFor(queryClient, "assistant-history"),
  });
}

/** 전부 지우기 */
export function useDeleteAllAssistantConversations() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => assistantChatApi.deleteAllConversations(),
    onSuccess: () => invalidateFor(queryClient, "assistant-history"),
  });
}

/** 실패한 전체 지우기의 다시 시도 — 누를 때 보이던 대화(`shown`)까지만. 일부만 지우고 실패해도 목록을 다시 받는다 */
export function useDeleteShownAssistantConversations() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (shown: readonly AssistantConversationSummary[]) =>
      assistantChatApi.deleteShownConversations(shown),
    onSettled: () => invalidateFor(queryClient, "assistant-history"),
  });
}
