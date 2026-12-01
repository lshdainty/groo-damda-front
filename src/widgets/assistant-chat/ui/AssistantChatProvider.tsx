import { useContext, useState, type ReactNode } from "react";
import { useAssistantStatus } from "@/features/assistant";
import {
  AssistantChatLauncherContext,
  AssistantChatSessionContext,
} from "../model/launcher";
import { AssistantChatSurface } from "./AssistantChatSurface";

/**
 * 셸에 하나 — 여는 함수(useAssistantChatLauncher)를 내려 준다. 표면은 AssistantChatHost 가 띄운다(셸의 SwipeActionsProvider 안 —
 * 768 미만 목록 줄 밀기가 거기 붙어 있다). 친 글(prefill)은 이 메모리로만 넘긴다.
 */
export function AssistantChatProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState({ seq: 0, prefill: "" });
  // 들어가는 길이 모두 같은 상태를 본다(전역 staleTime 60초) — 켜기 · 끄기는 설정의 무효화로 맞춘다
  const status = useAssistantStatus();
  const launcher = {
    available: status.data?.available === true,
    open: (prefill?: string) => {
      setSession((s) => ({ seq: s.seq + 1, prefill: prefill?.trim() ?? "" }));
      setOpen(true);
    },
  };
  return (
    <AssistantChatLauncherContext.Provider value={launcher}>
      <AssistantChatSessionContext.Provider
        value={{ open, seq: session.seq, prefill: session.prefill, setOpen }}
      >
        {children}
      </AssistantChatSessionContext.Provider>
    </AssistantChatLauncherContext.Provider>
  );
}

/** 표면 자리 — 열 때마다 본문을 새로 붙여(key) 새 대화로 시작한다. 닫히면 본문이 내려가며 흐르던 묻기도 끊긴다 */
export function AssistantChatHost() {
  const session = useContext(AssistantChatSessionContext);
  if (!session || session.seq === 0) return null;
  return (
    <AssistantChatSurface
      key={session.seq}
      open={session.open}
      prefill={session.prefill}
      onOpenChange={session.setOpen}
    />
  );
}
