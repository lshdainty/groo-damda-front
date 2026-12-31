import { useRef, useState } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { assistantKeys } from "@/shared/config";
import { invalidateFor } from "@/shared/config/invalidation";
import {
  assistantApi,
  type AssistantSettingsBody,
  type AssistantStatus,
} from "../api/assistantApi";
import { assistErrorCode } from "../lib/error-code";

/** 담다 챗봇 상태 — 설정 구획 · (④-b) 대화 입구가 같은 키를 본다. 쓰기 뒤 무효화로 맞춘다(전역 staleTime 60초) */
export function useAssistantStatus(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: assistantKeys.status(),
    queryFn: assistantApi.getStatus,
    enabled: options?.enabled ?? true,
  });
}

/** 쓰기 응답(새 상태 전체)을 바로 넣고, 이름 하나로 한 번 더 받는다 */
function settle(queryClient: QueryClient, status: AssistantStatus) {
  queryClient.setQueryData(assistantKeys.status(), status);
  invalidateFor(queryClient, "assistant");
}

/** 됐는지 모르는 실패면 상태를 다시 받는다 — 서버에서는 바뀌었을 수 있다 */
function refetchIfUnconfirmed(queryClient: QueryClient, error: unknown) {
  if (assistErrorCode(error) === "unconfirmed")
    invalidateFor(queryClient, "assistant");
}

/** 켜기 · 끄기 · 동의 · 상한 — 본문에 비밀이 없어 보통 뮤테이션이다 */
export function useUpdateAssistantSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: AssistantSettingsBody) =>
      assistantApi.updateSettings(body),
    onSuccess: (status) => settle(queryClient, status),
    onError: (error) => refetchIfUnconfirmed(queryClient, error),
  });
}

export function useDeleteAssistantKey() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => assistantApi.deleteKey(),
    onSuccess: (status) => settle(queryClient, status),
    onError: (error) => refetchIfUnconfirmed(queryClient, error),
  });
}

export type KeySubmitResult =
  { ok: true } | { ok: false; code: ReturnType<typeof assistErrorCode> };

/**
 * 키 넣기 · 바꾸기 — **뮤테이션을 쓰지 않는다.**
 *
 * `useMutation` 은 보낸 값(`variables`)을 뮤테이션 캐시에 들고 있다(끝난 뒤에도 gcTime 동안). 키 원문이 캐시에 남지 않게
 * 요청은 직접 부르고, 결과는 글 고르기용 코드로만 돌려준다 — 오류 객체(요청 설정에 본문이 실려 있다)도 들지 않는다.
 * 쿼리 캐시에는 응답(등록 여부 · 시각)만 들어간다.
 */
export function useRegisterAssistantKey() {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  // 같은 프레임의 두 번째 누름 — 렌더 전 클로저라 pending 이 아직 false 다
  const busy = useRef(false);

  const submit = async (apiKey: string): Promise<KeySubmitResult> => {
    if (busy.current) return { ok: false, code: "unknown" };
    busy.current = true;
    setPending(true);
    try {
      const status = await assistantApi.putKey(apiKey.trim());
      settle(queryClient, status);
      return { ok: true };
    } catch (error) {
      refetchIfUnconfirmed(queryClient, error);
      return { ok: false, code: assistErrorCode(error) };
    } finally {
      busy.current = false;
      setPending(false);
    }
  };

  return { submit, pending };
}
