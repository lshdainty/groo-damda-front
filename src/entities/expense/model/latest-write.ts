import { isWriteUnconfirmed } from "@/shared/api/base";
import { runningById } from "@/shared/lib/running-by-id";

/**
 * 이 화면에서 마지막으로 한 거래 쓰기 — 저장했으면 그 금액, 지웠으면 지움, 응답을 못 읽었으면 모름(어떤 금액이 남았는지 ·
 * 지워졌는지 모른다).
 *
 * 거래를 저장한 뒤 뜬 안내의 [다시 시도] 처럼 **나중에** 그 거래를 다시 보는 자리가, 그 사이 같은 거래를 또 저장하거나
 * 지웠는지 알려고 읽는다(더치페이 따라 바꾸기 — QA 승인 9 후속). 거래 하나를 받아 오는 API 가 없어 쓰는 곳(expenseApi)이
 * 남긴다. 다른 기기에서 한 쓰기는 모른다.
 */
export type ExpenseLatestWrite =
  { kind: "saved"; amount: number } | { kind: "deleted" } | { kind: "unknown" };

const latest = new Map<number, ExpenseLatestWrite>();
const writes = runningById();

/** 거래를 쓰는 요청(저장 · 고쳐 쓰기 · 지우기)을 한다 — 끝날 때까지 `expenseWritesSettled` 가 기다린다 */
export function whileWritingExpenses<T>(
  rowIds: readonly number[],
  write: () => Promise<T>,
): Promise<T> {
  return writes.run(rowIds, async () => {
    try {
      return await write();
    } catch (error) {
      if (isWriteUnconfirmed(error))
        for (const id of rowIds) latest.set(id, { kind: "unknown" });
      throw error;
    }
  });
}

/** 도는 쓰기가 있으면 모두 끝날 때까지 기다린다 — 그 뒤 `latestExpenseWrite` 가 지금 상태다 */
export const expenseWritesSettled = writes.settled;
export const isWritingExpense = writes.has;

/** 저장(수정 · 고쳐 쓰기로 생긴 새 거래 · 새로 만들기)한 뒤의 금액 */
export function noteExpenseSaved(rowId: number, amount: number) {
  latest.set(rowId, { kind: "saved", amount });
}

/** 지운 거래(고쳐 쓰기로 사라진 옛 거래 포함) */
export function noteExpensesDeleted(rowIds: readonly number[]) {
  for (const id of rowIds) latest.set(id, { kind: "deleted" });
}

/** 마지막 쓰기 — 이 화면에서 쓴 적이 없으면 undefined */
export function latestExpenseWrite(
  rowId: number,
): ExpenseLatestWrite | undefined {
  return latest.get(rowId);
}

/** 도는 쓰기가 끝난 뒤 보아 이미 지운 거래인가 — 나중에 눌린 [다시 시도] 가 없는 거래로 요청하지 않게 먼저 묻는다 */
export async function isExpenseGone(rowId: number): Promise<boolean> {
  await expenseWritesSettled(rowId);
  return latest.get(rowId)?.kind === "deleted";
}

/** 아직 지우지 않은 것만 — 여러 건을 다시 시도할 때 이미 지운 거래가 섞이면 서버가 전부 거절한다 */
export async function remainingExpenses(
  rowIds: readonly number[],
): Promise<number[]> {
  const gone = await Promise.all(rowIds.map(isExpenseGone));
  return rowIds.filter((_, i) => !gone[i]);
}
