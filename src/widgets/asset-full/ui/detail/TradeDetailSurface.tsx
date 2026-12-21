import { useId } from "react";
import { useTranslation } from "react-i18next";
import {
  BottomSheet,
  BottomSheetBody,
  BottomSheetContent,
  BottomSheetFooter,
} from "@/shared/ds/bottom-sheet";
import { Button } from "@/shared/ds/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
} from "@/shared/ds/dialog";
import { List } from "@/shared/ds/list";
import { useWideSurface } from "@/shared/ds/overlay";
import { money, plusOf } from "@/shared/lib/groo/format";
import { useTradeLabel } from "./trade-label";
import {
  FX_CASH_LABEL_KEY,
  formatFxAmount,
  formatFxRate,
  qtyNumber,
  type AssetTrade,
  type FxCashCurrency,
} from "@/entities/asset";
import { tradeDateLabel } from "../../lib/trade-date-label";
import { KvRow } from "./KvRow";
import { joinMeta } from "@/shared/ds/i18n";

/**
 * 거래 기록 상세(I-17 50 · 10-25 줄 끝 ⋮ 원칙) — 줄을 누르면 들어간다: 종류 · 종목 · 수량 · 단가 · 금액 · 일시 키-값 줄(조회).
 * 동작은 들어간 화면 바닥 왼쪽 [거래 취소] ghost critical 하나 → 확인창. 1280 미만 Bottom Sheet(최대 480) · 이상 Dialog 480 — 조회라
 * 바깥 · 끌어내림 · Esc 로 닫힌다(21-1 상세 표면과 같은 규칙). `mask` 는 금액 가림.
 */
export function TradeDetailSurface({
  trade,
  mask,
  onClose,
  onCancelTrade,
}: {
  trade: AssetTrade;
  mask: (text: string) => string;
  onClose: () => void;
  onCancelTrade: () => void;
}) {
  const { t } = useTranslation("asset");
  const wide = useWideSurface();
  const label = useTradeLabel(trade);
  // 값 줄 목록의 이름은 표면 제목 — 같은 글을 aria-label 로 두 번 두지 않는다(list.md ARIA)
  const titleId = useId();
  const qty = qtyNumber(trade.quantity) ?? 0;
  const unit = qty > 0 ? Math.round(trade.amount / qty) : null;
  const sell = trade.tradeType === "SELL";
  // 달러 결제(2-C) — 결제 · 달러 금액 · 적용 환율을 더 보인다. 원화 거래대금 · 수수료는 서버가 그 환율로 정한 값이다
  const fx = trade.settlementCurrency ?? null;
  const fxText = (v: AssetTrade["fxAmount"], krw: number) =>
    joinMeta([formatFxAmount(v, fx ?? "USD"), money(krw)]);
  const body = (
    <List aria-labelledby={titleId}>
      <KvRow
        label={t("trade.kind")}
        value={sell ? t("trade.sell") : t("trade.buy")}
      />
      {/* 이름과 다른 종목 코드는 값 아래 작게(1-A) — 앱 거래 상세와 같은 자리 */}
      <KvRow label={t("trade.holding")} value={label.name} sub={label.code} />
      <KvRow label={t("trade.quantity")} value={label.qty} />
      <KvRow
        label={t("trade.unitPrice")}
        value={unit != null ? mask(money(unit)) : null}
      />
      {fx && (
        <KvRow
          label={t("trade.settledWith")}
          value={t(
            FX_CASH_LABEL_KEY[fx as FxCashCurrency] ?? "fxCash.sectionTitle",
          )}
        />
      )}
      <KvRow
        label={t("trade.amountLabel")}
        value={mask(
          fx ? fxText(trade.fxAmount, trade.amount) : money(trade.amount),
        )}
      />
      <KvRow
        label={t("trade.feeLabel")}
        value={
          trade.fee > 0
            ? mask(fx ? fxText(trade.fxFee, trade.fee) : money(trade.fee))
            : null
        }
      />
      {fx && trade.fxRate != null && (
        <KvRow
          label={t("form.exchangeRate")}
          value={formatFxRate(trade.fxRate)}
        />
      )}
      <KvRow
        label={t("trade.realizedPreview")}
        value={
          sell && trade.realizedPl != null && trade.realizedPl !== 0
            ? mask(
                `${plusOf(trade.realizedPl)}${money(Math.abs(trade.realizedPl))}`,
              )
            : null
        }
      />
      <KvRow label={t("trade.date")} value={tradeDateLabel(trade.tradeDate)} />
    </List>
  );
  // 바닥 왼쪽 ghost + critical(button.md 모달 footer). flush 는 ghostColor 를 덮어 빨강이 사라지므로 쓰지 않는다.
  // 주 버튼이 없는 조회 시트라 [삭제] 하나만 왼쪽에 글자만큼 선다(bottom-sheet.md "닫기 버튼과 바닥 버튼" · 코드 — data-fit)
  const cancel = (
    <Button
      type="button"
      variant="ghost"
      ghostColor="critical"
      data-fit="content"
      className={wide ? "mr-auto" : undefined}
      onClick={onCancelTrade}
    >
      {t("trade.deleteAction")}
    </Button>
  );
  if (wide)
    return (
      <Dialog open onOpenChange={(next) => !next && onClose()}>
        <DialogContent
          title={<span id={titleId}>{t("trade.detailTitle")}</span>}
        >
          <DialogBody>
            <div className="-mx-x6">{body}</div>
          </DialogBody>
          <DialogFooter>{cancel}</DialogFooter>
        </DialogContent>
      </Dialog>
    );
  return (
    <BottomSheet open onOpenChange={(next) => !next && onClose()}>
      <BottomSheetContent
        title={<span id={titleId}>{t("trade.detailTitle")}</span>}
      >
        <BottomSheetBody>
          <div className="-mx-x6">{body}</div>
        </BottomSheetBody>
        <BottomSheetFooter>{cancel}</BottomSheetFooter>
      </BottomSheetContent>
    </BottomSheet>
  );
}
