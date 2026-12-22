import { useTranslation } from "react-i18next";
import { ResponsiveDialog, ResponsiveDialogContent } from "@/shared/ds/dialog";
import type { Asset, AssetHolding, TradeType } from "@/entities/asset";
import { AssetTradeStep } from "./AssetTradeStep";

/**
 * 매매 폼 단계(AssetTradeStep)만 입력 폼 표면에 띄운다 — 폼 자체(머리 글 · 저장 본문 · 실패 Callout)를 보는 시험용.
 * 제품에서는 보유 상세(HoldingDetailDialog) 표면 안 다음 단계로만 열린다 — 그 길(상세 → 폼 → ← 상세)은
 * HoldingDetailDialog.test 가 본다.
 */
export function TradeStepHost({
  asset,
  holding,
  defaultType,
  onClose,
}: {
  asset: Asset;
  holding: AssetHolding;
  defaultType?: TradeType;
  onClose: () => void;
}) {
  const { t } = useTranslation("asset");
  return (
    <ResponsiveDialog open form onOpenChange={(next) => !next && onClose()}>
      <ResponsiveDialogContent title={t("trade.title")}>
        <AssetTradeStep
          asset={asset}
          holding={holding}
          defaultType={defaultType}
          onBack={onClose}
          onDone={onClose}
          onStateChange={() => {}}
        />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
