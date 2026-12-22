import { loadFailure, type RetryableQuery } from "@/shared/api";
import type { ReactNode, RefObject } from "react";
import { FunnelX, ReceiptText } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card, CardAction, CardHeader, CardTitle } from "@/shared/ds/card";
import { ListHeader } from "@/shared/ds/list";
import { ResultSection } from "@/shared/ds/result-section";
import { META_SEPARATOR, useDsText, withJoiners } from "@/shared/ds/i18n";
import { Skeleton } from "@/shared/ds/skeleton";
import { cn } from "@/shared/lib/cn";
import { List, ListItem } from "@/shared/ds/list";
import {
  KRW,
  amountToneClass,
  formatDay,
  minusOf,
  plusOf,
} from "@/shared/lib/groo/format";
import { MaskAmount, WonUnit } from "@/shared/lib/groo/hide-amounts";
import { wonPre } from "@/shared/lib/groo/hide-amounts-core";
import { ExpenseRow, isExpenseDeletable } from "@/entities/expense";
import { TransferRow } from "@/entities/asset";
import type { Expense } from "@/entities/expense";
import type { AssetTransfer } from "@/entities/asset";
import { ledgerKey, type LedgerItem } from "@/pages/expense/model/ledger-data";

const NONE_SELECTED: ReadonlySet<number> = new Set();

/** 날짜 묶음 머리 — "10월 22일 (목)" + 6 + "오늘" · "어제". 그날 합계는 두지 않는다(①C) */
function DayHeader({ day, rel }: { day: string; rel: string | null }) {
  const { md, dow } = formatDay(day);
  return (
    <ListHeader as="h3" variant="mediumWeak">
      <span>
        {md} ({dow}){rel && <i className="ml-x1_5 not-italic">{rel}</i>}
      </span>
    </ListHeader>
  );
}

/** 요약 금액 하나의 자리 — 글 줄(t3) 안에 놓이는 값 조각 Skeleton(skeleton.md "값 조각") */
function SummaryValueSkeleton() {
  return (
    <Skeleton
      data-slot="list-summary-skeleton"
      text="t3"
      className="inline-block w-x16 align-middle"
    />
  );
}

/** 불러오는 동안 — 카드 틀 · 머리 제목은 그리고 줄 자리만 Skeleton */
function RowsSkeleton({ rows }: { rows: number }) {
  return (
    <div aria-busy="true">
      <div className="px-x6 py-x2">
        <Skeleton text="t4" className="w-x16" />
      </div>
      <List aria-hidden>
        {Array.from({ length: rows }, (_, i) => (
          <ListItem
            key={i}
            align="top"
            prefix={<Skeleton radius="12" className="size-x10" />}
            title={<Skeleton text="t5" className="w-[160px] max-w-full" />}
            detail={<Skeleton text="t3" className="w-[96px] max-w-full" />}
            suffix={<Skeleton text="t5" className="w-x16" />}
          />
        ))}
      </List>
    </div>
  );
}

/**
 * 목록 카드 (짝 2 — I-07 31) — 머리 한 줄: 제목 "거래 {n}건" + 요약 "지출 −…원 · 수입 +…원" + 오른쪽 글 버튼 [고르기]/[완료].
 * 날짜 묶음 머리는 List Header(합계 없음), 줄은 공용 거래 줄 · 이체 줄. 밀기 · ⋮ 는 두지 않는다 — 수정 · 삭제는 상세에서.
 * 불러오는 중 · 비어 있음 · 실패는 카드 안 Result Section medium. 고르기 모드에서는 줄 앞에 체크 24, 줄을 눌러도 상세가 열리지 않는다.
 * 요약의 두 금액은 그 달 요약(`summaryLoading`)을 기다리는 동안 금액 자리만 Skeleton 이다 — 달을 옮길 때 목록이 요약보다 먼저 오면
 * "지출 0원 · 수입 0원" 이 잠깐 보였다(디자인시스템 판정 2026-12-07 "받는 동안에도 0원을 쓰지 않음"). Skeleton 이 시간표를 따른다 —
 * 0 ~ 1초는 빈 자리(자리 크기 유지), 1초부터 스켈레톤
 */
export function ListCard({
  groups,
  count,
  out,
  inn,
  loading,
  summaryLoading = false,
  failed,
  query,
  filtered,
  monthLabel,
  today,
  focusTxId,
  focusRef,
  selecting = false,
  onToggleSelecting,
  actionRef,
  selected = NONE_SELECTED,
  onSelect,
  onOpenExpense,
  onOpenTransfer,
  currencyOf,
  bulkBar,
  children,
}: {
  groups: [string, LedgerItem[]][];
  /** 목록에 보이는 줄 수(거래 + 이체) */
  count: number;
  out: number;
  inn: number;
  loading: boolean;
  /** 요약 금액(`out` · `inn`)이 아직 없다 — 서버 월 요약을 받는 중(필터가 걸리면 거른 목록으로 세므로 기다리지 않는다) */
  summaryLoading?: boolean;
  failed: boolean;
  /** 목록 질의 — 실패 자리의 [다시 시도] 와 다시 받는 동안 버튼 로딩을 스스로 만든다 */
  query: RetryableQuery | readonly RetryableQuery[];
  filtered: boolean;
  monthLabel: string;
  today: string;
  focusTxId: number | null;
  focusRef: RefObject<HTMLDivElement | null>;
  /** 고르기 모드 — 없으면 [고르기] 단추도 두지 않는다 */
  selecting?: boolean;
  onToggleSelecting?: () => void;
  /** [고르기] · [완료] 단추 — 일괄 작업 바가 사라진 뒤 초점이 돌아가는 자리 */
  actionRef?: RefObject<HTMLElement | null>;
  selected?: ReadonlySet<number>;
  onSelect?: (rowId: number, on: boolean) => void;
  onOpenExpense: (e: Expense) => void;
  onOpenTransfer: (t: AssetTransfer) => void;
  /**
   * 이체 줄은 보내는 · 받는 계좌 통화로 찍는다(I-13) — 몸통(ExpenseDesktop)이 처음부터 읽는 것을 받는다. 이 카드가 따로 읽으면
   * 첫 진입 스켈레톤이 걷힐 때 새 관찰자가 붙어, 값 없이 실패한 계좌 목록을 다시 받는다(오프라인이면 약 3초 더 — QA 2026-12-06)
   */
  currencyOf: (assetRowId: number) => string | null;
  bulkBar?: ReactNode;
  children?: ReactNode;
}) {
  const { t } = useTranslation("expense");
  const dsT = useDsText();
  const yest = new Date();
  yest.setDate(yest.getDate() - 1);
  const yesterday = `${yest.getFullYear()}-${String(yest.getMonth() + 1).padStart(2, "0")}-${String(yest.getDate()).padStart(2, "0")}`;
  const relOf = (d: string) =>
    d === today ? t("txm.today") : d === yesterday ? t("txm.yesterday") : null;

  const listFailure = loadFailure(query);
  let body: ReactNode;
  if (failed) {
    body = (
      <ResultSection
        size="medium"
        kind="failure"
        title={t("txm.loadFailed")}
        description={t("txm.loadFailedDesc")}
        primaryAction={{
          label: dsT("common.retry"),
          onClick: listFailure.retry,
          loading: listFailure.retrying,
        }}
      />
    );
  } else if (loading) {
    body = (
      <>
        <RowsSkeleton rows={3} />
        <RowsSkeleton rows={2} />
      </>
    );
  } else if (groups.length === 0) {
    body = filtered ? (
      <ResultSection
        size="medium"
        icon={<FunnelX />}
        title={t("txm.emptyFiltered")}
        description={t("txm.emptyFilteredDesc")}
      />
    ) : (
      <ResultSection
        size="medium"
        icon={<ReceiptText />}
        title={t("txm.emptyMonth", { month: monthLabel })}
        description={t("txm.emptyMonthDesc")}
      />
    );
  } else {
    body = groups.map(([d, items]) => (
      <div
        key={d}
        data-day-group={d}
        className="mt-x3 scroll-mt-x5 first:mt-x1"
      >
        <DayHeader day={d} rel={relOf(d)} />
        {items.map((item) => {
          const isFocus =
            item.kind === "expense" && focusTxId === item.expense.rowId;
          return (
            <div key={ledgerKey(item)} ref={isFocus ? focusRef : undefined}>
              {item.kind === "expense" ? (
                <ExpenseRow
                  gutter
                  highlighted={isFocus}
                  expense={item.expense}
                  onClick={selecting ? undefined : onOpenExpense}
                  select={
                    !selecting
                      ? undefined
                      : !isExpenseDeletable(item.expense)
                        ? "space"
                        : {
                            checked: selected.has(item.expense.rowId),
                            onCheckedChange: (on) =>
                              onSelect?.(item.expense.rowId, on),
                          }
                  }
                />
              ) : (
                <TransferRow
                  gutter
                  transfer={item.transfer}
                  currencyOf={currencyOf}
                  onClick={selecting ? undefined : onOpenTransfer}
                  selectSpace={selecting}
                />
              )}
            </div>
          );
        })}
      </div>
    ));
  }

  return (
    <Card body="list" data-slot="expense-list-card">
      <CardHeader>
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-x3 gap-y-x0_5">
          <CardTitle>
            {/* 불러오는 중이거나 실패하면 건수를 내지 않는다 — 성공한 쪽만 센 숫자가 전체처럼 보인다 */}
            {loading || failed ? t("list.title") : t("list.count", { count })}
          </CardTitle>
          {!loading && !failed && (
            <span className="text-t3 text-fg-neutral-subtle">
              {t("expense")}{" "}
              {summaryLoading ? (
                <SummaryValueSkeleton />
              ) : (
                <b className="num whitespace-nowrap font-bold text-fg-neutral">
                  <MaskAmount card="ledger.txList" kind="expense">
                    {withJoiners(
                      `${minusOf(out)}${wonPre()}${KRW(Math.abs(out))}`,
                    )}
                  </MaskAmount>
                  <WonUnit card="ledger.txList" kind="expense" />
                </b>
              )}
              {META_SEPARATOR}
              {t("income")}{" "}
              {summaryLoading ? (
                <SummaryValueSkeleton />
              ) : (
                <b
                  className={cn(
                    "num whitespace-nowrap font-bold",
                    amountToneClass("income", inn),
                  )}
                >
                  <MaskAmount card="ledger.txList" kind="income">
                    {withJoiners(`${plusOf(inn)}${wonPre()}${KRW(inn)}`)}
                  </MaskAmount>
                  <WonUnit card="ledger.txList" kind="income" />
                </b>
              )}
            </span>
          )}
        </div>
        {onToggleSelecting && !loading && !failed && groups.length > 0 && (
          <CardAction ref={actionRef} onClick={onToggleSelecting}>
            {selecting ? t("list.selectDone") : t("list.select")}
          </CardAction>
        )}
      </CardHeader>
      {bulkBar}
      <div data-row-list>{body}</div>
      {children}
    </Card>
  );
}
