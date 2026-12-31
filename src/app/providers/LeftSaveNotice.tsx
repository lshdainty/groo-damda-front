import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { isRefusedWrite, isWriteUnconfirmed } from "@/shared/api";
import { useSnackbar } from "@/shared/ds/snackbar";
import {
  watchLeftSaves,
  type LeftForm,
} from "@/shared/lib/save-fail-after-leave";
import { useUnconfirmedSnackText } from "@/shared/lib/write-unconfirmed-text";

/**
 * 저장하는 사이 떠난 폼의 실패를 critical 스낵바로 알린다(디자인시스템 판정 2026-12-31). 쓴 값이 남아 있지 않아
 * [다시 시도] 는 두지 않는다.
 * - 다시 하면 될 수 있는 실패 — "{대상}을 저장하지 못했어요. 잠시 뒤 다시 시도해주세요."
 * - 서버가 거절 — 첫 문장만. 폼 없이도 뜻이 통하는 까닭이 있으면 둘째 문장으로 잇는다
 * - 응답 없음 — "저장됐는지 확인하지 못했어요."(목록은 저절로 다시 받는다). 저장이 아닌 일은 폼이 넘긴 종류(`kind`)의 글
 */
export function LeftSaveNotice() {
  const { t } = useTranslation("common");
  const client = useQueryClient();
  const snackbar = useSnackbar();
  const unconfirmedText = useUnconfirmedSnackText();
  const failed = ({ message, reason, kind }: LeftForm, error: unknown) => {
    const second = isRefusedWrite(error)
      ? reason?.(error)
      : t("query.retryLater");
    const unconfirmed =
      kind !== "password"
        ? unconfirmedText(error, kind)
        : isWriteUnconfirmed(error)
          ? t("query.passwordUnconfirmed")
          : null;
    snackbar.show({
      message: unconfirmed ?? (second ? `${message} ${second}` : message),
      tone: "critical",
    });
  };
  const latest = useRef(failed);
  useEffect(() => {
    latest.current = failed;
  });
  useEffect(() => {
    const cache = client.getMutationCache();
    return watchLeftSaves({
      failed: (form, error) => latest.current(form, error),
      left: (form, saves) => {
        for (const save of saves) {
          const running = cache.find({
            predicate: (m) =>
              m.state.status === "pending" &&
              m.state.submittedAt === save.submittedAt &&
              m.state.variables === save.variables,
          });
          if (!running) continue;
          const stop = cache.subscribe(({ mutation }) => {
            if (mutation !== running || running.state.status === "pending")
              return;
            stop();
            if (running.state.status === "error")
              latest.current(form, running.state.error);
          });
        }
      },
    });
  }, [client]);
  return null;
}
