import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { assistantKeys } from "@/shared/config";
import { invalidateFor } from "@/shared/config/invalidation";
import { assistantChatApi } from "../api/assistantChatApi";

export const HISTORY_PAGE_SIZE = 20;

/** 대화 목록 — 최근 순, 쪽을 이어 붙인다. 목록을 열 때만 받는다(enabled) */
export function useAssistantHistory(options?: { enabled?: boolean }) {
  return useInfiniteQuery({
    queryKey: assistantKeys.conversations(),
    queryFn: ({ pageParam }) =>
      assistantChatApi.listConversations(pageParam, HISTORY_PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.hasNext ? last.page + 1 : undefined),
    enabled: options?.enabled ?? true,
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
