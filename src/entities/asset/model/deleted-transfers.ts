import { runningById } from "@/shared/lib/running-by-id";

/** 이 화면에서 지운 이체 — 거래는 entities/expense 의 latest-write.ts 가 맡는다. 다른 기기에서 지운 것은 모른다 */
const deleted = new Set<number>();
const deleting = runningById();

/** 이체를 지우는 요청을 한다 — 성공하면 지운 것으로 남긴다 */
export function whileDeletingTransfer(
  rowId: number,
  request: () => Promise<void>,
): Promise<void> {
  return deleting.run([rowId], async () => {
    await request();
    deleted.add(rowId);
  });
}

/** 도는 지우기가 끝난 뒤 보아 이미 지운 이체인가 — 나중에 눌린 [다시 시도] 가 없는 이체로 요청하지 않게 먼저 묻는다 */
export async function isTransferGone(rowId: number): Promise<boolean> {
  await deleting.settled(rowId);
  return deleted.has(rowId);
}
