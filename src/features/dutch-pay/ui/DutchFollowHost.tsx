import { useState, type ReactNode } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { expenseWritesSettled } from "@/entities/expense";
import { invalidateFor } from "@/shared/config";
import { useConfirmFail } from "@/shared/lib/confirm-fail";
import { KRW, isEn } from "@/shared/lib/groo/format";
import { wonPre } from "@/shared/lib/groo/hide-amounts-core";
import {
  kindOfExpense,
  type HideKind,
} from "@/shared/lib/groo/hide-amounts-cards";
import { MaskAmount } from "@/shared/lib/groo/hide-amounts";
import { ConfirmDialog } from "@/shared/ui/groo/dialogs";
import { dutchPayApi } from "../api/dutchPayApi";
import {
  closeDutchFollow,
  dutchTotalChanges,
  isAmountSuperseded,
  paidOthersCount,
  useDutchFollowAsk,
  type DutchFollowAsk,
} from "../model/dutch-follow";

/**
 * "더치페이도 바꿀까요?" — 거래 금액을 고쳐 저장한 뒤의 확인창(사용자 결정 5). 셸에 하나만 둔다.
 *
 * [그대로 두기](neutralWeak) · [바꾸기](neutralSolid) — 지우는 일이 아니라 critical 이 아니다. Esc · 뒤로 가기는 그대로 두기다.
 * 바꾸기가 실패하면 확인창을 닫고 스낵바 + [다시 시도]로 알린다 — 거래는 이미 저장됐다.
 */
export function DutchFollowHost() {
  const ask = useDutchFollowAsk();
  if (!ask) return null;
  // 새로 물을 때마다 부품을 새로 쌓는다 — 앞 물음의 진행 표시가 남지 않게
  return <DutchFollowDialog key={ask.turn} ask={ask} />;
}

/** 문장 속 금액 — 거래 상세와 같은 카드 · 종류로 가린다(Trans 가 글을 children 으로 넣는다) */
function Amt({ kind, children }: { kind: HideKind; children?: ReactNode }) {
  return (
    <MaskAmount card="ledger.txDetail" kind={kind}>
      {children}
    </MaskAmount>
  );
}

function DutchFollowDialog({ ask }: { ask: DutchFollowAsk }) {
  const { t } = useTranslation("dutchPay");
  const confirmFail = useConfirmFail();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);

  const kind = kindOfExpense(ask.expenseType);
  const won = (n: number) => `${wonPre()}${KRW(n)}${isEn() ? "" : "원"}`;
  const one = ask.targets.length === 1 ? ask.targets[0] : null;
  const paid = paidOthersCount(ask.targets);

  const body = one ? (
    <Trans
      t={t}
      i18nKey="follow.bodyOne"
      values={{
        name: one.title,
        from: won(one.totalAmount),
        to: won(ask.to),
      }}
      components={{
        from: <Amt kind={kind} />,
        to: <Amt kind={kind} />,
      }}
    />
  ) : (
    <Trans
      t={t}
      i18nKey="follow.bodyMany"
      values={{ count: ask.targets.length, to: won(ask.to) }}
      components={{ to: <Amt kind={kind} /> }}
    />
  );

  const request = async () => {
    // 실패 안내의 [다시 시도]로 나중에 불릴 수도 있다 — 그 사이 거래 금액이 바뀌었으면 옛 금액을 보내지 않는다
    await expenseWritesSettled(ask.expenseRowId);
    if (isAmountSuperseded(ask.expenseRowId, ask.to)) return;
    await dutchTotalChanges.run([ask.expenseRowId], () =>
      dutchPayApi.retotalBySourceExpense(
        { sourceExpenseRowId: ask.expenseRowId, totalAmount: ask.to },
        { silent: true },
      ),
    );
    await invalidateFor(queryClient, "dutch-pay", { wait: true });
  };
  const run = async () => {
    setBusy(true);
    try {
      await request();
      closeDutchFollow();
    } catch (error) {
      // 확인창을 닫고 스낵바 + [다시 시도](묻지 않고 바로) — 거래는 이미 저장됐다
      closeDutchFollow();
      confirmFail({ error, message: t("follow.failed"), retry: request });
    }
  };

  return (
    <ConfirmDialog
      title={t("follow.title")}
      message={
        <>
          {body}
          {paid > 0 && <> {t("follow.paidNote", { count: paid })}</>}
        </>
      }
      cancelLabel={t("follow.keep")}
      confirmLabel={t("follow.update")}
      loading={busy}
      onCancel={() => {
        if (!busy) closeDutchFollow();
      }}
      onConfirm={() => void run()}
    />
  );
}
