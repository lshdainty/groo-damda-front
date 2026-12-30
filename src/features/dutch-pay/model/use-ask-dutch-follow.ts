import { useQueryClient } from "@tanstack/react-query";
import { dutchPayKeys } from "@/shared/config";
import { dutchPayApi } from "../api/dutchPayApi";
import { dutchFollowTargets, openDutchFollow } from "./dutch-follow";

type Tx = { rowId: number; amount: number; expenseType: string };

/**
 * 거래 저장이 성공한 뒤 부른다 — 금액이 바뀌었고 그 거래로 만든 더치페이의 총액이 새 금액과 다르면 확인창을 연다.
 *
 * 더치페이 목록은 저장 뒤 무효화된 것을 다시 받아 본다(고쳐 쓰기는 서버가 더치페이를 새 거래로 옮긴 뒤라야 보인다).
 * 목록을 못 받으면 묻지 않는다 — 거래는 이미 저장됐고, 물을 근거가 없다.
 */
export function useAskDutchFollow() {
  const queryClient = useQueryClient();
  return async (before: Pick<Tx, "amount">, after: Tx) => {
    if (before.amount === after.amount) return;
    const to = Math.abs(after.amount);
    let list;
    try {
      list = await queryClient.fetchQuery({
        queryKey: dutchPayKeys.list(),
        queryFn: () => dutchPayApi.getDutchPays({ silent: true }),
      });
    } catch {
      return;
    }
    const targets = dutchFollowTargets(list, after.rowId, to);
    if (targets.length === 0) return;
    openDutchFollow({
      expenseRowId: after.rowId,
      expenseType: after.expenseType,
      to,
      targets,
    });
  };
}
