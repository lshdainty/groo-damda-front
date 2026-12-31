/**
 * 담다 챗봇 설정 API — 백엔드 약속 `groo-damda-back/docs/assistant-api.md` §1 · §2.
 *
 * 실패는 화면이 `code` 로 고른 고정 글로 알린다 — 서버 원문 알림은 끈다(silent).
 * 보낸 뒤 응답 없이 끊긴 쓰기는 공용 판정(`WriteUnconfirmedError`)이 "됐는지 모름" 으로 가른다 — 다시 해도 같은 쓰기라도
 * 실제로는 바뀌었을 수 있어 실패로 말하지 않는다(callout.md "쓰기를 확인하지 못했을 때").
 * 키 원문은 `putKey` 의 본문 한 칸으로만 나간다. 응답 · 상태에는 등록 여부와 시각만 온다.
 */
import { apiClient, type QuietRequestConfig } from "@/shared/api";
import type { ApiResponse } from "@/shared/types";

/** `GET /users/me/assistant` 의 상태. 시각은 오프셋 없는 `[UTC]` — `parseServerUtc` 로 읽는다. 금액은 글자("0.30"). */
export interface AssistantStatus {
  /** 거짓이면 메뉴 · 구획을 숨긴다(기능 꺼짐 · 이 계정에 안 열림) */
  available: boolean;
  enabled: boolean;
  consentAt: string | null;
  /** 참이면 묻기 전에 알림 한 장(동의가 없거나 낮은 판) */
  consentRequired: boolean;
  dailyCostLimit: string;
  dailyCostCustom: boolean;
  dailyCostMax: string;
  keyRegistered: boolean;
  keyRegisteredAt: string | null;
}

/** `PUT /users/me/assistant/settings` 본문 — 보낸 칸만 바뀐다. 상한은 글자로 보낸다 */
export interface AssistantSettingsBody {
  enabled?: boolean;
  consent?: boolean;
  dailyCostLimit?: string;
  resetDailyCostLimit?: boolean;
}

const QUIET: QuietRequestConfig = { silent: true };

export const assistantApi = {
  getStatus: async (): Promise<AssistantStatus> => {
    const resp: ApiResponse<AssistantStatus> = await apiClient.get(
      "/v1/users/me/assistant",
      QUIET,
    );
    return resp.data;
  },

  updateSettings: async (
    body: AssistantSettingsBody,
  ): Promise<AssistantStatus> => {
    const resp: ApiResponse<AssistantStatus> = await apiClient.put(
      "/v1/users/me/assistant/settings",
      body,
      QUIET,
    );
    return resp.data;
  },

  /**
   * 키를 넣는다(있으면 바꾼다). 백엔드가 Anthropic 에 한 번 확인하느라 몇 초 걸린다.
   * 부르는 쪽은 이 값을 상태 · 캐시 · 로그에 두지 않는다(`useRegisterAssistantKey`).
   */
  putKey: async (apiKey: string): Promise<AssistantStatus> => {
    const resp: ApiResponse<AssistantStatus> = await apiClient.put(
      "/v1/users/me/assistant/key",
      { apiKey },
      QUIET,
    );
    return resp.data;
  },

  deleteKey: async (): Promise<AssistantStatus> => {
    const resp: ApiResponse<AssistantStatus> = await apiClient.delete(
      "/v1/users/me/assistant/key",
      QUIET,
    );
    return resp.data;
  },
};
