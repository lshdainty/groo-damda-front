import { loadFailure } from "@/shared/api";
import { MonthTitle, MonthTitleStatic } from "@/shared/ui/groo/month-title";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
import { FunnelX, Plus, ReceiptText, SlidersHorizontal } from "lucide-react";
import { useDsText, withCommaBreaks, withJoiners } from "@/shared/ds/i18n";
import { ResultSection } from "@/shared/ds/result-section";
import { Skeleton, LoadingRegion } from "@/shared/ds/skeleton";
import { cn } from "@/shared/lib/cn";
import { formatMonthDayDow } from "@/shared/lib/date";
import {
  KRW,
  MINUS,
  formatDay,
  isEn,
  minusOf,
  money,
  plusOf,
} from "@/shared/lib/groo/format";
import {
  INSIGHT_SAME_MAX,
  insightDiffAmount,
} from "@/pages/expense/lib/insight";
import { monthFromQuery } from "@/pages/expense/lib/month-query";
import { useExpenseSwipeActions } from "@/pages/expense/lib/use-expense-swipe-actions";
import { useFirstLoad } from "@/pages/expense/lib/use-first-load";
import {
  dayKeyOf,
  monthWeeks,
  pickWeek,
} from "@/pages/expense/model/month-weeks";
import { MaskAmount, WonUnit } from "@/shared/lib/groo/hide-amounts";
import {
  HIDE_AMOUNTS_MASK,
  HIDE_AMOUNTS_MASK_NARROW,
  useHideAmounts,
  wonPre,
} from "@/shared/lib/groo/hide-amounts-core";
import { useLedgerScroll } from "@/shared/ui/groo/use-ledger-scroll";
import { TransferRow } from "@/entities/asset";
import { useRangeSummary, useExpenseCategories } from "@/features/expense";
import { useAssetCurrencyOf, useAssets } from "@/features/asset";
import type { Expense } from "@/entities/expense";
import { monthPeriodOf } from "@/features/expense/model/filter";
import { countableTx, expenseSum, incomeSum } from "@/entities/expense";
import {
  CALENDAR_CELL_CARDS,
  INSIGHT_CARDS,
} from "@/pages/expense/model/mobile-consts";
import {
  dayKey,
  filterActiveCount,
  groupLedgerByDay,
  ledgerKey,
  monthRange,
  useAssetFilter,
  useExpenseData,
} from "@/pages/expense/model/ledger-data";
import { ExpenseSwipeRow } from "./ExpenseSwipeRow";
import type { ExpenseScreen } from "@/pages/expense/model/expense-screen";
import {
  DayGroupSkeleton,
  FilterChipsRow,
  SummaryRows,
} from "./ExpenseMobileParts";
import {
  LedgerCell,
  LedgerCellAmt,
  LedgerCellMoney,
  LedgerCellNum,
  LedgerCellTip,
  LedgerBar,
  LedgerCalendar,
  LedgerDayDate,
  LedgerDayGroup,
  LedgerDayHead,
  LedgerDayTotals,
  LedgerDivider,
  LedgerDow,
  LedgerExpand,
  LedgerHead,
  LedgerKeep,
  LedgerList,
  LedgerMonthNav,
  LedgerNavBtn,
  LedgerPin,
  LedgerPrevBtn,
  LedgerShell,
  LedgerSub,
  LedgerSumBtn,
  LedgerTotal,
  LedgerWeek,
} from "@/shared/ui/groo/ledger";

function currentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

/** 칸 툴팁 폭의 반(chart 툴팁 최소 128 + 좌우 12 의 반올림) — 달력 양 끝에서 이만큼 들인다 */
const TIP_HALF_WIDTH = 84;

/** 모바일 가계부 — 캘린더 스트립 + 리스트 통합 뷰 (design tx-mobile.jsx SoT, 현대카드 모티브).
 *  탭 전환 없음: 월네비 → 총액+인사이트+[소비 요약] → 접이식 캘린더(일별 합계) → 날짜그룹 리스트. */
const TXM_PAD = (n: number) => String(n).padStart(2, "0");

function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split("-");
  let y = Number(yStr);
  let m = Number(mStr) + delta;
  while (m < 1) {
    y -= 1;
    m += 12;
  }
  while (m > 12) {
    y += 1;
    m -= 12;
  }
  return `${y}-${TXM_PAD(m)}`;
}

/** 월 라벨 — ko "7월" / en "Jul" (디자인 monthnav·prevbtn·empty 문구 공용). */
function txmMonthLabel(monthKey: string): string {
  const [y = 0, m = 1] = monthKey.split("-").map(Number);
  return isEn()
    ? new Date(y, m - 1, 1).toLocaleDateString("en", { month: "short" })
    : `${m}월`;
}

/**
 * 폰 첫 진입 스켈레톤 — 틀(월 이동 · 요일 · 단추)은 그리고 서버 데이터 자리만 스켈레톤이다.
 * 몸통(ExpenseMobile)이 첫 답 전까지 그린다 — `rootRef` 는 몸통의 원장 스크롤 훅이 붙는 자리(스크롤 상자를 처음 그릴 때 찾는다).
 */
export function ExpenseMobileSkeleton({
  month,
  rootRef,
}: {
  month?: string;
  rootRef?: React.Ref<HTMLDivElement>;
}) {
  const { t } = useTranslation("expense");
  const mk = month ?? currentMonthKey();
  const todayStr = dayKeyOf(new Date());
  // 실제 달력과 같은 주 · 같은 칸 — 이 달이면 오늘이 든 주, 아니면 첫 주. 달 밖은 빈 칸, 오는 날은 옅게
  const weeks = monthWeeks(mk);
  const week =
    weeks[
      pickWeek(weeks, todayStr.startsWith(mk) ? todayStr : null, todayStr)
    ] ?? [];
  return (
    <LedgerShell ref={rootRef} aria-busy="true">
      <div className="pt-x2">
        <LedgerMonthNav>
          <MonthTitleStatic month={mk} className="text-t6" />
          <LedgerNavBtn aria-label={t("filter.title")} className="ml-auto">
            <SlidersHorizontal />
          </LedgerNavBtn>
          <LedgerNavBtn aria-label={t("addTransaction")}>
            <Plus />
          </LedgerNavBtn>
        </LedgerMonthNav>
        {/* 금액 자리 스켈레톤도 금액 표지(LedgerTotal) 안에 둔다 — 머리가 그 폭으로 단추 자리를 판정해 실제 금액일 때와 같이 놓인다 */}
        <LedgerHead>
          <div className="min-w-0 flex-auto">
            <LedgerTotal className="num">
              <Skeleton text="t9" className="w-[160px]" />
            </LedgerTotal>
            <Skeleton text="t4" className="mt-x1_5 w-[208px] max-w-full" />
          </div>
          <LedgerSumBtn disabled>{t("txm.spendSummary")}</LedgerSumBtn>
        </LedgerHead>
        <LedgerCalendar>
          <LedgerDow />
          <LedgerWeek>
            {week.map((c, i) =>
              c ? (
                <LedgerCell key={c.ds} empty>
                  <LedgerCellNum
                    dow={i}
                    future={c.ds > todayStr}
                    today={c.ds === todayStr}
                  >
                    {c.d}
                  </LedgerCellNum>
                  <Skeleton text="t1-static" className="w-x8" />
                </LedgerCell>
              ) : (
                <LedgerCell key={`e${i}`} empty />
              ),
            )}
          </LedgerWeek>
          <LedgerExpand aria-label={t("txm.monthCalendar")} disabled />
        </LedgerCalendar>
        <LedgerDivider />
      </div>
      <LedgerList className="-mx-global-gutter">
        <LoadingRegion
          pending
          showSlowText
          className="contents"
          fallback={
            <>
              <DayGroupSkeleton rows={3} />
              <DayGroupSkeleton rows={2} />
            </>
          }
        />
      </LedgerList>
    </LedgerShell>
  );
}

export function ExpenseMobile({
  onAddTx,
  screen,
}: {
  onAddTx: () => void;
  /** 연 것 · 고른 것 — 갈림 밖(ExpensePage)이 들고, 시트 · 대화상자도 거기서 그린다(I-wrap-b1 ε 9) */
  screen: ExpenseScreen;
}) {
  const { t } = useTranslation("expense");
  // 이체 줄은 보내는 · 받는 계좌 통화로 찍는다(I-13)
  const currencyOf = useAssetCurrencyOf();
  const dsT = useDsText();
  const [searchParams, setSearchParams] = useSearchParams();
  // 고른 달은 주소에 — 넓은 화면과 같은 `?month=` 를 읽어 폭이 768 을 넘나들어도 보던 달이 남는다(I-wrap-b1 ε 9).
  // 폰은 달을 옮겨도 기록을 남기지 않는다(replace) — 종전처럼 뒤로 가기는 가계부 앞 화면으로 간다
  const month = monthFromQuery(searchParams.get("month"));
  // 처음 고른 날(오늘)을 정할 때만 쓰는 첫 달
  const [initialMonth] = useState(month);
  const setMonth = (next: string) =>
    setSearchParams(
      (prev) => {
        const n = new URLSearchParams(prev);
        n.set("month", next);
        n.delete("txId");
        return n;
      },
      { replace: true },
    );
  const focusTxId = Number(searchParams.get("txId")) || null;
  const { assetId, asset, clear } = useAssetFilter();
  const { setFilterOpen, filterValue, setFilterValue } = screen;
  // "소비 요약" 과 "월 달력" 은 하나만 펼친다(DESIGN.desk "원장 머리")
  const [expanded, setExpanded] = useState(false);
  const [sumOpen, setSumOpen] = useState(false);
  const toggleSummary = () => {
    setSumOpen((v) => !v);
    setExpanded(false);
  };
  const toggleCalendar = () => {
    setExpanded((v) => !v);
    setSumOpen(false);
  };
  const now = new Date();
  const todayStr = dayKeyOf(now);
  // 셀 차트형 툴팁(지출·수입) — hover 셀 기준 좌표 (사용자 결정).
  const [cellTip, setCellTip] = useState<{
    ds: string;
    left: number;
    top: number;
  } | null>(null);
  const calRef = useRef<HTMLDivElement | null>(null);
  // 스크롤 스파이 · lock — 공용 원장 훅. 머리 숨기기는 ds Scroll Auto Hide 가 맡는다(compact 는 쓰지 않는다)
  const {
    rootRef,
    pinRef,
    selected,
    setSelected,
    lock,
    scrollToDay,
    scrollToTop,
  } = useLedgerScroll({
    initialSelected: todayStr.startsWith(initialMonth) ? todayStr : null,
    // 펼친 월 달력은 펼친 채 내리기 시작하면 고른 날이 든 주로 접힌다
    expanded,
    onCollapse: () => setExpanded(false),
  });
  // 상세→편집 flow — EditableList 패턴 인라인(dayhead 형식이 달라 리스트 자체 렌더).
  const { setDetail, setEditing, setTransferDetail, setPendingAction } = screen;
  // 스와이프 액션 — 상세 다이얼로그와 같은 뮤테이션·같은 확인 문구를 쓴다(아래
  // `useExpenseSwipeActions`). 행의 접근명만 여기서 만든다.
  const { t: tc } = useTranslation("common");

  const rowLabelOf = (e: Expense) =>
    e.merchant ?? e.description ?? e.categoryName ?? tc("transaction");

  // 지출 상세 → '환불' → 원거래를 승계한 환불 입력(수입 + 원거래 연결).
  // 이체는 지출과 별개 엔티티라 상세도 별도(수정 없이 삭제만).

  const categoriesQ = useExpenseCategories({ reference: true });
  const assetsQ = useAssets({ reference: true });
  // 밀면 [수정, 삭제] — 상세를 닫고 수정으로 가는 것은 상세 footer 의 수정과 같은 목적지.
  const swipeActionsFor = useExpenseSwipeActions({
    assets: assetsQ.data?.assets ?? [],
    onEdit: (e) => {
      setDetail(null);
      setEditing(e);
    },
  });
  const {
    expenses,
    transfers,
    monthIn,
    monthOut,
    isLoadingList,
    isLoadingSummary,
    isError,
    listQs,
  } = useExpenseData(
    month,
    "all",
    filterValue,
    assetId,
    categoriesQ.data ?? null,
  );
  const viewPeriod = monthPeriodOf(month);
  const activeCount = filterActiveCount(filterValue, viewPeriod);

  // 인사이트 — 지난달 지출 대비 / 없으면 이번 달 최다 지출 카테고리.
  const prevRange = monthRange(shiftMonthKey(month, -1));
  const prevQ = useRangeSummary(
    prevRange.startDate,
    prevRange.endDate,
    undefined,
    { reference: true },
  );
  const curRange = monthRange(month);
  const curSummaryQ = useRangeSummary(
    curRange.startDate,
    curRange.endDate,
    undefined,
    { reference: true },
  );

  const insightHidden = useHideAmounts(INSIGHT_CARDS, "expense");
  const cellOutHidden = useHideAmounts(CALENDAR_CELL_CARDS, "expense");
  const cellInHidden = useHideAmounts(CALENDAR_CELL_CARDS, "income");
  // 날 칸 이름 — 칸의 금액은 점일 수 있어 화면 낭독은 칸 이름에 원까지 넣는다(B3 2A). 가린 금액은 이름에도 없다.
  const cellName = (ds: string, data?: { out: number; inn: number }) => {
    const d = formatDay(ds);
    const parts = [`${d.md} (${d.dow})`];
    const showOut = !!data && data.out > 0;
    const showIn = !!data && data.inn > 0;
    if (showOut && !cellOutHidden)
      parts.push(`${t("expense")} ${MINUS}${money(data.out)}`);
    if (showIn && !cellInHidden)
      parts.push(`${t("income")} +${money(data.inn)}`);
    // 가린 금액은 값 대신 "금액 가림" 한 번(앱과 같은 이름)
    if ((showOut && cellOutHidden) || (showIn && cellInHidden))
      parts.push(t("txm.cellHidden"));
    return parts.join(", ");
  };
  const insight = useMemo(() => {
    if (isLoadingList || isLoadingSummary) return null;
    if (expenses.length === 0) return <>{t("txm.insightNone")}</>;
    const prevOut = prevQ.data?.totalExpense ?? 0;
    if (prevOut > 0) {
      const diff = prevOut - monthOut;
      if (Math.abs(diff) < INSIGHT_SAME_MAX) return <>{t("txm.insightSame")}</>;
      // 문장은 남기고 금액만 가린다 — 방향(덜/더)은 크기가 아니라서 그대로 둔다.
      const amount = insightHidden
        ? HIDE_AMOUNTS_MASK
        : insightDiffAmount(diff);
      return (
        <Trans
          t={t}
          i18nKey={diff > 0 ? "txm.insightLess" : "txm.insightMore"}
          values={{ amount }}
          components={{
            hl: (
              <b
                className={cn(
                  "font-bold",
                  diff > 0 ? "text-fg-brand" : "text-fg-critical",
                )}
              />
            ),
          }}
        />
      );
    }
    const top = (curSummaryQ.data?.categoryBreakdown ?? [])
      .filter((b) => b.expenseType === "EXPENSE")
      .slice()
      .sort((a, b) => b.totalAmount - a.totalAmount)[0];
    if (top) {
      return (
        <Trans
          t={t}
          i18nKey="txm.insightTopCat"
          values={{ cat: top.categoryName }}
          components={{
            hl: <b className="font-bold text-fg-brand" />,
          }}
        />
      );
    }
    return null;
  }, [
    isLoadingList,
    isLoadingSummary,
    expenses.length,
    prevQ.data,
    curSummaryQ.data,
    monthOut,
    insightHidden,
    t,
  ]);

  // 일별 합계 — 캘린더 셀 밑 금액.
  const byDay = useMemo(() => {
    const m: Record<string, { out: number; inn: number }> = {};
    // 서버 집계와 같은 규칙 — 환불된 것과 아직 안 온 건 `countableTx` 가 이미 뺀다.
    for (const e of countableTx(expenses)) {
      const k = dayKey(e.expenseDate);
      m[k] = m[k] || { out: 0, inn: 0 };
      if (e.expenseType === "EXPENSE") m[k].out += Math.abs(e.amount);
      else m[k].inn += Math.abs(e.amount);
    }
    return m;
  }, [expenses]);

  // 툴팁이 가리키는 날의 합계 — 한 번만 집는다. 값을 자리마다 다시 꺼내면
  // 부호를 붙이는 자리와 숫자를 그리는 자리가 갈려 어긋나기 쉽다.
  const tipDay = cellTip ? byDay[cellTip.ds] : undefined;

  // 캘린더 주(week) 구성.
  const weeks = useMemo(() => monthWeeks(month), [month]);
  const selWeek = pickWeek(weeks, selected, todayStr);

  // 달 이동 정리(고른 날 · 펼침 · 스크롤)는 주소의 달이 바뀔 때 한 번 — ‹ › · 달 고르기뿐 아니라 뒤로 · 앞으로 · 같은 화면 링크도
  // 같은 길을 지난다(I-wrap-b1 ε 검수 L4). 상태는 렌더 중에 맞추고(이전 달과 비교), 스크롤 잠금 · 맨 위로는 그 뒤 효과에서.
  const [shownMonth, setShownMonth] = useState(month);
  if (shownMonth !== month) {
    setShownMonth(month);
    setSelected(todayStr.startsWith(month) ? todayStr : null);
    setExpanded(false);
  }
  const settleMonth = useEffectEvent(() => {
    lock(800);
    scrollToTop();
  });
  // 처음 그린 달은 옮기지 않는다 — 들어온 거래(?txId=)로 옮기는 자리를 빼앗지 않게(정리한 달을 기억해 StrictMode 두 번 실행에도 한 번)
  const settledMonth = useRef(month);
  useEffect(() => {
    if (settledMonth.current === shownMonth) return;
    settledMonth.current = shownMonth;
    settleMonth();
  }, [shownMonth]);
  const pickMonth = (next: string) => setMonth(next);
  const goMonth = (dir: -1 | 1) => pickMonth(shiftMonthKey(month, dir));

  const grouped = useMemo(
    () => groupLedgerByDay(expenses, transfers),
    [expenses, transfers],
  );
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const yesterdayStr = `${yest.getFullYear()}-${TXM_PAD(yest.getMonth() + 1)}-${TXM_PAD(yest.getDate())}`;
  const relOf = (d: string) =>
    d === todayStr
      ? t("txm.today")
      : d === yesterdayStr
        ? t("txm.yesterday")
        : null;

  // 첫 진입 — 첫 답(받음 · 실패)이 오기 전까지는 스켈레톤을 그린다. 질의는 이 몸통이 처음부터 받고 있다(lib/use-first-load.ts)
  const firstLoad = useFirstLoad(
    isLoadingList ||
      isLoadingSummary ||
      categoriesQ.isLoading ||
      assetsQ.isLoading,
  );

  const focusRef = useRef<HTMLDivElement | null>(null);
  // 줄이 그려진 뒤에 옮긴다 — 이체 목록이 늦게 와서 줄이 나중에 그려지면 거래 수는 그대로라 예전엔 한 번도 옮기지 못했다.
  // 첫 진입 스켈레톤이 걷힌 때(firstLoad)도 — 그 전에는 줄이 없다
  useEffect(() => {
    if (focusTxId && !isLoadingList && focusRef.current) {
      focusRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [focusTxId, isLoadingList, expenses.length, firstLoad]);

  if (firstLoad)
    return <ExpenseMobileSkeleton month={month} rootRef={rootRef} />;

  // 필터 활성 시 — 월선택/총액/캘린더 숨기고 온전히 리스트만(사용자 결정). 칩 줄 + 아래 선이 주 달력 자리에 고정된다.
  const filterActive = activeCount > 0 || !!asset;
  // 요약을 받는 중이거나 불러오지 못했다 — 0 원 줄을 그리지 않고 [소비 요약] 을 막는다
  const summaryWaiting = isLoadingSummary || isError;
  const isEmpty = expenses.length === 0 && transfers.length === 0;
  // 결과(실패 · 0건)는 머리 · 주 달력 아래 남은 자리의 가운데에 선다 — 원장 · 목록을 세로 flex 로 늘려 ResultSection 이 grow 한다
  // (groo-design result-section.md "놓인 자리의 가운데"). 날짜 묶음 · 스켈레톤일 때는 그대로 쌓인다
  const result = isError || (!isLoadingList && isEmpty);

  // 본문 — 불러오는 중 · 실패 · 비어 있음 · 날짜 묶음
  const listFailure = loadFailure(listQs);
  let body: React.ReactNode;
  if (isError) {
    body = (
      <ResultSection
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
  } else if (isLoadingList) {
    body = (
      <LoadingRegion
        pending
        showSlowText
        className="contents"
        fallback={
          <>
            <DayGroupSkeleton rows={3} />
            <DayGroupSkeleton rows={2} />
          </>
        }
      />
    );
  } else if (isEmpty) {
    // 걸러서 0건 · 이 달 0건 — 버튼은 없다(거래 추가는 탭 바의 + 가 맡는다)
    body = filterActive ? (
      <ResultSection
        icon={<FunnelX />}
        title={t("txm.emptyFiltered")}
        description={t("txm.emptyFilteredDesc")}
      />
    ) : (
      <ResultSection
        icon={<ReceiptText />}
        title={t("txm.emptyMonth", { month: txmMonthLabel(month) })}
        description={t("txm.emptyMonthDesc")}
      />
    );
  } else {
    body = grouped.map(([d, items]) => {
      const rel = relOf(d);
      // 일별 합계 — 이체는 자산 간 이동이라 지출/수입 어느 쪽에도 넣지 않는다.
      const dayExpenses = items.flatMap((i) =>
        i.kind === "expense" ? [i.expense] : [],
      );
      const dOut = expenseSum(dayExpenses);
      const dIn = incomeSum(dayExpenses);
      return (
        <LedgerDayGroup key={d} day={d}>
          <LedgerDayHead gutter>
            {/* 날짜 머리 — 요일 형식(올해 "10월 25일 (일)" · 다른 해 "2025년 10월 25일 (토)" · en "Sun, Oct 25"), 할 일 원장과 같은 유틸 */}
            <LedgerDayDate relative={rel}>{formatMonthDayDow(d)}</LedgerDayDate>
            {/* 그날 지출 · 수입 — 거래 검색과 같은 부품 */}
            <LedgerDayTotals out={dOut} inn={dIn} />
          </LedgerDayHead>
          <div>
            {items.map((item) => {
              // 지출·이체는 다른 테이블이라 rowId 가 겹칠 수 있다 — key·포커스는 종류까지 합쳐 판별.
              const isFocus =
                item.kind === "expense" && focusTxId === item.expense.rowId;
              return item.kind === "expense" ? (
                <ExpenseSwipeRow
                  key={ledgerKey(item)}
                  expense={item.expense}
                  rowRef={isFocus ? focusRef : undefined}
                  highlighted={isFocus}
                  rowLabel={rowLabelOf(item.expense)}
                  // 시스템이 만든 거래는 수정할 수 없고, 서버가 지울 수 있다고 한 것만 [삭제] 가 남는다
                  // (자동 생성이면서 지울 수 없으면 []) — 상세 다이얼로그와 같은 조건.
                  actions={swipeActionsFor(item.expense)}
                  onOpen={(ex) => setDetail(ex)}
                  onAsk={setPendingAction}
                />
              ) : (
                // 이체 행은 감싸지 않는다 — 앱도 제외한다. 줄 · 누름 바탕은 화면 끝까지
                <TransferRow
                  key={ledgerKey(item)}
                  gutter
                  transfer={item.transfer}
                  currencyOf={currencyOf}
                  onClick={(tr) => setTransferDetail(tr)}
                />
              );
            })}
          </div>
        </LedgerDayGroup>
      );
    });
  }

  return (
    <LedgerShell
      ref={rootRef}
      className={result ? "flex flex-1 flex-col" : undefined}
    >
      {/* 머리 — 월 이동 줄 · 주 달력은 늘 남고(페이지 전체를 조절하는 줄 — 한 덩어리), 총액 · 인사이트 · 소비 요약만 내리면 숨고
            올리면 드러난다(Scroll Auto Hide). 목록을 내리면 고른 날이 맨 위 날짜 묶음을 따라간다(스크롤 스파이) */}
      <LedgerBar>
        {/* 월 네비 + 필터/추가 */}
        <LedgerMonthNav>
          {!filterActive && (
            <>
              <MonthTitle
                month={month}
                onChange={pickMonth}
                className="text-t6"
              />
            </>
          )}
          {/* 걸린 조건은 아래 칩 줄이 말한다 — 단추에 개수 배지 · 켜짐 틴트를 두지 않는다 */}
          <LedgerNavBtn
            aria-label={t("filter.title")}
            onClick={() => setFilterOpen(true)}
            className="ml-auto"
          >
            <SlidersHorizontal />
          </LedgerNavBtn>
          <LedgerNavBtn aria-label={t("addTransaction")} onClick={onAddTx}>
            <Plus />
          </LedgerNavBtn>
        </LedgerMonthNav>
      </LedgerBar>
      <LedgerPin ref={pinRef}>
        {/* 거르기 중 칩 줄은 주 달력 자리에서 남는다(Keep) — 무엇이 걸러져 보이는지 말하는 페이지 전체 조절 줄이라, 숨기면 거른 채라는
              걸 잊고 "거래가 이것뿐" 으로 읽는다. 이때 총액 · 요약 · 달력은 그리지 않으므로 숨는 부분이 없다.
              거르기 중에 달 이름을 숨기는 건 이번 변경 전부터다(필터 활성 시 리스트만 — 사용자 결정, 아래 filterActive 주석) */}
        {filterActive && (
          <LedgerKeep>
            <FilterChipsRow
              filterValue={filterValue}
              onChange={(v) =>
                setFilterValue(
                  v && filterActiveCount(v, viewPeriod) > 0 ? v : null,
                )
              }
              assetName={asset?.assetName}
              onClearAsset={clear}
              categories={categoriesQ.data ?? []}
              assets={assetsQ.data?.assets ?? []}
            />
            {/* 고정 덩어리 아래 선은 하나로 — 주 달력 덩어리와 같은 선(칩 줄 아래 여백 뒤) */}
            <LedgerDivider />
          </LedgerKeep>
        )}

        {/* 총액 + 인사이트 + 소비 요약. 필터 활성 시 숨김. 불러오지 못했어도 틀(머리 · 주 달력)은 그린다 */}
        {!filterActive && (
          <>
            <LedgerHead>
              <div className="min-w-0 flex-auto">
                <LedgerTotal className="num">
                  {isError ? null : isLoadingSummary ? (
                    <Skeleton text="t9" className="w-[160px]" />
                  ) : (
                    <>
                      <MaskAmount card="ledger.monthSummary" kind="expense">
                        {wonPre()}
                        {withCommaBreaks(KRW(monthOut))}
                      </MaskAmount>
                      <WonUnit card="ledger.monthSummary" kind="expense" />
                    </>
                  )}
                </LedgerTotal>
                {isError ? null : isLoadingSummary ? (
                  <Skeleton
                    text="t4"
                    className="mt-x1_5 w-[208px] max-w-full"
                  />
                ) : (
                  insight && <LedgerSub>{insight}</LedgerSub>
                )}
              </div>
              <LedgerSumBtn
                aria-expanded={sumOpen && !isError}
                disabled={summaryWaiting}
                onClick={toggleSummary}
              >
                {t("txm.spendSummary")}
              </LedgerSumBtn>
            </LedgerHead>

            {sumOpen && !isError && (
              <SummaryRows
                loading={isLoadingSummary}
                incomeLabel={t("income")}
                expenseLabel={t("expense")}
                totalLabel={t("txDetail.sumLabel")}
                monthIn={monthIn}
                monthOut={monthOut}
              />
            )}

            {/* 캘린더 — 접힘: 선택 주 1줄 / 펼침: 월 전체. 필터 적용 시 숨김(리스트만, 사용자 결정). 숨지 않고 남는다(Keep) — 펼친 달력도 */}
            <LedgerKeep>
              <LedgerCalendar ref={calRef}>
                <LedgerDow />
                {(expanded ? weeks : [weeks[selWeek] ?? []]).map((w, wi) => (
                  <LedgerWeek key={wi}>
                    {w.map((c, i) => {
                      if (!c) return <LedgerCell key={`e${i}`} empty />;
                      const isSel = c.ds === selected;
                      const data = byDay[c.ds];
                      return (
                        <LedgerCell
                          key={c.ds}
                          selected={isSel}
                          aria-label={cellName(c.ds, data)}
                          onClick={() => {
                            setSelected(c.ds);
                            if (data) {
                              lock(800);
                              scrollToDay(c.ds);
                            }
                          }}
                          onMouseEnter={(e) => {
                            if (!data || !calRef.current) return;
                            const cell =
                              e.currentTarget.getBoundingClientRect();
                            const cal = calRef.current.getBoundingClientRect();
                            // 툴팁은 칸 가운데 위에 뜨되 달력 밖으로 잘리지 않게 양 끝에서 반 폭만큼 들인다
                            const center =
                              cell.left - cal.left + cell.width / 2;
                            setCellTip({
                              ds: c.ds,
                              left: Math.min(
                                Math.max(center, TIP_HALF_WIDTH),
                                cal.width - TIP_HALF_WIDTH,
                              ),
                              top: cell.top - cal.top,
                            });
                          }}
                          onMouseLeave={() => setCellTip(null)}
                        >
                          <LedgerCellNum
                            dow={i % 7}
                            future={c.ds > todayStr}
                            today={c.ds === todayStr}
                            selected={isSel}
                          >
                            {c.d}
                          </LedgerCellNum>
                          {/* 지출·수입 병기(각 줄) — 색은 아래 리스트와 동일(사용자 결정). 빼기는 U+2212. */}
                          {data && data.out > 0 && (
                            <LedgerCellMoney tone="expense">
                              <MaskAmount
                                card={CALENDAR_CELL_CARDS}
                                kind="expense"
                                mask={HIDE_AMOUNTS_MASK_NARROW}
                              >
                                {MINUS}
                                {KRW(data.out)}
                              </MaskAmount>
                            </LedgerCellMoney>
                          )}
                          {data && data.inn > 0 && (
                            <LedgerCellMoney tone="income">
                              <MaskAmount
                                card={CALENDAR_CELL_CARDS}
                                kind="income"
                                mask={HIDE_AMOUNTS_MASK_NARROW}
                              >
                                {plusOf(data.inn)}
                                {KRW(data.inn)}
                              </MaskAmount>
                            </LedgerCellMoney>
                          )}
                          {!data &&
                            (isLoadingList ? (
                              <Skeleton text="t1-static" className="w-x8" />
                            ) : (
                              <LedgerCellAmt />
                            ))}
                        </LedgerCell>
                      );
                    })}
                  </LedgerWeek>
                ))}
                <LedgerExpand
                  aria-label={t("txm.monthCalendar")}
                  expanded={expanded}
                  onClick={toggleCalendar}
                />
                {/* 차트형 셀 툴팁 — chart 툴팁 값 그대로(지출 chart-red · 수입 chart-blue, 머리는 날짜 "10월 21일 (목)"). */}
                {cellTip && tipDay && (
                  <LedgerCellTip
                    left={cellTip.left}
                    top={cellTip.top}
                    title={`${formatDay(cellTip.ds).md} (${formatDay(cellTip.ds).dow})`}
                    rows={[
                      {
                        name: t("expense"),
                        color: "var(--color-chart-red)",
                        value: tipDay.out,
                        node: (
                          <>
                            <MaskAmount
                              card={CALENDAR_CELL_CARDS}
                              kind="expense"
                            >
                              {withJoiners(
                                `${minusOf(tipDay.out)}${wonPre()}${KRW(Math.abs(tipDay.out))}`,
                              )}
                            </MaskAmount>
                            <WonUnit
                              card={CALENDAR_CELL_CARDS}
                              kind="expense"
                            />
                          </>
                        ),
                      },
                      {
                        name: t("income"),
                        color: "var(--color-chart-blue)",
                        value: tipDay.inn,
                        node: (
                          <>
                            <MaskAmount
                              card={CALENDAR_CELL_CARDS}
                              kind="income"
                            >
                              {withJoiners(
                                `${plusOf(tipDay.inn)}${wonPre()}${KRW(tipDay.inn)}`,
                              )}
                            </MaskAmount>
                            <WonUnit card={CALENDAR_CELL_CARDS} kind="income" />
                          </>
                        ),
                      },
                    ]}
                  />
                )}
              </LedgerCalendar>

              <LedgerDivider />
            </LedgerKeep>
          </>
        )}
      </LedgerPin>

      {/* 거래 리스트 — 날짜 그룹 */}
      <LedgerList
        className={cn("-mx-global-gutter", result && "flex flex-1 flex-col")}
      >
        {body}
      </LedgerList>

      {!filterActive && !isError && (
        <LedgerPrevBtn onClick={() => goMonth(-1)}>
          {t("txm.prevMonthBtn", {
            month: txmMonthLabel(shiftMonthKey(month, -1)),
          })}
        </LedgerPrevBtn>
      )}
    </LedgerShell>
  );
}
