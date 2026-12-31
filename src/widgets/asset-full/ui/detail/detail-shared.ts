import { assetTypeLabel, type Asset } from "@/entities/asset";
import type { Expense } from "@/entities/expense";
import type { AssetTransfer } from "@/entities/asset";
import { joinMeta } from "@/shared/ds/i18n";

export type AssetGroup = "account" | "card" | "invest";

export const groupOf = (asset: Asset): AssetGroup => {
  if (asset.assetType === "CREDIT_CARD" || asset.assetType === "CHECK_CARD")
    return "card";
  if (asset.assetType === "INVESTMENT") return "invest";
  return "account";
};

export function currentYearMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** 자산 상세의 한 행. 이체는 지출/수입이 아니라 자산 간 이동이라 별도 종류로 둔다. */
export type AssetLedgerItem =
  | { kind: "expense"; at: string; expense: Expense }
  | { kind: "transfer"; at: string; transfer: AssetTransfer };

/** 머리 설명 글 — 투자 "{종류} · 보유 {n}종목 · {메모}", 그 밖 "{기관} · {종류} · {메모}"(지금 글 그대로, I-17 45) */
export function describeAsset(
  asset: Asset,
  t: (key: string, opts?: Record<string, unknown>) => string,
  heldCount: number,
): string {
  const kind = assetTypeLabel(asset.assetType, asset.balance);
  const parts =
    groupOf(asset) === "invest"
      ? [kind, t("holdings.countLabel", { count: heldCount }), asset.memo]
      : [asset.institution, kind, asset.memo];
  return joinMeta(parts);
}

/** 잔액 추이 차트 높이 — 폰 140 · 데스크톱 180. 상세를 기다리는 스켈레톤의 차트 자리도 같은 값이다 */
export const trendHeight = (desk: boolean): number => (desk ? 180 : 140);
