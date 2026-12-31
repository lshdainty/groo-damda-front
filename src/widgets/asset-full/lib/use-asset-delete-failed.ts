import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { Asset } from "@/entities/asset";
import { useDeleteAsset } from "@/features/asset";
import { useSnackbar } from "@/shared/ds/snackbar";
import { useConfirmFail } from "@/shared/lib/confirm-fail";

/**
 * 자산 삭제가 실패했을 때 — critical 스낵바 + [다시 시도]. 목록 · 상세의 확인창이 같이 쓴다.
 *
 * 지우면 그 자산을 쓰는 반복도 함께 멈추므로, 확인창에 없던 반복이 그 사이 새로 켜졌으면 바로 지우지 않고 확인창을 새 내용으로
 * 다시 연다. 화면을 이미 떠나 확인창을 열 자리가 없으면 지우지 않고, 지우지 못했다고만 알린다.
 */
export function useAssetDeleteFailed() {
  const { t } = useTranslation("asset");
  const deleteAsset = useDeleteAsset();
  const confirmFail = useConfirmFail();
  const snackbar = useSnackbar();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  return ({
    asset,
    error,
    onlyShown,
    askAgain,
    onDeleted,
  }: {
    asset: Asset;
    error: unknown;
    /** 지금 켜 둔 반복이 모두 확인창이 보인 것인가(`useAssetDeleteRecurrings`) */
    onlyShown: () => Promise<boolean>;
    /** 확인창을 다시 연다 */
    askAgain: () => void;
    /** 다시 시도로 지웠고 화면이 아직 떠 있다 */
    onDeleted?: () => void;
  }) => {
    const tellFailed = () =>
      snackbar.show({
        message: t("deleteConfirm.failedNoRetry"),
        tone: "critical",
      });
    confirmFail({
      error,
      message: t("deleteConfirm.failed"),
      rows: [["asset", asset.rowId]],
      retry: async () => {
        if (!(await onlyShown())) {
          if (mounted.current) askAgain();
          else tellFailed();
          return;
        }
        await deleteAsset.mutateAsync(asset.rowId);
        if (mounted.current) onDeleted?.();
      },
    });
  };
}
