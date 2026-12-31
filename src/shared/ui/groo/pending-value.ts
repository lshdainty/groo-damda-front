import { useTranslation } from "react-i18next";
import { loadFailed, type RetryableQuery } from "@/shared/api";

/** 저장된 값은 있는데 이름을 찾을 목록이 아직 없다 — 받는 중("loading") · 못 받음("failed", 다시 받는 동안도) */
export type PendingValue = "loading" | "failed";

/** 고르지 않았거나(null) 목록을 받았으면 undefined — 그때는 줄이 제 값을 보인다 */
export const pendingValue = (
  value: number | null,
  query: RetryableQuery,
): PendingValue | undefined => {
  if (value == null || query.data !== undefined) return undefined;
  return loadFailed(query) ? "failed" : "loading";
};

/** 화면 읽기에 주는 글 — "불러오는 중" · "불러오지 못했어요" */
export function usePendingSpoken(): (pending: PendingValue) => string {
  const { t } = useTranslation("ds");
  return (pending) =>
    t(pending === "failed" ? "common.loadFailed" : "common.loading");
}
