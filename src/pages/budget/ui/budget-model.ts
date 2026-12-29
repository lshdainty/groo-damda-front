import { useMemo, useState } from "react";
import {
  useBudgetCompliance,
  useExpenseBudgets,
  useExpenseCategories,
  useRangeSummary,
} from "@/features/expense";
import { useUserPreferences } from "@/features/user";
import type { ExpenseBudget, ExpenseCategory } from "@/entities/expense";
import { loadFailed } from "@/shared/api";
import { monthDailyAverage } from "@/shared/lib/groo/daily-average";

/**
 * 예산 사용률(0~100 단위, 반올림 전) — 총 예산 카드 · 페이스 · 최근 6개월 이행률이 모두 이 한 식으로 센다.
 * 반올림은 표기(`formatPercent(…, "progress")`)에서 한 번만 한다. 이행률이 서버가 소수 첫째 자리로 미리 반올림한 값을
 * 받아 또 반올림하던 때는 2,173,950 / 3,000,000(72.465%)이 카드 72% · 이행률 73% 로 갈렸다(QA 12-25 F9).
 */
export const budgetUsedPercent = (spent: number, limit: number): number =>
  (spent / limit) * 100;

const currentMonthKey = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`;
};

/**
 * 예산 화면의 질의 · 계산 — 폰(BudgetMobile)과 데스크톱(BudgetDesktop)이 같은 코드를 쓴다(I-08 3 — 동작 변화 없는 파일 나누기).
 * 상한 · 페이스 · 상태 집계는 여기서 한 번만 센다.
 */
/** 고른 달 — 폰 · 데스크톱 갈림 밖(BudgetPage)에서 든다. 폭이 768 을 넘나들어도 고른 달이 이번 달로 돌아가지 않는다(I-wrap-b1 ε 9) */
export function useBudgetMonth() {
  const [monthKey, setMonthKey] = useState<string>(currentMonthKey);
  return { monthKey, setMonthKey };
}
export type BudgetMonth = ReturnType<typeof useBudgetMonth>;

export function useBudgetModel(lifted?: BudgetMonth) {
  // 페이지가 달을 건네지 않으면(단독으로 그릴 때) 제 달을 쓴다 — 훅은 늘 부른다
  const own = useBudgetMonth();
  const { monthKey, setMonthKey } = lifted ?? own;
  const [year, month] = monthKey.split("-").map(Number) as [number, number];

  const budgetsQ = useExpenseBudgets({ year, month });
  const monthStart = `${year}-${String(month).padStart(2, "0")}-01`;
  const monthEndDay = new Date(year, month, 0).getDate();
  const monthEnd = `${year}-${String(month).padStart(2, "0")}-${String(monthEndDay).padStart(2, "0")}`;
  const summaryQ = useRangeSummary(monthStart, monthEnd);
  const categoriesQ = useExpenseCategories();
  const complianceQ = useBudgetCompliance(6);
  const preferencesQ = useUserPreferences({ reference: true });

  const warnThreshold = preferencesQ.data?.budgetAlertThreshold ?? 85;
  const warnRatio = warnThreshold / 100;

  const budgets: ExpenseBudget[] = budgetsQ.data ?? [];
  const categoryMap = useMemo(() => {
    const map = new Map<number, ExpenseCategory>();
    for (const c of categoriesQ.data ?? []) map.set(c.rowId, c);
    return map;
  }, [categoriesQ.data]);

  const spentByCategory = useMemo(() => {
    const map = new Map<number, number>();
    for (const c of summaryQ.data?.categoryBreakdown ?? []) {
      // 미분류는 특정 카테고리가 없으니 카테고리 예산에서 빼지 않는다 —
      // 전체 예산에서만 차감된다(서버도 같은 규칙).
      if (c.categoryRowId == null) continue;
      map.set(c.categoryRowId, (map.get(c.categoryRowId) ?? 0) + c.totalAmount);
      if (c.parentCategoryRowId != null) {
        map.set(
          c.parentCategoryRowId,
          (map.get(c.parentCategoryRowId) ?? 0) + c.totalAmount,
        );
      }
    }
    return map;
  }, [summaryQ.data]);

  const totalExpense = summaryQ.data?.totalExpense ?? 0;
  const overallBudget = budgets.find((b) => b.categoryRowId === null);
  const categoryBudgets = budgets.filter((b) => b.categoryRowId !== null);

  // 카테고리 한도 합
  const categoryLimitSum = categoryBudgets.reduce(
    (s, b) => s + b.budgetAmount,
    0,
  );
  // 월 총 예산(overall). 없으면 카테고리 합을 대체 값으로 사용.
  const totalLimit = overallBudget?.budgetAmount ?? categoryLimitSum;
  // 전체 지출은 언제나 이번 달 EXPENSE 총합 (미분류 포함)
  const totalSpent = totalExpense;
  const pct = totalLimit > 0 ? budgetUsedPercent(totalSpent, totalLimit) : 0;

  // 총 예산 대비 카테고리 할당 상태
  const overallLimit = overallBudget?.budgetAmount ?? 0;
  const allocable = overallLimit - categoryLimitSum;
  const overAllocated =
    overallBudget != null && categoryLimitSum > overallLimit;

  // Pace
  const today = new Date();
  const daysInMonth = new Date(year, month, 0).getDate();
  const dayOfMonth =
    today.getFullYear() === year && today.getMonth() + 1 === month
      ? today.getDate()
      : daysInMonth;
  const daysElapsedPct = (dayOfMonth / daysInMonth) * 100;
  const daysRemaining = Math.max(1, daysInMonth - dayOfMonth);
  // 하루 평균 — 홈 · 통계 · 예산이 같은 셈(groo-design #259): 이번 달은 1일부터 오늘까지, 지난 달은 그 달 전체, 원 단위 half-up
  const dailyActual = monthDailyAverage(totalSpent, year, month, today);
  const dailyTarget = Math.round(
    Math.max(0, totalLimit - totalSpent) / daysRemaining,
  );
  const onTrack = pct <= daysElapsedPct + 5;

  // 상태 집계 — "여유" 는 알림 기준(warnRatio) 이하인 카테고리 수다(막대 색이 아니라 셈에만 쓴다)
  const overList = categoryBudgets.filter((b) => {
    if (b.categoryRowId == null) return false;
    const spent = spentByCategory.get(b.categoryRowId) ?? 0;
    return spent > b.budgetAmount;
  });
  const healthyList = categoryBudgets.filter((b) => {
    if (b.categoryRowId == null) return false;
    const spent = spentByCategory.get(b.categoryRowId) ?? 0;
    return b.budgetAmount > 0 && spent / b.budgetAmount <= warnRatio;
  });

  // 구역마다 따로 기다리고 따로 실패한다(I-08 17) — 질의 하나가 처음 받는 중이거나 내용 없이 실패한 것만 센다.
  const pending = (q: { data: unknown; isError: boolean }) =>
    q.data === undefined && !q.isError;
  /** 총 예산 · 페이스 · 현황 — 예산과 이번 달 요약이 함께 있어야 센다 */
  const coreLoading = pending(budgetsQ) || pending(summaryQ);
  const coreFailed = loadFailed(budgetsQ) || loadFailed(summaryQ);
  const coreQs = [budgetsQ, summaryQ] as const;
  /** 카테고리별 예산 — 카테고리(이름 · 색)도 필요 */
  const listLoading = coreLoading || pending(categoriesQ);
  const listFailed = coreFailed || loadFailed(categoriesQ);
  const listQs = [budgetsQ, summaryQ, categoriesQ] as const;
  const complianceLoading = pending(complianceQ);
  const complianceFailed = loadFailed(complianceQ);
  /** 이번 달 예산이 하나도 없다(Q3-B) — 질의가 성공했고 비었을 때만 */
  const noBudgets = budgetsQ.data !== undefined && budgetsQ.data.length === 0;
  /** 이행률은 상한 0 초과인 달이 하나라도 있을 때만 남긴다(Q3-B) */
  const complianceHasData = (complianceQ.data ?? []).some(
    (r) => r.totalLimit > 0,
  );

  return {
    coreLoading,
    coreFailed,
    /** 총 예산 · 페이스 · 현황 실패 자리가 다시 부르는 질의 */
    coreQs,
    listLoading,
    listFailed,
    /** 카테고리별 예산 실패 자리가 다시 부르는 질의 */
    listQs,
    complianceLoading,
    complianceFailed,
    noBudgets,
    complianceHasData,
    monthKey,
    setMonthKey,
    year,
    month,
    budgetsQ,
    summaryQ,
    categoriesQ,
    complianceQ,
    preferencesQ,
    warnThreshold,
    categoryMap,
    spentByCategory,
    overallBudget,
    categoryBudgets,
    categoryLimitSum,
    totalLimit,
    totalSpent,
    pct,
    overallLimit,
    allocable,
    overAllocated,
    daysElapsedPct,
    dailyActual,
    dailyTarget,
    onTrack,
    overList,
    healthyList,
  };
}

export type BudgetModel = ReturnType<typeof useBudgetModel>;
