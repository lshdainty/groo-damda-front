import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { recurringTransactionKeys } from "@/shared/config";
import { recurringTransactionApi } from "../api/recurringTransactionApi";
import { displayTitle } from "../lib/recurring-format";

/** 확인창에 이름을 보이는 반복 수 — 넘으면 "외 N개" */
const NAMES_SHOWN = 3;

/**
 * 자산 삭제 확인창이 보일 반복 — 이 자산을 쓰는 켜 둔 반복을 받아 확인창 설명에 덧붙일 문장과 확정 글을 만든다.
 * 지우면 서버가 그 반복을 함께 일시정지한다(`stopRecurrings`) — 그냥 지우면 반복이 지운 계좌를 가리킨 채 남았다.
 *
 * - `assetId` 가 null 이면 받지 않는다(확인창이 닫혀 있다).
 * - `pending` 동안 호출처는 확인창을 아직 띄우지 않는다 — 반복을 모른 채 [삭제] 를 누르지 않게.
 * - 받지 못하면 "있으면 함께 일시정지돼요" 로 알리고 지우기는 막지 않는다.
 * - 열 때마다 새로 받는다(닫으면 버린다) — 그 사이 만든 반복을 놓치지 않게.
 */
export function useAssetDeleteRecurrings(assetId: number | null): {
  pending: boolean;
  /** 확인창 설명 뒤에 붙일 문장 — 쓰는 반복이 없으면 null */
  sentence: string | null;
  /** 확정 글 — 쓰는 반복이 없으면 undefined(호출처의 "삭제") */
  confirmLabel: string | undefined;
} {
  const { t } = useTranslation("recurring");
  const q = useQuery({
    queryKey: recurringTransactionKeys.byAsset(assetId ?? 0),
    queryFn: () =>
      recurringTransactionApi.getActiveByAsset(assetId!, { silent: true }),
    enabled: assetId != null,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  if (assetId == null) {
    return { pending: false, sentence: null, confirmLabel: undefined };
  }
  if (q.isPending) {
    return { pending: true, sentence: null, confirmLabel: undefined };
  }
  if (q.isError) {
    return {
      pending: false,
      sentence: t("assetDelete.unknown"),
      confirmLabel: undefined,
    };
  }
  const items = q.data ?? [];
  if (items.length === 0) {
    return { pending: false, sentence: null, confirmLabel: undefined };
  }
  const quoted = items
    .slice(0, NAMES_SHOWN)
    .map((it) => `"${displayTitle(it, t)}"`)
    .join(", ");
  const names =
    items.length > NAMES_SHOWN
      ? t("assetDelete.more", {
          names: quoted,
          count: items.length - NAMES_SHOWN,
        })
      : quoted;
  return {
    pending: false,
    sentence: t("assetDelete.stop", { count: items.length, names }),
    confirmLabel: t("assetDelete.confirm"),
  };
}
