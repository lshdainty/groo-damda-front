import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  FIXED_BULK_PATH,
  isFixedBulkPath,
} from "@/shared/lib/groo/fixed-bulk-path";
import { useTranslation } from "react-i18next";
import { formatChangeRate } from "@/shared/lib/groo/format";
import { joinDayPeriod } from "@/shared/ds/i18n";
import {
  dailyAverage,
  dailyAverageDays,
  divideWonHalfUp,
} from "@/shared/lib/groo/daily-average";
import {
  dailyAxisTick,
  formatDailyTick,
  formatMonthTicks,
  monthAxisTicks,
} from "@/shared/lib/date";
import {
  assignChartColors,
  createChartXGroup,
  type ChartColored,
  type ChartXTick,
} from "@/shared/ds/chart";
import type { DateRange } from "@/shared/ds/date-picker";
import { chartColorOf, type ChartKey } from "@/shared/lib/groo/chart-palette";
import { amountFor, countableTx, splitFixed } from "@/entities/expense";
import type {
  CategoryBreakdown,
  ExpenseCategory,
  FixedView,
  HeatmapCell,
} from "@/entities/expense";
import {
  useExpenseCategories,
  useExpenseHeatmap,
  useExpenses,
  useMerchantSummary,
  useRangeSummary,
} from "@/features/expense";
import {
  fmt,
  labelsOf,
  relativeNames,
  monthRangeOf,
  periodLabel,
  previousRange,
  startOfDay,
  type RangeState,
  type TabKey,
} from "./stats-range";

/*
 * 통계 화면의 질의 · 계산(I-08 3) — 폰(StatsMobile)과 데스크톱(StatsDesktop)이 같은 값을 쓴다.
 * 구역은 stats-parts.tsx 가 이 모델을 받아 그린다. 질의가 실패하면 그 질의를 먹는 구역에만 실패를 보인다(I-08 41).
 */

/** 빈 배열 상수 — 로딩 중 매 렌더 새 배열이 되지 않게 참조를 고정한다 */
const EMPTY_HEATMAP: HeatmapCell[] = [];

// 행(시간대 구간) 정의 — 각 구간은 4시간 범위. 하루 흐름: 아침 → 점심 → 오후 → 저녁 → 심야 → 새벽
export const HEAT_ROWS: {
  labelKey: string;
  subKey: string;
  hours: number[];
}[] = [
  {
    labelKey: "heatRow.morning",
    subKey: "heatRow.morningSub",
    hours: [6, 7, 8, 9],
  },
  {
    labelKey: "heatRow.lunch",
    subKey: "heatRow.lunchSub",
    hours: [10, 11, 12, 13],
  },
  {
    labelKey: "heatRow.afternoon",
    subKey: "heatRow.afternoonSub",
    hours: [14, 15, 16, 17],
  },
  {
    labelKey: "heatRow.evening",
    subKey: "heatRow.eveningSub",
    hours: [18, 19, 20, 21],
  },
  {
    labelKey: "heatRow.night",
    subKey: "heatRow.nightSub",
    hours: [22, 23, 0, 1],
  },
  {
    labelKey: "heatRow.dawn",
    subKey: "heatRow.dawnSub",
    hours: [2, 3, 4, 5],
  },
];

/**
 * 시간대 구간 글 — ko "10~14시", en "10 AM–2 PM". 영어는 시각과 AM/PM 사이를 공용 `joinDayPeriod` 로 U+00A0 으로 묶는다
 * (다른 en 시각 "10:07 PM" 과 같은 꼴 · 앱 stats_model.dart `heatSub` 와 같은 글)
 */
export const heatSubText = (t: (key: string) => string, subKey: string) =>
  joinDayPeriod(t(subKey));

// 열(요일) — Java DayOfWeek: 1=월 ~ 7=일
export const HEAT_COLS: { labelKey: string; dow: number }[] = [
  { labelKey: "dow.mon", dow: 1 },
  { labelKey: "dow.tue", dow: 2 },
  { labelKey: "dow.wed", dow: 3 },
  { labelKey: "dow.thu", dow: 4 },
  { labelKey: "dow.fri", dow: 5 },
  { labelKey: "dow.sat", dow: 6 },
  { labelKey: "dow.sun", dow: 7 },
];

export const WK_KEYS = [
  "dow.mon",
  "dow.tue",
  "dow.wed",
  "dow.thu",
  "dow.fri",
  "dow.sat",
  "dow.sun",
] as const;

export type DonutRow = {
  /** null = 미분류. 카테고리 메타가 없으므로 드릴다운도 없다. */
  rowId: number | null;
  name: string;
  amount: number;
  icon: string | null;
  color: string | null;
  hasChildren: boolean;
};

export type CompareRow = {
  groupRowId: number | null;
  name: string;
  icon: string | null;
  color: string | null;
  now: number;
  prev: number;
};

export type DonutSlice = DonutRow & { id: string; saved: ChartKey | null };

/** 도넛 조각에 차트 10색을 배정한다 — 저장된 색 먼저, 10개를 넘으면 상위 9 + 회색 "기타"(I-06 18 과 같은 규칙) */
export function colorDonut(
  rows: DonutRow[],
  othersLabel: string,
): ChartColored<DonutSlice>[] {
  const slices: DonutSlice[] = rows.map((r, i) => ({
    ...r,
    id: `${r.rowId ?? "none"}-${i}`,
    saved: chartColorOf(r.color),
  }));
  return assignChartColors(slices, {
    colorOf: (s) => s.saved,
    groupOthers: (rest) => ({
      id: "others",
      rowId: null,
      name: othersLabel,
      amount: rest.reduce((a, c) => a + c.amount, 0),
      icon: null,
      color: null,
      hasChildren: false,
      saved: null,
    }),
  });
}

const dayMs = 86400000;

/**
 * 화면이 고른 것(탭 · 기간 · 드릴다운 · 도넛 보기 · 열린 고정 정리 · 기간 고르기와 그 안의 고르던 기간).
 * 폰 · 데스크톱 갈림 밖(StatsPage)에서 든다 — 폭이 768 을 넘나들어도 탭이 "카테고리" 로, 기간이 이번 달로,
 * 열린 기간 고르기 · 고정 정리가 닫힘으로 돌아가지 않는다(I-wrap-b1 ε 9).
 */
export function useStatsState() {
  const [tab, setTabState] = useState<TabKey>("cat");
  const [period, setPeriodState] = useState<RangeState>(() =>
    monthRangeOf(new Date()),
  );
  const [activeParentId, setActiveParentId] = useState<number | null>(null);
  // 카테고리 탭 도넛의 보기 — 전체 / 고정 제외 / 고정만. 고정·변동 탭은 이 값과 무관하게 셋을 다 보여 준다.
  const [fixedView, setFixedViewState] = useState<FixedView>("all");
  // 거래를 고정으로 정리하는 화면(고정·변동 탭과 카테고리 탭이 함께 연다) — 열림은 주소(/desk/stats/fixed)가 든다.
  // 1280 미만은 그 주소의 페이지, 이상은 통계 위 대화상자다. 열 때 state 를 달아 두면 닫을 때 한 걸음 뒤로, 주소로 바로 왔으면 통계로 바꿔 간다
  const navigate = useNavigate();
  const location = useLocation();
  const manageOpen = isFixedBulkPath(location.pathname);
  const setManageOpen = (open: boolean) => {
    if (open === manageOpen) return;
    if (open) navigate(FIXED_BULK_PATH, { state: { fromStats: true } });
    else if ((location.state as { fromStats?: boolean } | null)?.fromStats)
      navigate(-1);
    else navigate("/desk/stats", { replace: true });
  };
  const [pickerOpen, setPickerOpen] = useState(false);
  // 기간 고르기 안에서 고르던 기간 — 시트가 폰 · 데스크톱 어느 쪽 구역에 붙든 같은 값을 잇는다
  const [pickerDraft, setPickerDraft] = useState<DateRange | undefined>(
    undefined,
  );
  return {
    tab,
    setTabState,
    period,
    setPeriodState,
    activeParentId,
    setActiveParentId,
    fixedView,
    setFixedViewState,
    manageOpen,
    setManageOpen,
    pickerOpen,
    setPickerOpen,
    pickerDraft,
    setPickerDraft,
  };
}
export type StatsState = ReturnType<typeof useStatsState>;

export function useStatsModel(lifted?: StatsState) {
  const { t } = useTranslation("stats");
  const { t: te } = useTranslation("expense");
  // 페이지가 상태를 건네지 않으면(단독으로 그릴 때) 제 것을 쓴다 — 훅은 늘 부른다
  const own = useStatsState();
  // 추이 탭의 수입 · 지출 · 순저축(· 여러 달이면 주요 카테고리 월별 추이) — 같은 기간 · 같은 눈금 단위 차트라 가로 날짜 글을 한 묶음으로
  // 센다(chart.md "같은 화면 · 같은 기간 차트는 같은 날짜 글", groo-design #248)
  const [trendXGroup] = useState(createChartXGroup);
  const {
    tab,
    setTabState,
    period,
    setPeriodState,
    activeParentId,
    setActiveParentId,
    fixedView,
    setFixedViewState,
    manageOpen,
    setManageOpen,
    pickerOpen,
    setPickerOpen,
    pickerDraft,
    setPickerDraft,
  } = lifted ?? own;

  // 기간 · 탭 · 보기를 바꾸면 드릴다운을 푼다
  const setTab = (next: TabKey) => {
    setTabState(next);
    setActiveParentId(null);
  };
  const setPeriod = (next: RangeState) => {
    setPeriodState(next);
    setActiveParentId(null);
  };
  const setFixedView = (next: FixedView) => {
    setFixedViewState(next);
    setActiveParentId(null);
  };

  const startDate = fmt(period.from);
  const endDate = fmt(period.to);
  const prevR = previousRange(period);
  const prevStart = fmt(prevR.from);
  const prevEnd = fmt(prevR.to);

  const rangeQ = useRangeSummary(startDate, endDate);
  // 이전 동등 기간 — 비교 탭(전 기간 비교) 또는 월 모드(하루 평균 전월 대비)에서 필요. 그 외엔 빈 인자로 query disabled.
  const needPrev = tab === "compare" || period.segMode === "m";
  const prevRangeQ = useRangeSummary(
    needPrev ? prevStart : "",
    needPrev ? prevEnd : "",
  );
  const categoriesQ = useExpenseCategories({ reference: true });
  const merchantQ = useMerchantSummary(startDate, endDate);
  // 추이 탭 일별 시리즈 · 비교 탭 요일 집계 · 건수에 쓰는 raw 거래
  // 실패는 추이 탭 · 비교 탭이 자기 자리에서 말한다 — 서버 원문 토스트는 끈다
  const monthExpensesQ = useExpenses({ startDate, endDate }, { silent: true });
  const prevMonthExpensesQ = useExpenses(
    {
      startDate: prevStart,
      endDate: prevEnd,
    },
    { silent: true },
  );
  const heatmapQ = useExpenseHeatmap(startDate, endDate);

  const periodLbl = periodLabel(period);
  const labels = labelsOf(period);

  const categoryBreakdown: CategoryBreakdown[] =
    rangeQ.data?.categoryBreakdown ?? [];
  const totalExpense = rangeQ.data?.totalExpense ?? 0;
  const monthlyBuckets = rangeQ.data?.monthlyBuckets ?? [];

  const categoryById = new Map<number, ExpenseCategory>();
  for (const c of categoriesQ.data ?? []) categoryById.set(c.rowId, c);

  const periodBreakdown = categoryBreakdown.filter(
    (c) => c.expenseType === "EXPENSE",
  );

  // ── 카테고리 도넛 ──
  const donutMap = new Map<number | null, DonutRow>();
  for (const c of periodBreakdown) {
    const groupRowId = c.parentCategoryRowId ?? c.categoryRowId;
    const groupName =
      c.parentCategoryName ?? c.categoryName ?? t("uncategorized");
    let row = donutMap.get(groupRowId);
    if (!row) {
      const cat = groupRowId != null ? categoryById.get(groupRowId) : undefined;
      row = {
        rowId: groupRowId,
        name: groupName,
        amount: 0,
        icon: cat?.icon ?? null,
        color: cat?.color ?? null,
        hasChildren: false,
      };
      donutMap.set(groupRowId, row);
    }
    row.amount += amountFor(
      splitFixed(c.totalAmount, c.fixedAmount),
      fixedView,
    );
    if (c.parentCategoryRowId != null) row.hasChildren = true;
  }
  // 고정 제외 · 고정만 보기에서는 몫이 0 인 카테고리를 뺀다 — 0원 조각이 범례에 남으면 헷갈린다
  const donutBreakdown: DonutRow[] = Array.from(donutMap.values())
    .filter((r) => fixedView === "all" || r.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const drillMap = new Map<number | null, DonutRow>();
  if (activeParentId != null) {
    for (const c of periodBreakdown) {
      if (c.parentCategoryRowId !== activeParentId) continue;
      let row = drillMap.get(c.categoryRowId);
      if (!row) {
        const cat =
          c.categoryRowId != null
            ? categoryById.get(c.categoryRowId)
            : undefined;
        row = {
          rowId: c.categoryRowId,
          name: c.categoryName ?? t("uncategorized"),
          amount: 0,
          icon: cat?.icon ?? null,
          color: cat?.color ?? null,
          hasChildren: false,
        };
        drillMap.set(c.categoryRowId, row);
      }
      row.amount += amountFor(
        splitFixed(c.totalAmount, c.fixedAmount),
        fixedView,
      );
    }
  }
  const drillBreakdown: DonutRow[] = Array.from(drillMap.values())
    .filter((r) => fixedView === "all" || r.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const activeParent =
    activeParentId != null
      ? (donutBreakdown.find((r) => r.rowId === activeParentId) ?? null)
      : null;
  const isDrilled = activeParentId != null && drillBreakdown.length > 0;
  const donutView = isDrilled ? drillBreakdown : donutBreakdown;
  const donutTotal = donutView.reduce((s, x) => s + x.amount, 0);
  // 도넛 가운데(데스크톱) · 합계 줄(폰) 라벨 — custom 모드의 full date range 는 짧게
  const centerPeriodLbl =
    period.segMode === "custom" ? t("period.custom.now") : periodLbl;
  const donutTotalLabel = isDrilled
    ? t("category.drilledCenter", { name: activeParent?.name ?? "" })
    : t(
        fixedView === "variable"
          ? "category.centerVariable"
          : fixedView === "fixed"
            ? "category.centerFixed"
            : "compare.periodExpense",
        { period: centerPeriodLbl },
      );

  // ── 가맹점 TOP 5 ──
  const merchants = merchantQ.data?.merchants ?? [];
  const topMerchants = merchants.slice(0, 5);
  const maxMerchantAmt = Math.max(1, ...topMerchants.map((m) => m.totalAmount));

  // ── 요일 × 시간대 열지도 ──
  const heatmapCells: HeatmapCell[] = heatmapQ.data ?? EMPTY_HEATMAP;
  const heatmapMatrix: number[][] = HEAT_ROWS.map(() => HEAT_COLS.map(() => 0));
  for (const cell of heatmapCells) {
    const colIdx = HEAT_COLS.findIndex((c) => c.dow === cell.dayOfWeek);
    const rowIdx = HEAT_ROWS.findIndex((r) => r.hours.includes(cell.hour));
    if (colIdx < 0 || rowIdx < 0) continue;
    matrixAdd(heatmapMatrix, rowIdx, colIdx, cell.totalAmount);
  }
  const heatmapTotal = heatmapMatrix.reduce(
    (s, row) => s + row.reduce((a, b) => a + b, 0),
    0,
  );

  // ── 요약(하이라이트) ──
  const topMerchant = topMerchants[0];
  const categoryTop = donutBreakdown[0];
  // 가맹점 대표 카테고리 — 원시 거래에서 해당 가맹점의 지배적(최다 지출) 카테고리 역산
  let topMerchantCat: {
    amount: number;
    icon: string | null;
    color: string | null;
  } | null = null;
  if (topMerchant?.merchant) {
    const byCat = new Map<
      number,
      { amount: number; icon: string | null; color: string | null }
    >();
    for (const e of monthExpensesQ.data ?? []) {
      if (e.merchant !== topMerchant.merchant || e.expenseType !== "EXPENSE")
        continue;
      const prev = byCat.get(e.categoryRowId);
      if (prev) {
        prev.amount += e.amount;
      } else {
        const cat = categoryById.get(e.categoryRowId);
        byCat.set(e.categoryRowId, {
          amount: e.amount,
          icon: e.categoryIcon ?? cat?.icon ?? null,
          color: e.categoryColor ?? cat?.color ?? null,
        });
      }
    }
    for (const v of byCat.values())
      if (!topMerchantCat || v.amount > topMerchantCat.amount)
        topMerchantCat = v;
  }
  const rangeDays =
    Math.round(
      (startOfDay(period.to).getTime() - startOfDay(period.from).getTime()) /
        dayMs,
    ) + 1;
  // 평균 — 단일 월 모드는 일평균, 그 외는 월평균. custom 은 일평균.
  // 일평균은 홈 · 예산 · 비교와 같은 셈(groo-design #259) — 오늘을 품은 기간은 첫날부터 오늘까지, 지난 기간은 전체 날수, 원 단위 half-up.
  // 예전엔 기간 전체 날수(rangeDays)로 나눠 이번 달 평균이 다른 화면보다 작았다
  const useDailyAvg = period.segMode === "m" || period.segMode === "custom";
  const avgDays = useDailyAvg
    ? dailyAverageDays(period.from, period.to)
    : rangeDays;
  const avgValue = useDailyAvg
    ? divideWonHalfUp(totalExpense, avgDays)
    : Math.round(totalExpense / Math.max(1, monthlyBuckets.length));
  const avgLabel = t(labels.avg);
  const prevTotalExpense = prevRangeQ.data?.totalExpense ?? 0;
  // 전월 대비 등락 % — 소수 둘째 자리까지 공용 formatChangeRate(▲ ▼ 가 방향을 말하니 부호 없음)
  const dayPct =
    prevTotalExpense > 0
      ? ((totalExpense - prevTotalExpense) / prevTotalExpense) * 100
      : 0;
  const dayRate = formatChangeRate(dayPct, { sign: "none" });

  // ── 추이 ──
  // 단일 월(segMode === 'm') 또는 사용자 지정 기간이 1개월 이내면 일별 시리즈, 그 외엔 월별 시리즈
  const useDailyTrend =
    period.segMode === "m" ||
    (period.segMode === "custom" && monthlyBuckets.length <= 1);
  // 추이 · 저축 막대는 요약(월별 묶음)에 더해, 일별로 그릴 때는 그 기간 거래 전체가 있어야 그려진다 —
  // 둘 중 값이 없는 실패가 있으면 빈 차트가 아니라 실패로 말한다
  const trendFailed =
    (rangeQ.isError && !rangeQ.data) ||
    (useDailyTrend && monthExpensesQ.isError && !monthExpensesQ.data);
  const retryTrend = () => {
    if (rangeQ.isError) void rangeQ.refetch();
    if (monthExpensesQ.isError) void monthExpensesQ.refetch();
  };
  const trendChartData = buildTrendData({
    useDailyTrend,
    period,
    expenses: monthExpensesQ.data ?? [],
    monthlyBuckets,
    // 사용자 기기 시계 — 기간 이름 "이번 달"(relativeNames)과 같은 오늘
    today: new Date(),
  });
  const sumIn = monthlyBuckets.reduce((s, b) => s + b.totalIncome, 0);
  const sumOut = monthlyBuckets.reduce((s, b) => s + b.totalExpense, 0);
  const n = Math.max(1, monthlyBuckets.length);
  const avgIn = sumIn / n;
  const avgOut = sumOut / n;
  const avgSave = avgIn - avgOut;
  const isSingle = period.segMode === "m";
  // 수입이 없으면 비율을 낼 수 없다 — 0 으로 나누지 않고 null(화면은 "—"), "0%" 로 꾸며 말하지 않는다
  const rates = savingsRates(avgIn, avgOut);
  const saveRate = rates?.save ?? null;
  const spendRate = rates?.spend ?? null;
  const statLabelIn = isSingle ? te("income") : t("trend.avgIncome");
  const statLabelOut = isSingle ? te("expense") : t("trend.avgExpense");
  const statLabelSave = isSingle ? t("trend.savings") : t("trend.avgSavings");

  // ── 주요 카테고리 월별 추이(지출 TOP3 쌓은 막대) ──
  const catTrendTop3 = [...periodBreakdown]
    .sort((a, b) => b.totalAmount - a.totalAmount)
    .slice(0, 3);
  const catTrendData = buildCatTrendData({
    monthlyBuckets,
    top3: catTrendTop3,
    // 사용자 기기 시계 — 추이(buildTrendData)와 같은 오늘
    today: new Date(),
  });
  const catTrendMax = Math.max(1, ...catTrendData.map((d) => d.sum));
  // 여러 달 + TOP3 지출 데이터가 있을 때만 노출(단일 월은 카테고리 탭 도넛이 담당).
  const showCatTrend =
    monthlyBuckets.length >= 2 && catTrendTop3.length > 0 && catTrendMax > 1;

  // ── 비교 ──
  const compareMap = new Map<number | null, CompareRow>();
  const addBreakdown = (source: "now" | "prev", list: CategoryBreakdown[]) => {
    for (const c of list) {
      if (c.expenseType !== "EXPENSE") continue;
      // 미분류(카테고리 없음)도 한 줄로 세운다 — 빼면 합이 총액과 안 맞는다.
      const groupRowId = c.parentCategoryRowId ?? c.categoryRowId;
      const groupName =
        c.parentCategoryName ?? c.categoryName ?? t("uncategorized");
      let row = compareMap.get(groupRowId);
      if (!row) {
        const cat =
          groupRowId != null ? categoryById.get(groupRowId) : undefined;
        row = {
          groupRowId,
          name: groupName,
          icon: cat?.icon ?? null,
          color: cat?.color ?? null,
          now: 0,
          prev: 0,
        };
        compareMap.set(groupRowId, row);
      }
      row[source] += c.totalAmount;
    }
  };
  addBreakdown("now", rangeQ.data?.categoryBreakdown ?? []);
  addBreakdown("prev", prevRangeQ.data?.categoryBreakdown ?? []);
  const compareRows = Array.from(compareMap.values())
    .sort((a, b) => b.now - a.now || b.prev - a.prev)
    .slice(0, 10);
  const totalNow = totalExpense;
  const totalPrev = prevTotalExpense;
  const {
    now: periodNow,
    prev: periodPrev,
    nowInline: periodNowInline,
    prevInline: periodPrevInline,
  } = relativeNames(period, new Date(), (k) => t(k));
  const noPrevText = t("period.noPrev", { prev: periodPrevInline });
  const momText = t("period.vs", { prev: periodPrevInline });
  const cmpDiff = totalNow - totalPrev;
  const cmpPct =
    totalPrev > 0
      ? formatChangeRate((cmpDiff / totalPrev) * 100, { sign: "none" })
      : null;
  // 건수도 합계와 같은 거래만 센다 — 환불된 것 · 카드 이월 · 아직 안 온 것은 뺀다
  const nowTxCount = countableTx(monthExpensesQ.data ?? []).filter(
    (e) => e.expenseType === "EXPENSE",
  ).length;
  const prevTxCount = countableTx(prevMonthExpensesQ.data ?? []).filter(
    (e) => e.expenseType === "EXPENSE",
  ).length;
  const cmpMetrics = [
    {
      key: "daily",
      label: t("compare.metricDailyAvg"),
      // 하루 평균 — 홈 · 예산 · 요약과 같은 셈(groo-design #259): 이번 기간은 오늘까지, 지난 기간은 전체 날수
      now: dailyAverage(totalNow, period.from, period.to),
      prev: dailyAverage(totalPrev, prevR.from, prevR.to),
      count: false,
    },
    {
      key: "count",
      label: t("compare.metricTxCount"),
      now: nowTxCount,
      prev: prevTxCount,
      count: true,
    },
    {
      key: "perTx",
      label: t("compare.metricPerTx"),
      now: nowTxCount > 0 ? Math.round(totalNow / nowTxCount) : 0,
      prev: prevTxCount > 0 ? Math.round(totalPrev / prevTxCount) : 0,
      count: false,
    },
  ];
  // 카테고리별 증감 — compareRows(상위 10, now desc)를 증감액 절대값 큰 순으로 재정렬.
  const deltaRows = compareRows
    .map((r) => ({
      ...r,
      diff: r.now - r.prev,
      pct: r.prev > 0 ? ((r.now - r.prev) / r.prev) * 100 : 0,
    }))
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  const maxDelta = Math.max(1, ...deltaRows.map((r) => Math.abs(r.diff)));

  // 요일별 지출 비교 — 이번 기간 vs 이전 기간, 월요일 시작. 합계와 같은 거래만.
  const wkNow = new Array<number>(7).fill(0);
  const wkPrev = new Array<number>(7).fill(0);
  const addWeekday = (
    arr: number[],
    list: ReadonlyArray<{
      expenseType: string;
      amount: number;
      expenseDate?: string | null;
    }>,
  ) => {
    for (const e of list) {
      if (e.expenseType !== "EXPENSE") continue;
      const ds = (e.expenseDate ?? "").slice(0, 10);
      if (!ds) continue;
      const idx = (new Date(`${ds}T00:00:00`).getDay() + 6) % 7;
      arr[idx] = (arr[idx] ?? 0) + e.amount;
    }
  };
  addWeekday(wkNow, countableTx(monthExpensesQ.data ?? []));
  addWeekday(wkPrev, countableTx(prevMonthExpensesQ.data ?? []));
  let wkIdx = -1;
  let wkDeltaValue = 0;
  for (let i = 0; i < 7; i++) {
    const d = (wkNow[i] ?? 0) - (wkPrev[i] ?? 0);
    if (Math.abs(d) > Math.abs(wkDeltaValue)) {
      wkDeltaValue = d;
      wkIdx = i;
    }
  }

  return {
    trendXGroup,
    // 상태
    tab,
    setTab,
    period,
    setPeriod,
    activeParentId,
    setActiveParentId,
    fixedView,
    setFixedView,
    manageOpen,
    setManageOpen,
    pickerOpen,
    setPickerOpen,
    pickerDraft,
    setPickerDraft,
    startDate,
    endDate,
    periodLbl,
    labels,
    // 질의
    rangeQ,
    prevRangeQ,
    categoriesQ,
    merchantQ,
    monthExpensesQ,
    prevMonthExpensesQ,
    heatmapQ,
    categoryById,
    // 도넛
    donutView,
    donutTotal,
    donutTotalLabel,
    isDrilled,
    activeParent,
    totalExpense,
    // 가맹점
    topMerchants,
    maxMerchantAmt,
    // 열지도
    heatmapMatrix,
    heatmapTotal,
    // 요약
    categoryTop,
    topMerchant,
    topMerchantCat,
    rangeDays,
    avgDays,
    avgLabel,
    avgValue,
    prevTotalExpense,
    dayPct,
    dayRate,
    // 추이
    trendChartData,
    trendFailed,
    retryTrend,
    useDailyTrend,
    avgIn,
    avgOut,
    avgSave,
    saveRate,
    spendRate,
    statLabelIn,
    statLabelOut,
    statLabelSave,
    catTrendTop3,
    catTrendData,
    showCatTrend,
    // 비교
    totalNow,
    totalPrev,
    periodNow,
    periodPrev,
    periodNowInline,
    periodPrevInline,
    noPrevText,
    momText,
    cmpDiff,
    cmpPct,
    cmpMetrics,
    deltaRows,
    maxDelta,
    wkNow,
    wkPrev,
    wkDelta: { idx: wkIdx, delta: wkDeltaValue },
  };
}

export type StatsModel = ReturnType<typeof useStatsModel>;

function matrixAdd(m: number[][], r: number, c: number, v: number) {
  const row = m[r];
  if (row) row[c] = (row[c] ?? 0) + v;
}

export type TrendDatum = {
  month: string;
  /** 가로 눈금 — 보이는 눈금에만 연도를 붙이도록 연도 없는 글 · 연도 글 · 해를 함께 둔다(ds `chartXAxisProps`) */
  tick: ChartXTick;
  income: number;
  expense: number;
  savings: number;
};

/**
 * 저축률 · 지출 비율(0 ~ 100). 평균 수입이 0 이하면 낼 수 없어 null — 0 으로 나누지 않고, NaN · 무한 · "0%" 가 화면에 나가지 않는다
 * (DESIGN.md "퍼센트" — 숫자가 아니면 "—").
 */
export function savingsRates(
  avgIn: number,
  avgOut: number,
): { save: number; spend: number } | null {
  if (!(avgIn > 0)) return null;
  const clamp = (v: number) => Math.max(0, Math.min(100, v));
  return {
    save: clamp(((avgIn - avgOut) / avgIn) * 100),
    spend: clamp((avgOut / avgIn) * 100),
  };
}

/** 늘 찍는 점을 켜는 값 개수의 문턱(이하) — chart.md "늘 찍는 점" */
export const TREND_DOTS_MAX_VALUES = 7;

/**
 * 0 이 대부분인 날마다의 합 — 켠 계열에서 값(0 이 아닌 점)이 있는 날이 TREND_DOTS_MAX_VALUES 개 이하이면 늘 찍는 점(`dots`)을 켠다
 * (chart.md "늘 찍는 점"). 곡선(monotone)이 하루 값을 앞뒤 날까지 산 모양으로 이어 그려 그 사이에도 쓴 것처럼 보이므로, 점이 실제로
 * 값이 있는 날을 짚어 준다. 선 모양 · 채움은 그대로다. 끈 계열은 세지 않는다.
 */
export function trendNeedsDots(
  data: Pick<TrendDatum, "income" | "expense">[],
  hidden: ReadonlySet<string>,
): boolean {
  const showIn = !hidden.has("income");
  const showOut = !hidden.has("expense");
  const valued = data.filter(
    (d) => (showIn && d.income !== 0) || (showOut && d.expense !== 0),
  ).length;
  return valued > 0 && valued <= TREND_DOTS_MAX_VALUES;
}

/**
 * 추이 점 — 일별(단일 월 · 짧은 직접 기간) 또는 월별. 추이 선과 일별 · 월별 순저축 막대가 같이 먹는다.
 *
 * 가로축은 오늘에서 끝난다 — 오늘 뒤 날짜 · 달을 0 으로 그리지 않는다(chart.md "축"). 오늘을 품은 기간만 오늘(월별은 이번 달)에서
 * 자르고, 지난 기간은 끝까지 둔다. today 는 사용자 기기 시계(기간 이름 "이번 달" 과 같은 값)다.
 */
/**
 * 월별 버킷을 이번 달에서 자른다 — 서버는 기간 끝까지 0 버킷을 채워 보내므로, 오늘을 품은(또는 오늘 앞에서 시작한) 기간이면 이번 달 뒤
 * 버킷을 뺀다. 기간 전체가 앞날이면(첫 버킷이 이번 달 뒤) 그대로 둔다 — 그릴 것이 없어지지 않게(chart.md "오늘 뒤는 그리지 않습니다").
 * 월별 추이 · 순저축 · 주요 카테고리 월별 추이 · 고정/변동 추이가 같은 셈을 쓴다 — 같은 기간 차트의 끝 칸(끝 글)이 같고, 표로 보기도
 * 같은 달까지다. 앱 `bucketsToToday` 와 같은 이름 · 같은 셈이다(첫 버킷 ≤ 이번 달이면 (해, 달) ≤ (오늘의 해, 오늘의 달) 만 남긴다).
 */
export function bucketsToToday<T extends { year: number; month: number }>(
  buckets: readonly T[],
  today: Date,
): T[] {
  const thisMonth = today.getFullYear() * 12 + today.getMonth();
  const indexOf = (b: { year: number; month: number }) =>
    b.year * 12 + (b.month - 1);
  const first = buckets[0];
  return first && indexOf(first) <= thisMonth
    ? buckets.filter((b) => indexOf(b) <= thisMonth)
    : [...buckets];
}

/**
 * 주요 카테고리 월별 추이 — 달마다 TOP3 카테고리 지출(쌓은 막대). 가로축은 이번 달에서 끝난다(`bucketsToToday` — 추이와 같은
 * 셈이라 같은 기간 묶음의 끝 칸 · 끝 글이 같다). 예전에는 서버가 채워 보낸 앞날 달까지 0 으로 그렸다.
 */
export function buildCatTrendData({
  monthlyBuckets,
  top3,
  today,
}: {
  monthlyBuckets: readonly {
    year: number;
    month: number;
    categoryExpenses?: readonly { categoryRowId: number; amount: number }[];
  }[];
  top3: readonly { categoryRowId: number | null }[];
  today: Date;
}) {
  const buckets = bucketsToToday(monthlyBuckets, today);
  const labels = formatMonthTicks(buckets);
  const ticks = monthAxisTicks(buckets);
  return buckets.map((b, i) => {
    const parts = top3.map(
      (c) =>
        (b.categoryExpenses ?? []).find(
          (ce) => ce.categoryRowId === c.categoryRowId,
        )?.amount ?? 0,
    );
    return {
      label: labels[i]!,
      tick: ticks[i]!,
      parts,
      sum: parts.reduce((s, v) => s + v, 0),
      isCur: i === buckets.length - 1,
    };
  });
}

export function buildTrendData({
  useDailyTrend,
  period,
  expenses,
  monthlyBuckets,
  today,
}: {
  useDailyTrend: boolean;
  period: RangeState;
  expenses: Parameters<typeof countableTx>[0];
  monthlyBuckets: {
    year: number;
    month: number;
    totalIncome: number;
    totalExpense: number;
  }[];
  today: Date;
}): TrendDatum[] {
  if (useDailyTrend) {
    const fromDay = startOfDay(period.from);
    const lastDay = startOfDay(period.to);
    const day = startOfDay(today);
    const toDay =
      day.getTime() >= fromDay.getTime() && day.getTime() < lastDay.getTime()
        ? day
        : lastDay;
    const days = Math.round((toDay.getTime() - fromDay.getTime()) / dayMs) + 1;
    const byDay = new Map<
      string,
      { income: number; expense: number; label: string; tick: ChartXTick }
    >();
    for (let i = 0; i < days; i++) {
      const d = new Date(fromDay);
      d.setDate(d.getDate() + i);
      // 점 표기 "11. 5." — 해가 바뀌는 첫 눈금만 연도를 붙인다("2026. 1. 1.")
      const newYear = i > 0 && d.getMonth() === 0 && d.getDate() === 1;
      byDay.set(fmt(d), {
        income: 0,
        expense: 0,
        label: formatDailyTick(d, newYear),
        tick: dailyAxisTick(d),
      });
    }
    // 서버 집계와 같은 규칙 — 환불된 것 · 아직 안 온 것 · 카드 이월은 세지 않는다(`countableTx` 한 곳)
    for (const e of countableTx(expenses)) {
      const bucket = byDay.get(e.expenseDate.slice(0, 10));
      if (!bucket) continue;
      if (e.expenseType === "INCOME") bucket.income += e.amount;
      else bucket.expense += e.amount;
    }
    return Array.from(byDay.values()).map((v) => ({
      month: v.label,
      tick: v.tick,
      income: v.income,
      expense: v.expense,
      savings: v.income - v.expense,
    }));
  }
  const buckets = bucketsToToday(monthlyBuckets, today);
  // 모든 버킷이 같은 해면 "1월" 만, 해가 섞이면 "2026. 1." (날짜 규칙 — 0 을 채우지 않는다)
  const monthTickLabels = formatMonthTicks(buckets);
  const monthTicks = monthAxisTicks(buckets);
  return buckets.map((b, i) => ({
    month: monthTickLabels[i]!,
    tick: monthTicks[i]!,
    income: b.totalIncome,
    expense: b.totalExpense,
    savings: b.totalIncome - b.totalExpense,
  }));
}
