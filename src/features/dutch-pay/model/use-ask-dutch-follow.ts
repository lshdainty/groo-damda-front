import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { dutchPayKeys } from "@/shared/config";
import { useConfirmFail } from "@/shared/lib/confirm-fail";
import { dutchPayApi } from "../api/dutchPayApi";
import { dutchFollowTargets, openDutchFollow } from "./dutch-follow";

type Tx = { rowId: number; amount: number; expenseType: string };

/**
 * 거래 저장이 성공한 뒤 부른다 — 금액이 바뀌었고 그 거래로 만든 더치페이의 총액이 새 금액과 다르면 확인창을 연다.
 *
 * 더치페이 목록은 저장 뒤 무효화된 것을 다시 받아 본다(고쳐 쓰기는 서버가 더치페이를 새 거래로 옮긴 뒤라야 보인다).
 * 목록을 못 받으면 조용히 끝내지 않는다 — 더치페이가 옛 금액으로 남으니 바꾸기 실패와 같은 스낵바 + [다시 시도]를 띄우고,
 * 다시 시도는 목록 받고 묻기부터 한다(QA 승인 9). 거래는 이미 저장됐다.
 */
export function useAskDutchFollow() {
  const queryClient = useQueryClient();
  const confirmFail = useConfirmFail();
  const { t } = useTranslation("dutchPay");
  return async (before: Pick<Tx, "amount">, after: Tx) => {
    if (before.amount === after.amount) return;
    const to = Math.abs(after.amount);
    // 목록을 받아 물을 것을 고른다 — 못 받으면 던진다(다시 시도가 또 실패하면 같은 스낵바가 다시 뜬다)
    const look = async () => {
      const list = await queryClient.fetchQuery({
        queryKey: dutchPayKeys.list(),
        queryFn: () => dutchPayApi.getDutchPays({ silent: true }),
      });
      const targets = dutchFollowTargets(list, after.rowId, to);
      if (targets.length === 0) return;
      openDutchFollow({
        expenseRowId: after.rowId,
        expenseType: after.expenseType,
        to,
        targets,
      });
    };
    try {
      await look();
    } catch (error) {
      confirmFail({ error, message: t("follow.failed"), retry: look });
    }
  };
}
