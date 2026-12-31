/**
 * 담다 챗봇 설정 API — 백엔드 약속 `groo-damda-back/docs/assistant-api.md` §1 · §2.
 *
 * 실패는 화면이 `code` 로 고른 고정 글로 알린다 — 서버 원문 알림은 끈다(silent).
 * 키 원문은 `putKey` 의 본문 한 칸으로만 나간다. 응답 · 상태에는 등록 여부와 시각만 온다.
 */
import {
  apiClient,
  SAFE_TO_RETRY,
  type QuietRequestConfig,
} from "@/shared/api";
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
    // 같은 값을 다시 보내도 같은 결과(켜기 · 끄기 · 상한) — 연결이 끊긴 것은 실패로 둔다. 게이트웨이가 답을 잃은 것(502 · 504)은 assistErrorCode 가 가른다
    const resp: ApiResponse<AssistantStatus> = await apiClient.put(
      "/v1/users/me/assistant/settings",
      body,
      { ...QUIET, ...SAFE_TO_RETRY },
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
      { ...QUIET, ...SAFE_TO_RETRY },
    );
    return resp.data;
  },
};
