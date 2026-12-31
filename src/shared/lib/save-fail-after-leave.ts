import { useCallback, useEffect, useRef } from "react";
import type { WriteKind } from "@/shared/api/base";

/** 저장 요청 훅이 돌려준 것 — 보낸 값의 모양은 폼마다 다르고 여기서는 같은 요청인지 견주기만 한다 */
export interface SaveMutation {
  isPending: boolean;
  submittedAt: number;
  variables: unknown;
}
/** 저장하는 사이 떠난 폼 */
export interface LeftForm {
  /** 무엇을 저장하지 못했나 — "할 일을 저장하지 못했어요." */
  message: string;
  /** 서버가 거절한 까닭 가운데 폼 없이도 뜻이 통하는 것 */
  reason?: (error: unknown) => string | undefined;
  /** 응답을 받지 못했을 때의 글 — 저장이 아닌 일(참여 · 결제 · 연결 · 비밀번호)은 제 글이 있다 */
  kind: WriteKind | "password";
}
interface Watcher {
  /** 떠나는 순간 돌던 저장 — 끝을 지켜본다 */
  left: (form: LeftForm, saves: readonly SaveMutation[]) => void;
  /** 떠난 뒤 이어서 보낸 요청이 실패했다 */
  failed: (form: LeftForm, error: unknown) => void;
}

const watchers = new Set<Watcher>();
/** 구독(app/providers/LeftSaveNotice) — 해제 함수를 돌려준다 */
export const watchLeftSaves = (watcher: Watcher): (() => void) => {
  watchers.add(watcher);
  return () => {
    watchers.delete(watcher);
  };
};

/**
 * 저장하는 사이 폼을 떠나면(넓은 화면의 브라우저 뒤로 가기) 실패를 띠로 알리게 맡긴다 — 폼 맨 위 Callout 을 그릴 자리가 없다.
 * 띠와 글은 LeftSaveNotice 한 곳이 정한다. 저장 요청을 든 컴포넌트가 부른다. 떠 있는 동안에는 아무것도 하지 않는다 —
 * 실패는 폼의 Callout 하나가 말한다. 돌려주는 함수는 떠난 뒤 이어서 보낸 요청이 실패했을 때 직접 부르는 길이다.
 */
export function useSaveFailAfterLeave(
  message: string,
  saves: readonly SaveMutation[],
  reason?: LeftForm["reason"],
  kind: LeftForm["kind"] = "save",
): (error: unknown) => void {
  const latest = useRef({ form: { message, reason, kind }, saves });
  useEffect(() => {
    latest.current = { form: { message, reason, kind }, saves };
  });
  useEffect(
    () => () => {
      const { form, saves } = latest.current;
      const running = saves.filter((save) => save.isPending);
      if (running.length > 0) watchers.forEach((w) => w.left(form, running));
    },
    [],
  );
  return useCallback((error) => {
    watchers.forEach((w) => w.failed(latest.current.form, error));
  }, []);
}
