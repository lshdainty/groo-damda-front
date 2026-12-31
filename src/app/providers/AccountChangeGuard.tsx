import { useEffect } from "react";
import {
  askTabAccount,
  isTabAccountChanged,
  onLoginChanged,
  onTabAccountChanged,
} from "@/shared/api";
import { useSnackbar } from "@/shared/ds/snackbar";

/**
 * 앞 사람의 띠가 다음 사람에게 남지 않게 한다(디자인시스템 추가 판정 2026-12-31).
 * - 로그인이 끝나거나 바뀌는 순간 — 액션이 달린 띠([다시 시도] · [되돌리기])를 버린다. 액션 없는 띠는 둔다
 * - 다른 사람으로 바뀐 것이 확인되면 — 띠를 모두 버리고, 앞 사람의 요청이 늦게 끝나도 새 띠를 띄우지 않는다
 */
export function AccountChangeGuard() {
  const snackbar = useSnackbar();
  useEffect(() => {
    const offLogin = onLoginChanged(() => {
      snackbar.dropActions();
      void askTabAccount();
    });
    const offAccount = onTabAccountChanged(() =>
      snackbar.mute(isTabAccountChanged()),
    );
    return () => {
      offLogin();
      offAccount();
    };
  }, [snackbar]);
  return null;
}
