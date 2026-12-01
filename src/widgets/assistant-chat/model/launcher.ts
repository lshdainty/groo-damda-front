import { createContext, useContext } from "react";

/*
 * 담다 챗봇을 여는 길 — 머리 검색칸(1280 이상 · 바깥 칸) · 거래 검색 화면 맨 위 줄(768 ~ 1279) · 전체 탭 줄(768 미만)이
 * 같은 함수 하나로 연다. 셸(AppLayout)에 하나 둔다.
 *
 * 친 글은 입력 칸에 채울 뿐 **보내지 않는다** — 요금이 드는 묻기는 사람이 보내기를 눌러야 한다. 열 때마다 새 대화다.
 * 친 글은 메모리로만 넘긴다(주소 · 저장소에 싣지 않는다).
 */
export interface AssistantChatLauncher {
  /** 연다 — prefill 이 있으면 입력 칸에 채운다(보내지 않는다) */
  open: (prefill?: string) => void;
  /** 이 계정에 챗봇이 열려 있다(상태 available) — 거짓이면 여는 줄을 그리지 않는다(검색칸은 지금 동작 그대로) */
  available: boolean;
}

export const AssistantChatLauncherContext =
  createContext<AssistantChatLauncher | null>(null);

/** 셸 밖(로그인 화면 · 시험)에서는 null — 여는 줄을 그리지 않는다. 가벼운 파일이라 화면은 여기서 바로 가져온다 */
export function useAssistantChatLauncher(): AssistantChatLauncher | null {
  return useContext(AssistantChatLauncherContext);
}

/** 표면 자리(AssistantChatHost)가 읽는 열림 상태 — 셸 안 SwipeActionsProvider 아래에 둔다(목록 줄 밀기) */
export interface AssistantChatSession {
  open: boolean;
  /** 열 때마다 하나씩 는다 — 본문을 새로 붙여 새 대화로 시작한다 */
  seq: number;
  prefill: string;
  setOpen: (open: boolean) => void;
}

export const AssistantChatSessionContext =
  createContext<AssistantChatSession | null>(null);
