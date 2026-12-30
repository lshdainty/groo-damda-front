/**
 * 이 화면에서 마지막으로 한 거래 쓰기 — 저장했으면 그 금액, 지웠으면 지움.
 *
 * 거래를 저장한 뒤 뜬 안내의 [다시 시도] 처럼 **나중에** 그 거래를 다시 보는 자리가, 그 사이 같은 거래를 또 저장하거나
 * 지웠는지 알려고 읽는다(더치페이 따라 바꾸기 — QA 승인 9 후속). 거래 하나를 받아 오는 API 가 없어 쓰는 곳(expenseApi)이
 * 남긴다. 다른 기기에서 한 쓰기는 모른다.
 */
export type ExpenseLatestWrite =
  { deleted: false; amount: number } | { deleted: true };

const latest = new Map<number, ExpenseLatestWrite>();

/** 저장(수정 · 고쳐 쓰기로 생긴 새 거래 · 새로 만들기)한 뒤의 금액 */
export function noteExpenseSaved(rowId: number, amount: number) {
  latest.set(rowId, { deleted: false, amount });
}

/** 지운 거래(고쳐 쓰기로 사라진 옛 거래 포함) */
export function noteExpensesDeleted(rowIds: readonly number[]) {
  for (const id of rowIds) latest.set(id, { deleted: true });
}

/** 마지막 쓰기 — 이 화면에서 쓴 적이 없으면 undefined */
export function latestExpenseWrite(
  rowId: number,
): ExpenseLatestWrite | undefined {
  return latest.get(rowId);
}
