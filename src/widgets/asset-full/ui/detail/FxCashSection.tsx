import { useTranslation } from "react-i18next";
import { List, ListItem } from "@/shared/ds/list";
import { withCommaBreaks } from "@/shared/ds/i18n";
import { ListTitle } from "@/shared/ui/groo/band-parts";
import { isEn, money } from "@/shared/lib/groo/format";
import {
  FX_CASH_LABEL_KEY,
  formatFxAmount,
  formatFxRate,
  type Asset,
  type FxCashCurrency,
  type FxCashLine,
} from "@/entities/asset";
import { useAssetMask } from "../../lib/asset-groups";

/**
 * 외화 예수금 한 줄(2-C) — 보유 줄(HoldingRow)과 같은 List 줄: 제목 "달러 예수금" · 설명 "환율 1,385.5" ·
 * 뒤 기둥(오른쪽 맞춤) 금액 "$1,234.56" → 작게 "약 1,710,483원". 종목이 아니라 돈이라 평가손익 · [매수] [매도] 가 없다.
 * 원화는 서버가 1회 반올림한 `krwValue` 를 그대로 쓴다.
 */
export function FxCashRow({ asset, line }: { asset: Asset; line: FxCashLine }) {
  const { t } = useTranslation("asset");
  const m = useAssetMask("asset.detail", asset.isAmountHidden === "Y");
  const title = t(
    FX_CASH_LABEL_KEY[line.currency as FxCashCurrency] ?? "fxCash.sectionTitle",
  );
  return (
    <ListItem
      align="top"
      title={title}
      detail={t("fxCash.rateSub", {
        code: line.currency,
        // 단위는 값에 담는다(ko "1,385.5원" · en "₩1,385.5") — 문장에 단위를 박지 않는 규칙(hide-amounts-mask.test)
        rate: isEn()
          ? `₩${formatFxRate(line.exchangeRate)}`
          : `${formatFxRate(line.exchangeRate)}원`,
      })}
      suffix={
        <span className="flex min-w-0 flex-col items-end gap-x0_5">
          <span className="text-end text-t5 font-bold tabular-nums text-fg-neutral">
            {withCommaBreaks(m(formatFxAmount(line.amount, line.currency)))}
          </span>
          {line.krwValue != null && (
            <span className="text-end text-t3 font-medium tabular-nums text-fg-neutral-subtle">
              {withCommaBreaks(
                m(t("fx.approxKrw", { amount: money(line.krwValue) })),
              )}
            </span>
          )}
        </span>
      }
    />
  );
}

/** 외화 예수금(2-C) — 목록 제목 "외화 예수금" + 통화마다 한 줄. 줄이 없으면 그리지 않는다(추가는 편집 폼에서) */
export function FxCashSection({ asset }: { asset: Asset }) {
  const { t } = useTranslation("asset");
  const lines = asset.fxCash ?? [];
  if (lines.length === 0) return null;
  const titleId = `asset-fx-cash-${asset.rowId}`;
  return (
    <section data-slot="asset-detail-fx-cash" aria-labelledby={titleId}>
      <ListTitle id={titleId}>{t("fxCash.sectionTitle")}</ListTitle>
      <List aria-labelledby={titleId}>
        {lines.map((l, i) => (
          <FxCashRow
            key={l.rowId ?? `${l.currency}-${i}`}
            asset={asset}
            line={l}
          />
        ))}
      </List>
    </section>
  );
}
