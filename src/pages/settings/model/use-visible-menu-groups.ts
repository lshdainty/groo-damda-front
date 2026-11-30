import { useAssistantStatus } from "@/features/assistant";
import { DEFAULT_MENU_GROUPS, MENU_GROUPS, type GroupDef } from "./sections";

/**
 * 설정 목록(데스크톱 · 태블릿 · 폰)에 내보낼 묶음. 담다 챗봇은 상태의 `available` 이 참일 때만 보인다
 * (받기 전 · 실패도 숨김 — 쓸 수 없는 사람에게 잠깐이라도 보이지 않게). SettingsPage 가 한 번 부르고 세 틀에 넘긴다.
 */
export function useVisibleMenuGroups(): GroupDef[] {
  const assistantQ = useAssistantStatus();
  return assistantQ.data?.available === true
    ? MENU_GROUPS
    : DEFAULT_MENU_GROUPS;
}
