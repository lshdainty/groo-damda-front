import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useLeaveConfirm } from "@/shared/ds/alert-dialog";
import { Button, ResponsivePair } from "@/shared/ds/button";
import { Delta } from "@/shared/ds/card";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
} from "@/shared/ds/dialog";
import { List } from "@/shared/ds/list";
import { useBackClose, useWideSurface } from "@/shared/ds/overlay";
import type { Asset, AssetHolding, TradeType } from "@/entities/asset";
import { AssetTradeStep } from "../AssetTradeStep";
import { KvRow } from "./KvRow";

/** 보유 상세에 보일 값 — 보유 줄이 이미 셈한 것(평가액 · 등락 · 메타 줄)을 그대로 넘긴다. 줄과 상세가 다른 값을 보이지 않게 */
export interface HoldingDetailSummary {
  /** 종목 이름 — 표면 제목 */
  name: string;
  /** 줄의 메타 줄("3주 · 직접 입력") — 설명 자리에 그대로 */
  detail: string;
  /** 평가액 — 값이 없으면 줄의 자리 표시("—")와 같은 것 */
  value: ReactNode;
  /** 오늘 등락률(%) — 시세를 받는 종목에만. 없으면 "오늘" 줄째 두지 않는다(0% 로 채우지 않는다) */
  changePct: number | null;
  /** 등락률 글(가리기면 가린 글) */
  changeText: string | null;
  /** 수량 — 0 인 종목은 null(줄을 뺀다) */
  qty: string | null;
  /** 매수원가 — 적지 않은 종목은 null(줄을 뺀다) */
  cost: string | null;
}

/**
 * 보유 상세(groo-design #328 bottom-sheet.md "보유 상세 — 바닥 [매도] · [매수]") — 보유 종목 줄을 누르면 뜬다.
 * 1280 미만 Bottom Sheet · 이상 Dialog(Responsive Dialog), 내용은 같다.
 *
 * - 상세(조회): 머리 = 종목 이름 + 줄의 메타 줄 · 닫기. 본문 = 키-값 줄 평가액 · 오늘(시세를 받을 때) · 수량 · 매수원가(값이 없는
 *   줄은 뺀다). 바닥 = [매도] brandSolid 왼쪽 · [매수] criticalSolid 오른쪽, large 반씩 · 사이 8 — 1280 이상 Dialog 에서도 같다
 *   (button.md "예외 — 증권 매매 단추" · Dialog 바닥 "small 을 오른쪽으로" 의 예외).
 * - [매도] · [매수] 는 표면을 닫지 않고 같은 표면 안 다음 단계로 매매 폼을 연다(누른 쪽을 고른 채). 머리 ← · 기기 뒤로 가기 ·
 *   1280 이상 바닥 [취소] 는 상세로 한 단계 뒤, 닫기 원 · `Esc` 는 표면 전체다(bottom-sheet.md "두 단계 시트의 머리 ←").
 * - 상세는 조회라 바깥 · 끌기로 닫히고, 매매 단계는 입력 폼이라 닫히지 않는다. 쓴 값이 있으면 ← · 닫기 전에 먼저 묻고, 저장 중이면
 *   받지 않는다. 초점은 들어가면 새 단계 제목, ← 로 돌아오면 누른 단추.
 */
export function HoldingDetailDialog({
  asset,
  holding,
  summary,
  onClose,
}: {
  asset: Asset;
  holding: AssetHolding;
  summary: HoldingDetailSummary;
  onClose: () => void;
}) {
  const { t } = useTranslation("asset");
  const wide = useWideSurface();
  const titleId = useId();
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [trade, setTrade] = useState<TradeType | null>(null);
  const [step, setStep] = useState({ dirty: false, busy: false });
  // 마지막으로 누른 바닥 단추 — ← 로 돌아오면 그 단추로 초점을 돌린다
  const lastPressed = useRef<TradeType | null>(null);

  const backToDetail = () => {
    setTrade(null);
    setStep({ dirty: false, busy: false });
  };
  const openTrade = (type: TradeType) => {
    lastPressed.current = type;
    setTrade(type);
  };
  // ← · 기기 뒤로 가기 · 1280 이상 [취소] — 쓴 값이 있으면 먼저 "작성한 내용이 사라져요", 저장 중이면 받지 않는다
  const stepLeave = useLeaveConfirm({
    dirty: step.dirty,
    leave: backToDetail,
    contentRef,
    busy: step.busy,
  });
  // 기기 뒤로 가기(1280 미만) — 매매 단계에서는 표면이 아니라 이 단계만 닫는다. 물어서 안 닫았으면 칸을 다시 쌓는다
  useBackClose(!wide && trade != null, (keep) => {
    if (!stepLeave.request()) keep();
  });

  // 단계가 바뀔 때 초점 — 들어가면 새 단계 제목, ← 로 돌아오면 앞 단계에서 누른 단추(누른 단추 · ← 가 사라지며 초점이 표면으로
  // 떨어지지 않게 — 증권 연결 대화상자와 같은 길)
  const prevTrade = useRef(trade);
  useEffect(() => {
    if (prevTrade.current === trade) return;
    prevTrade.current = trade;
    const root = contentRef.current;
    if (!root) return;
    if (trade == null) {
      root
        .querySelector<HTMLElement>(
          `[data-holding-trade="${lastPressed.current}"]`,
        )
        ?.focus({ preventScroll: true });
    } else {
      const title = root.querySelector<HTMLElement>('[data-slot$="-title"]');
      if (title) {
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
      }
    }
  }, [trade]);

  const sell = (
    <Button
      type="button"
      variant="brandSolid"
      size="large"
      data-holding-trade="SELL"
      onClick={() => openTrade("SELL")}
    >
      {t("trade.entrySell")}
    </Button>
  );
  const buy = (
    <Button
      type="button"
      variant="criticalSolid"
      size="large"
      data-holding-trade="BUY"
      onClick={() => openTrade("BUY")}
    >
      {t("trade.entryBuy")}
    </Button>
  );

  return (
    <>
      <ResponsiveDialog
        open
        form={trade != null}
        dirty={trade != null && step.dirty}
        busy={trade != null && step.busy}
        onOpenChange={(next) => !next && onClose()}
      >
        <ResponsiveDialogContent
          ref={contentRef}
          title={
            trade != null ? (
              t("trade.title")
            ) : (
              <span id={titleId}>{summary.name}</span>
            )
          }
          description={trade != null ? undefined : summary.detail}
          onBack={trade != null ? () => void stepLeave.request() : undefined}
        >
          {trade != null ? (
            <AssetTradeStep
              // 누른 쪽마다 새 폼 — 앞서 쓰다 만 값이 다음 매매로 이어지지 않게
              key={trade}
              asset={asset}
              holding={holding}
              defaultType={trade}
              onBack={() => void stepLeave.request()}
              onDone={onClose}
              onStateChange={setStep}
            />
          ) : (
            <>
              <ResponsiveDialogBody>
                <div className="-mx-x6">
                  <List aria-labelledby={titleId}>
                    <KvRow
                      label={t("holdings.detailValuation")}
                      value={summary.value}
                    />
                    {/* 오늘 — 시세를 받는 종목에만 평가액 아래 증감 줄. 직접 입력 종목에는 줄째 두지 않는다 */}
                    {summary.changePct != null &&
                      summary.changeText != null && (
                        <KvRow
                          label={t("holdings.detailToday")}
                          value={
                            <Delta
                              direction={summary.changePct >= 0 ? "up" : "down"}
                              value={summary.changeText}
                            />
                          }
                        />
                      )}
                    <KvRow label={t("trade.quantity")} value={summary.qty} />
                    <KvRow
                      label={t("holdings.totalCost")}
                      value={summary.cost}
                    />
                  </List>
                </div>
              </ResponsiveDialogBody>
              <ResponsiveDialogFooter>
                {wide ? (
                  // Dialog 바닥은 small 을 오른쪽으로 모으지만 증권 매매 단추는 예외 — 시트와 같은 large 반씩 · 사이 8
                  <ResponsivePair className="min-w-0 flex-1">
                    {sell}
                    {buy}
                  </ResponsivePair>
                ) : (
                  <>
                    {sell}
                    {buy}
                  </>
                )}
              </ResponsiveDialogFooter>
            </>
          )}
        </ResponsiveDialogContent>
      </ResponsiveDialog>
      {stepLeave.node}
    </>
  );
}
