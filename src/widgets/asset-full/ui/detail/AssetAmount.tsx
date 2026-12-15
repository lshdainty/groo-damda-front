import { PriceStaleCallout } from "@/features/stock/ui/phone/price-fail-band";
import { useTranslation } from "react-i18next";
import { Delta } from "@/shared/ds/card";
import { List } from "@/shared/ds/list";
import { KvRow } from "./KvRow";
import {
  KRW,
  MINUS,
  formatChangeRate,
  plusOf,
  joinSign,
  joinWonSign,
} from "@/shared/lib/groo/format";
import { won } from "@/shared/lib/groo/money-text";
import { BigAmount } from "@/shared/ui/groo/band-parts";
import { withCommaBreaks } from "@/shared/ds/i18n";
import {
  FX_CASH_LABEL_KEY,
  formatFxAmount,
  type Asset,
  type FxCashCurrency,
} from "@/entities/asset";
import {
  formatAssetAmount,
  isForeignCurrency,
} from "@/shared/lib/groo/currency";
import { dsLocale } from "@/shared/ds/i18n";
import { useAssetMask } from "../../lib/asset-groups";
import type { AssetDetailModel } from "./use-asset-detail";

/**
 * 금액 블록(신용카드 밖, I-17 45) — 라벨 R10(t3 · 500 · subtle) + 금액 R13(t9 · 700 · 고정폭 · 원까지 · 빼기 U+2212).
 * 투자는 아래에 List 키-값 줄(예수금 · 외화 예수금 · 평가금액 — 예수금이나 외화 예수금이 있을 때만)과 등락 Delta 를 더한다.
 * 외화 예수금의 원화 평가는 서버 holdingBalance 안에 들어 있어(2-C) 평가금액 줄은 그 몫을 뺀 종목 평가다 — 세 줄을 더하면 큰 금액이다.
 * 이 자산만 가렸으면 금액을 전부 가린다(화면 묶음 가림 `asset.detail` 과 합집합).
 * 큰 금액은 늘 원화 합계다(I-13 길 A). 외화 자산의 예수금 · 잔액은 자산 통화("$100.00")로 쓰고 아래에 작게 "약 130,000원".
 */
export function AssetAmount({
  asset,
  model,
}: {
  asset: Asset;
  model: AssetDetailModel;
}) {
  const { t } = useTranslation("asset");
  const m = useAssetMask("asset.detail", asset.isAmountHidden === "Y");
  const { isCard, isInv, isCheckLinked, heroAmount, investVal } = model;
  const foreign = isForeignCurrency(asset.currency);
  const foreignText = (n: number) =>
    joinSign(n < 0 ? MINUS : "") +
    formatAssetAmount(Math.abs(n), asset.currency, dsLocale());
  // 외화 예수금 줄 — 한 통화면 그 통화 금액 + 약 원화, 여럿이면(아직 USD 하나뿐) 원화 합계만
  const fxLines = asset.fxCash ?? [];
  const fxOnly = fxLines.length === 1 ? fxLines[0] : null;
  const showFx = isInv && fxLines.length > 0;
  const label = isCheckLinked
    ? t("assetDetail.valueCheckCard")
    : isCard
      ? t("assetDetail.valueCard")
      : isInv
        ? t("assetDetail.seriesValuation")
        : t("assetDetail.seriesBalance");
  return (
    <section
      data-slot="asset-detail-amount"
      aria-label={label}
      className="px-global-gutter pt-x3"
    >
      {model.investPriceFailed && (
        // 섹션 첫 줄 — 평가액이 DB 잔액 · 옛 시세다. 숫자를 읽기 전에 알린다(단계 4)
        <PriceStaleCallout
          band={false}
          shows={model.investPriceFailShows ?? "lastPrice"}
          retrying={model.pricesRetrying}
          onRetry={model.retryPrices}
          className="pb-x3"
        />
      )}
      <p className="m-0 text-t3 font-medium text-fg-neutral-subtle">{label}</p>
      <BigAmount
        className="mt-x1"
        value={m(
          joinWonSign(heroAmount < 0 ? MINUS : "") + won(Math.abs(heroAmount)),
        )}
      />
      {foreign && !isInv && !isCard && (
        // 외화 계좌의 자산 통화 잔액 — 큰 금액(원화 합계) 아래 작게
        <p className="m-0 mt-x0_5 text-t3 font-medium tabular-nums text-fg-neutral-subtle">
          {withCommaBreaks(m(foreignText(asset.cashBalance ?? asset.balance)))}
        </p>
      )}
      {isInv && (
        <div className="-mx-global-gutter mt-x1">
          {(model.investCash !== 0 || showFx) && (
            <List aria-label={label}>
              <KvRow
                label={t("holdings.cashBalance")}
                value={
                  foreign ? (
                    <>
                      <span className="block">
                        {withCommaBreaks(m(foreignText(model.investCash)))}
                      </span>
                      <span className="block text-t3 text-fg-neutral-subtle">
                        {withCommaBreaks(
                          m(
                            t("fx.approxKrw", {
                              amount:
                                joinWonSign(
                                  model.investCashKrw < 0 ? MINUS : "",
                                ) + won(Math.abs(model.investCashKrw)),
                            }),
                          ),
                        )}
                      </span>
                    </>
                  ) : (
                    withCommaBreaks(m(won(model.investCash)))
                  )
                }
              />
              {showFx && (
                <KvRow
                  label={
                    fxOnly
                      ? t(
                          FX_CASH_LABEL_KEY[
                            fxOnly.currency as FxCashCurrency
                          ] ?? "fxCash.sectionTitle",
                        )
                      : t("fxCash.sectionTitle")
                  }
                  value={
                    fxOnly ? (
                      <>
                        <span className="block">
                          {withCommaBreaks(
                            m(formatFxAmount(fxOnly.amount, fxOnly.currency)),
                          )}
                        </span>
                        <span className="block text-t3 text-fg-neutral-subtle">
                          {withCommaBreaks(
                            m(
                              t("fx.approxKrw", {
                                amount: won(model.investFx),
                              }),
                            ),
                          )}
                        </span>
                      </>
                    ) : (
                      withCommaBreaks(m(won(model.investFx)))
                    )
                  }
                />
              )}
              <KvRow
                label={t("holdings.holdingBalance")}
                value={withCommaBreaks(m(won(model.investStock)))}
              />
            </List>
          )}
          {investVal?.changePct != null && (
            <div className="px-global-gutter pt-x1">
              <Delta
                direction={investVal.changePct >= 0 ? "up" : "down"}
                value={m(
                  `${formatChangeRate(investVal.changePct, { sign: "none" })}${
                    investVal.changeAmt != null
                      ? ` · ${t("holdings.todayChange", {
                          sign: plusOf(investVal.changeAmt),
                          amount: KRW(Math.abs(investVal.changeAmt)),
                        })}`
                      : ""
                  }`,
                )}
                className="text-t4"
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
