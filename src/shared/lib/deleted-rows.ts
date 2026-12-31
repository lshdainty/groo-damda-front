import { runningById } from "@/shared/lib/running-by-id";

/**
 * 이 화면에서 지운 줄 — 나중에 눌린 [다시 시도] 가 없는 줄로 요청해 거짓 실패 띠를 또 띄우지 않게 먼저 묻는다.
 * 지우는 API 함수가 `whileDeletingRow` 로 감싼다. 번호는 다시 쓰이지 않으므로 지운 표시는 그대로 둔다 — 나간 캘린더만 다시 참여할 수
 * 있어 `restoreRow` 로 되돌린다.
 * 거래는 entities/expense 의 latest-write.ts 가 맡는다. 다른 기기에서 지운 것은 모른다.
 */
export type RowKind =
  | "api-token"
  | "asset"
  | "asset-trade"
  | "asset-transfer"
  | "calendar"
  | "calendar-label"
  | "calendar-member"
  | "card-billing"
  | "dutch-pay"
  | "expense-budget"
  | "expense-category"
  | "expense-template"
  | "memo"
  | "memo-tag"
  | "notification"
  | "recurring-transaction"
  | "saving-goal"
  | "todo"
  | "todo-tag"
  | "watch-group";

export type RowRef = readonly [kind: RowKind, rowId: number];

const keyOf = ([kind, rowId]: RowRef) => `${kind}:${rowId}`;
const deleted = new Set<string>();
const deleting = runningById<string>();

/** 줄을 지우는 요청을 한다 — 성공하면 지운 것으로 남긴다 */
export function whileDeletingRow<T>(
  row: RowRef,
  request: () => Promise<T>,
): Promise<T> {
  const key = keyOf(row);
  return deleting.run([key], async () => {
    const result = await request();
    deleted.add(key);
    return result;
  });
}

/** 지웠던 줄이 다시 생겼다 */
export const restoreRow = (row: RowRef) => void deleted.delete(keyOf(row));

/** 도는 지우기가 끝난 뒤 보아 이미 지운 줄인가 */
export async function isRowGone(row: RowRef): Promise<boolean> {
  const key = keyOf(row);
  await deleting.settled(key);
  return deleted.has(key);
}

export async function isAnyRowGone(rows: readonly RowRef[]): Promise<boolean> {
  return (await Promise.all(rows.map(isRowGone))).includes(true);
}
