/**
 * 반복 다시 켜기가 막히는 까닭 — 지운 계좌를 쓰는 반복은 서버가 400(EXP_052)으로 거절한다(백 #480). 다시 해도 같은 400 이라
 * [다시 시도] 는 소용없다 — 화면은 해결법(수정에서 계좌 다시 고르기)을 알린다. 글은 서버 글이 아니라 번역표의 같은 문장이다
 * (snackbar.md "서버가 보낸 글을 쓰지 않습니다"). 앱 `recurring_actions.dart` 의 `kRecurringDeletedAssetCode` 와 같다.
 */
export const RECURRING_DELETED_ASSET = "EXP_052";

/** 오류가 EXP_052(지운 계좌를 쓰는 반복)인가 — 글이 아니라 코드로 가른다 */
export function isRecurringDeletedAssetError(error: unknown): boolean {
  const data = (error as { response?: { data?: { code?: unknown } } } | null)
    ?.response?.data;
  return data?.code === RECURRING_DELETED_ASSET;
}
