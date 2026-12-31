import type { TFunction } from "i18next";

/** 서버가 준 오류 코드 — 글은 쓰지 않는다 */
export const errorCodeOf = (error: unknown): unknown =>
  (error as { response?: { data?: { code?: unknown } } } | null)?.response?.data
    ?.code;

/** 자산 저장이 거절된 까닭 — 폼 없이도 뜻이 통하는 것만. AST_037 카드는 원화만 · AST_036 외화 자산은 환율 필수 */
export function assetSaveReason(
  t: TFunction<"asset">,
  error: unknown,
): string | undefined {
  const code = errorCodeOf(error);
  if (code === "AST_037") return t("editDialog.saveCardForeign");
  if (code === "AST_036") return t("editDialog.saveRateRequired");
  return undefined;
}
