import { useMemo, useRef, useState } from "react";
import { cn } from "@/shared/lib/cn";
import { useTranslation } from "react-i18next";
import { Copy, Pencil, Trash2 } from "lucide-react";
import {
  useExpenseBudgets,
  useLatestExpenseBudgets,
  useExpenseCategories,
  useRangeSummary,
  useCreateExpenseBudget,
  useUpdateExpenseBudget,
  useDeleteExpenseBudget,
} from "@/features/expense";
import type { ExpenseBudget, ExpenseCategory } from "@/entities/expense";
import { isHttpStatus, loadFailed } from "@/shared/api";
import { plusOf } from "@/shared/lib/groo/format";
import { formatMonthShort } from "@/shared/lib/date";
import { won, useMasked } from "@/shared/lib/groo/money-text";
import { Icon } from "@/shared/ui/groo/primitives";
import { AlertConfirm } from "@/shared/ui/groo/alert-confirm";
import { Button } from "@/shared/ds/button";
import { useSnackbar } from "@/shared/ds/snackbar";
import { Callout } from "@/shared/ds/callout";
import { Card, CardContent } from "@/shared/ds/card";
import { List, ListButtonItem, ListTile } from "@/shared/ds/list";
import { LoadingRegion, Skeleton } from "@/shared/ds/skeleton";
import { SwipeActions, type SwipeAction } from "@/shared/ds/swipe-actions";
import { ManagerHead, ManagerShell } from "@/shared/ui/groo/manager-layout";
import { MonthBar, MonthControls } from "@/shared/ui/groo/month-bar";
import {
  BandEmpty,
  BandFailure,
  BigAmount,
  Eyebrow,
  KeyValueRows,
  BarredItem,
  KeyValueSkeleton,
  ListTitle,
  StackedAmount,
  MeterBar,
  StatGrid,
  type KeyValue,
} from "@/shared/ui/groo/band-parts";
import { BudgetFormDialog, type BudgetDraft } from "./BudgetFormDialog";
import { getPaletteByColor } from "@/shared/lib/groo/chart-palette";
import { isRowGone } from "@/shared/lib/deleted-rows";
import { useSaveFailAfterLeave } from "@/shared/lib/save-fail-after-leave";

/*
 * 빈 배열 상수 — `data ?? []` 는 로딩 중 매 렌더 **새 배열**이 되어, 이걸 의존성으로
 * 든 `useMemo` 가 통째로 무효화된다(memo 를 적어 둔 의미가 없어진다). 상수를 돌려주면
 * 참조가 고정된다.
 */
const EMPTY_BUDGETS: ExpenseBudget[] = [];
const EMPTY_CATEGORIES: ExpenseCategory[] = [];

const currentMonthKey = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`;
};

const prevMonthKey = (key: string): string => {
  const [y, m] = key.split("-").map(Number) as [number, number];
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, "0")}`;
};

export function BudgetManager({ mobile }: { mobile: boolean }) {
  const { t } = useTranslation("budget");
  const { t: tCommon } = useTranslation("common");
  const [monthKey, setMonthKey] = useState<string>(currentMonthKey());
  const [year, month] = monthKey.split("-").map(Number) as [number, number];
  const prevKey = prevMonthKey(monthKey);
  const [prevY, prevM] = prevKey.split("-").map(Number) as [number, number];

  const budgetsQ = useExpenseBudgets({ year, month });
  const { data: budgets, isLoading: loadingBudgets } = budgetsQ;
  const prevBudgetsQ = useExpenseBudgets(
    { year: prevY, month: prevM },
    { reference: true },
  );
  const categoriesQ = useExpenseCategories();
  const { data: categories, isLoading: loadingCategories } = categoriesQ;
  const monthStart = `${year}-${String(month).padStart(2, "0")}-01`;
  const monthEndDate = new Date(year, month, 0).getDate();
  const monthEnd = `${year}-${String(month).padStart(2, "0")}-${String(monthEndDate).padStart(2, "0")}`;
  const summaryQ = useRangeSummary(monthStart, monthEnd);
  const { data: monthlySummary, isLoading: loadingSummary } = summaryQ;

  // 폼 저장 실패는 전역 서버 원문 토스트 대신 폼 맨 위 Callout(고정 글)이 알린다 — 요청은 silent, 폼은 열린 채 · 쓴 값 그대로
  const createMut = useCreateExpenseBudget({ silent: true });
  const updateMut = useUpdateExpenseBudget({ silent: true });
  const deleteMut = useDeleteExpenseBudget();
  // 복사 전용 — 실패는 아래 스낵바("…가져오지 못했어요 + 다시 시도")가 알린다. 서버 원문 전역 토스트는 끈다
  const copyCreateMut = useCreateExpenseBudget({ silent: true });
  const copyUpdateMut = useUpdateExpenseBudget({ silent: true });
  const latestBudgets = useLatestExpenseBudgets();
  const snackbar = useSnackbar();

  const [editing, setEditing] = useState<ExpenseBudget | "new" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ExpenseBudget | null>(
    null,
  );
  const [editMonthly, setEditMonthly] = useState(false);
  // 총 예산 삭제 확인창 — 지울 대상은 그때의 총 예산 하나다(달을 넘기면 다른 예산이라 연 순간의 값을 쥔다)
  const [confirmTotalDelete, setConfirmTotalDelete] =
    useState<ExpenseBudget | null>(null);
  const [confirmCopy, setConfirmCopy] = useState(false);

  const budgetList = budgets ?? EMPTY_BUDGETS;
  const categoryList: ExpenseCategory[] = categories ?? EMPTY_CATEGORIES;

  // 월 전체 예산 = categoryRowId === null 인 항목
  const monthlyBudget = useMemo(
    () => budgetList.find((b) => b.categoryRowId === null) ?? null,
    [budgetList],
  );
  const monthlyLimit = monthlyBudget?.budgetAmount ?? 0;

  // 카테고리별 예산 (categoryRowId !== null)
  const categoryBudgets = useMemo(
    () => budgetList.filter((b) => b.categoryRowId !== null),
    [budgetList],
  );

  // 예산 추가 가능 카테고리 = EXPENSE top-level(BudgetFormDialog 의 selectable 과 동일).
  // 전부 예산 보유 시 "예산 추가" 버튼 비활성화.
  const allCategoriesBudgeted = useMemo(() => {
    const top = categoryList.filter(
      (c) => c.expenseType === "EXPENSE" && c.parentRowId == null,
    );
    const used = new Set(categoryBudgets.map((b) => b.categoryRowId));
    return top.length > 0 && top.every((c) => used.has(c.rowId));
  }, [categoryList, categoryBudgets]);

  // 카테고리별 실제 사용 금액: monthlySummary.categoryBreakdown 을 categoryRowId + 부모 카테고리(roll-up) 기준으로 집계
  const spentByCategory = useMemo(() => {
    const map = new Map<number, number>();
    const breakdown = monthlySummary?.categoryBreakdown ?? [];
    for (const item of breakdown) {
      // 미분류는 특정 카테고리가 없으니 카테고리 예산에서 빼지 않는다 —
      // 전체 예산(카테고리 없는 예산)에서만 차감된다(서버도 같은 규칙).
      if (item.categoryRowId == null) continue;
      map.set(
        item.categoryRowId,
        (map.get(item.categoryRowId) ?? 0) + item.totalAmount,
      );
      // 부모에도 누적 (예: 예산은 부모 카테고리에 걸려 있을 수 있음)
      if (item.parentCategoryRowId != null) {
        map.set(
          item.parentCategoryRowId,
          (map.get(item.parentCategoryRowId) ?? 0) + item.totalAmount,
        );
      }
    }
    return map;
  }, [monthlySummary]);

  const totalAssigned = useMemo(
    () => categoryBudgets.reduce((s, b) => s + b.budgetAmount, 0),
    [categoryBudgets],
  );
  const totalSpent = monthlySummary?.totalExpense ?? 0;
  const remaining = monthlyLimit - totalAssigned;

  const categoryMap = useMemo(() => {
    const m = new Map<number, ExpenseCategory>();
    categoryList.forEach((c) => m.set(c.rowId, c));
    return m;
  }, [categoryList]);

  const loading = loadingBudgets || loadingCategories || loadingSummary;
  // 질의 하나라도 내용 없이 실패하면 0원 · 빈 목록으로 보이지 않게 실패 한 곳으로(I-08 23)
  // 실패 자리에서 다시 받는 동안도 실패 그대로 + 버튼 로딩(loadFailed)
  const managerQs = [budgetsQ, categoriesQ, summaryQ];
  const failedQs = managerQs.filter(loadFailed);

  // 폼 저장 실패 상태 — 열 때 · 닫을 때 · 다시 저장할 때 비운다(이전 실패가 새 폼에 비치지 않게)
  useSaveFailAfterLeave(t("edit.saveFailed"), [createMut, updateMut]);
  const saveFailed = createMut.isError || updateMut.isError;
  const saveError = createMut.error ?? updateMut.error;
  const clearSaveError = () => {
    createMut.reset();
    updateMut.reset();
  };

  // 이중 제출 가드 — 같은 프레임의 두 번째 누름은 렌더 전 클로저라 isPending 이 아직 false 다. 누르는 순간 켜고 끝나면(성공 · 실패) 끈다
  const savingRef = useRef(false);
  const settle = { onSettled: () => (savingRef.current = false) };

  const saveCategoryBudget = (draft: BudgetDraft) => {
    // 이중 제출은 요청 앞에서 막는다
    if (savingRef.current) return;
    savingRef.current = true;
    clearSaveError();
    const existing = editing !== "new" && editing ? editing : null;
    if (existing) {
      updateMut.mutate(
        { id: existing.rowId, budgetAmount: draft.budgetAmount },
        { ...settle, onSuccess: () => setEditing(null) },
      );
    } else {
      // 새 카테고리 예산 생성 — 중복 시 update
      const dup = categoryBudgets.find(
        (b) => b.categoryRowId === draft.categoryRowId,
      );
      if (dup) {
        updateMut.mutate(
          { id: dup.rowId, budgetAmount: draft.budgetAmount },
          { ...settle, onSuccess: () => setEditing(null) },
        );
      } else {
        createMut.mutate(
          {
            categoryRowId: draft.categoryRowId,
            budgetAmount: draft.budgetAmount,
            budgetYear: year,
            budgetMonth: month,
          },
          { ...settle, onSuccess: () => setEditing(null) },
        );
      }
    }
  };

  const saveMonthlyBudget = (value: number) => {
    if (savingRef.current) return;
    savingRef.current = true;
    clearSaveError();
    if (monthlyBudget) {
      updateMut.mutate(
        { id: monthlyBudget.rowId, budgetAmount: value },
        { ...settle, onSuccess: () => setEditMonthly(false) },
      );
    } else {
      createMut.mutate(
        {
          categoryRowId: null,
          budgetAmount: value,
          budgetYear: year,
          budgetMonth: month,
        },
        { ...settle, onSuccess: () => setEditMonthly(false) },
      );
    }
  };

  type PrevBudget = ExpenseBudget;
  type MadeBudget = Pick<ExpenseBudget, "rowId" | "budgetAmount">;
  // 지난달 항목을 이번 달로 옮긴다 — 겹치면 값을 덮고 아니면 새로 만든다. 일부만 실패하면 실패한 것만 "다시 시도" 로 다시 한다
  // (이미 만든 것과 겹친다고 확인창을 다시 열지 않는다). created 는 지금까지 새로 만든 예산 — 되돌리기가 모두 지운다.
  // undoable 은 겹침 없이 시작한 복사 — 덮어쓴 복사에는 되돌리기를 두지 않는다. 실패 알림이 먼저, 다 끝난 뒤 "가져왔어요"(한 번에 하나)
  const runCopy = async (
    entries: PrevBudget[],
    created: MadeBudget[],
    undoable: boolean,
    existingByKey: Map<string, ExpenseBudget>,
    retried: boolean,
    // 지금까지 하나라도 가져왔나 — 하나도 못 가져왔으면 "가져왔어요" 라고 하지 않는다
    anyCopied: boolean,
  ) => {
    const before = new Set(Array.from(existingByKey.values(), (x) => x.rowId));
    const results = await Promise.allSettled(
      entries.map((p) => {
        const exists = existingByKey.get(`${p.categoryRowId ?? "overall"}`);
        return exists
          ? copyUpdateMut
              .mutateAsync({ id: exists.rowId, budgetAmount: p.budgetAmount })
              .then(() => null)
          : copyCreateMut
              .mutateAsync({
                categoryRowId: p.categoryRowId ?? null,
                budgetAmount: p.budgetAmount,
                budgetYear: year,
                budgetMonth: month,
              })
              // 서버는 upsert 라 같은 키가 있으면 그 행의 rowId 를 돌려준다. 복사 직전 목록에 있던 행은 "이번에 만든 것" 이 아니므로 되돌리기 대상에서 뺀다
              .then((made) =>
                before.has(made.rowId)
                  ? null
                  : { rowId: made.rowId, budgetAmount: p.budgetAmount },
              );
      }),
    );
    const failed = entries.filter((_, i) => results[i]?.status === "rejected");
    const made = [
      ...created,
      ...results.flatMap((r) =>
        r.status === "fulfilled" && r.value != null ? [r.value] : [],
      ),
    ];
    const copied = anyCopied || failed.length < entries.length;
    if (failed.length > 0) {
      copyFailed(failed, made, undoable, existingByKey, copied);
      return;
    }
    if (!copied) return;
    if (undoable) {
      snackbar.show({
        message: t("copiedDone"),
        action: { label: t("copyUndo"), onClick: () => void undoCopy(made) },
      });
    } else if (retried) {
      snackbar.show({ message: t("copiedDone") });
    }
  };
  const copyFailed = (
    failed: PrevBudget[],
    created: MadeBudget[],
    undoable: boolean,
    existingByKey: Map<string, ExpenseBudget>,
    anyCopied: boolean,
  ) =>
    snackbar.show({
      message: t("copyPartial", { count: failed.length }),
      tone: "critical",
      action: {
        label: tCommon("retry"),
        onClick: () =>
          void retryCopy(failed, created, undoable, existingByKey, anyCopied),
      },
    });
  // [다시 시도] 는 처음 누를 때 본 것에만 듣는다 — 그 뒤 새로 넣거나 바꾸거나 지운 예산은 건드리지 않게 지금 서버 값을 먼저 받아
  // 그때와 같은 것만 다시 보낸다(서버는 upsert 라 묻지 않고 덮는다). 받지 못하면 보내지 않고 같은 띠를 다시 띄운다
  const retryCopy = async (
    failed: PrevBudget[],
    created: MadeBudget[],
    undoable: boolean,
    existingByKey: Map<string, ExpenseBudget>,
    anyCopied: boolean,
  ) => {
    let latest: ExpenseBudget[];
    try {
      latest = await latestBudgets({ year, month });
    } catch {
      copyFailed(failed, created, undoable, existingByKey, anyCopied);
      return;
    }
    const latestOf = (p: PrevBudget) =>
      latest.find(
        (b) => (b.categoryRowId ?? null) === (p.categoryRowId ?? null),
      );
    // 이미 지난달 값이다 — 응답만 끊기고 저장됐다. 누가 넣었는지 가릴 수 없어 지우지 않으므로, 다 돌리지 못하는 되돌리기는 두지 않는다
    const done = failed.filter(
      (p) => latestOf(p)?.budgetAmount === p.budgetAmount,
    );
    const untouched = failed.filter((p) => {
      const was = existingByKey.get(`${p.categoryRowId ?? "overall"}`);
      const is = latestOf(p);
      return (
        !done.includes(p) &&
        is?.rowId === was?.rowId &&
        is?.budgetAmount === was?.budgetAmount
      );
    });
    await runCopy(
      untouched,
      created,
      undoable && done.length === 0,
      existingByKey,
      true,
      anyCopied || done.length > 0,
    );
  };
  const startCopy = async (undoable: boolean) => {
    const prevList = prevBudgetsQ.data ?? [];
    if (prevList.length === 0 || budgetsQ.data === undefined) return;
    const existingByKey = new Map<string, ExpenseBudget>();
    for (const b of budgetList)
      existingByKey.set(`${b.categoryRowId ?? "overall"}`, b);
    await runCopy(prevList, [], undoable, existingByKey, false, false);
  };

  // 겹치는 것이 없는 복사 — 잃는 것이 없어 묻지 않고 바로 하고, Snackbar 의 "되돌리기" 로 돌린다(alert-dialog.md 되돌릴 수 있는 일)
  const [copying, setCopying] = useState(false);
  const undoFailed = (left: MadeBudget[]) =>
    snackbar.show({
      message: t("copyUndoFailed", { count: left.length }),
      tone: "critical",
      action: { label: tCommon("retry"), onClick: () => void undoCopy(left) },
    });
  // 가져온 그대로인 것만 지운다 — 알림이 떠 있는 사이 금액을 바꾼 예산은 남긴다. 지금 값을 받지 못하면 하나도 지우지 않는다
  const undoCopy = async (made: MadeBudget[]) => {
    let latest: ExpenseBudget[];
    try {
      latest = await latestBudgets({ year, month });
    } catch {
      undoFailed(made);
      return;
    }
    const same = made.filter((m) =>
      latest.some(
        (b) => b.rowId === m.rowId && b.budgetAmount === m.budgetAmount,
      ),
    );
    const results = await Promise.allSettled(
      same.map((m) => deleteMut.mutateAsync(m.rowId)),
    );
    // 404 는 이미 지워진 것(다른 곳에서 지웠다) — 되돌리려던 결과와 같으므로 실패로 세지 않는다. 진짜 실패만 남긴다
    const left = same.filter((_, i) => {
      const r = results[i];
      return r?.status === "rejected" && !isHttpStatus(r.reason, 404);
    });
    // 조용히 반만 지워지지 않게 — 남은 것만 다시 지운다
    if (left.length > 0) undoFailed(left);
  };
  const copyDirect = async () => {
    setCopying(true);
    try {
      await startCopy(true);
    } finally {
      setCopying(false);
    }
  };

  // 확인창이 대상을 이름으로 짚는다 — 줄 이름과 같은 값(spec alert-dialog.md "대상은 이름으로")
  const deleteName = (b: ExpenseBudget) =>
    (b.categoryRowId != null
      ? categoryMap.get(b.categoryRowId)?.categoryName
      : null) ??
    b.categoryName ??
    t("manager.categoryFallback", { id: b.categoryRowId });

  // 이번 달에 이미 있어 지난달 값으로 바뀌는 예산 수 — 0 이면 잃는 것이 없다(alert-dialog.md:99 잃는 확정은 criticalSolid)
  const overwriteCount = (prevBudgetsQ.data ?? []).filter((p) =>
    budgetList.some(
      (x) => (x.categoryRowId ?? "overall") === (p.categoryRowId ?? "overall"),
    ),
  ).length;

  // 실패는 확인창을 닫고 Snackbar 로 — 창 위에 겹치지 않는다. "다시 시도" 는 같은 확정을 다시 한다
  const deleteFailed = (b: ExpenseBudget) =>
    snackbar.show({
      message: t("deleteFailed"),
      tone: "critical",
      action: {
        label: tCommon("retry"),
        onClick: async () => {
          if (await isRowGone(["expense-budget", b.rowId])) return;
          deleteMut.mutateAsync(b.rowId).catch(() => deleteFailed(b));
        },
      },
    });

  const submitting =
    createMut.isPending || updateMut.isPending || deleteMut.isPending;

  const hasMonthly = monthlyBudget != null;
  const overAllocated = hasMonthly && remaining < 0;

  const copyButton = (
    <Button
      type="button"
      variant={mobile ? "neutralWeak" : "neutralOutline"}
      size="small"
      onClick={() =>
        overwriteCount > 0 ? setConfirmCopy(true) : void copyDirect()
      }
      disabled={
        copying ||
        // 겹침 판정은 이번 달 질의의 값으로 한다 — 값이 있을 때만 켠다(로딩 · 실패 중엔 겹침 0 으로 보여 확인창 없이 덮어쓴다)
        budgetsQ.data === undefined ||
        prevBudgetsQ.isLoading ||
        (prevBudgetsQ.data?.length ?? 0) === 0
      }
      title={
        mobile
          ? undefined
          : (prevBudgetsQ.data?.length ?? 0) === 0
            ? t("manager.noPrevBudget")
            : t("manager.copyPrevTitle")
      }
    >
      <Copy aria-hidden />
      {t("copyLastMonth")}
    </Button>
  );

  const body =
    failedQs.length > 0 ? (
      mobile ? (
        <div className="flex flex-1 flex-col px-x6 pb-x6 pt-x3">
          <BandFailure title={t("manager.loadFailed")} query={managerQs} />
        </div>
      ) : (
        // 데스크톱 — 회색 바닥 위에 바로 두지 않고 머리 없는 카드 한 장(높이는 내용만큼 — 가계부 거래 카드 실패와 같은 꼴)
        <Card>
          <BandFailure title={t("manager.loadFailed")} query={managerQs} />
        </Card>
      )
    ) : loading ? (
      <ManagerSkeleton mobile={mobile} />
    ) : (
      <>
        <TotalArea
          mobile={mobile}
          month={month}
          monthlyBudget={monthlyBudget}
          monthlyLimit={monthlyLimit}
          totalSpent={totalSpent}
          totalAssigned={totalAssigned}
          remaining={remaining}
          overAllocated={overAllocated}
          onEdit={() => setEditMonthly(true)}
          disabled={loading}
        />
        <CategoryArea
          mobile={mobile}
          categoryBudgets={categoryBudgets}
          categoryMap={categoryMap}
          spentByCategory={spentByCategory}
          allCategoriesBudgeted={allCategoriesBudgeted}
          loading={loading}
          onAdd={() => setEditing("new")}
          onEdit={setEditing}
          onDelete={setConfirmDelete}
        />
      </>
    );

  return (
    <>
      {mobile ? (
        // 폰 — 흰 면 하나(I-08 18). 달 줄이 맨 위, 카드 · 선 · 띠 없음. 좌우 24 는 구역이 갖는다
        // 실패면 세로 flex 로 남은 높이를 채운다 — 실패가 달 줄 아래 남은 자리의 가운데에 선다(result-section.md "놓인 자리의 가운데")
        <div
          data-slot="budget-manager-phone"
          className={cn(failedQs.length > 0 && "flex flex-1 flex-col")}
        >
          <MonthBar
            monthKey={monthKey}
            onChange={setMonthKey}
            right={copyButton}
          />
          <div
            className={cn(
              "pt-x3",
              failedQs.length > 0 && "flex flex-1 flex-col",
            )}
          >
            {body}
          </div>
        </div>
      ) : (
        <ManagerShell>
          {/* 제목 줄 오른쪽은 비운다 — 달 고르기 · 지난달 복사는 본문 위 도구 줄(S4 · I-16 36).
              1024 에서 달 글이 두 줄로 접히던 자리다. 제목 줄 ↔ 도구 줄 ↔ 첫 카드 16 */}
          <ManagerHead
            title={t("manager.title")}
            description={t("manager.description")}
          />
          <div data-slot="budget-tools" className="flex items-center">
            <MonthControls monthKey={monthKey} onChange={setMonthKey} />
            <div className="ml-auto">{copyButton}</div>
          </div>
          {body}
        </ManagerShell>
      )}

      {editing && (
        <BudgetFormDialog
          kind="category"
          budget={editing === "new" ? null : editing}
          month={month}
          categories={categoryList}
          existing={categoryBudgets}
          onClose={() => {
            clearSaveError();
            setEditing(null);
          }}
          onSave={saveCategoryBudget}
          onDelete={() => {
            // 밀기의 [삭제] 와 같은 확인창 하나 — 수정 폼을 닫고 확인한다
            const budget = editing;
            clearSaveError();
            setEditing(null);
            if (budget && budget !== "new") setConfirmDelete(budget);
          }}
          submitting={submitting}
          saveFailed={saveFailed}
          saveError={saveError}
        />
      )}
      {editMonthly && (
        <BudgetFormDialog
          kind="total"
          budget={monthlyBudget}
          month={month}
          categories={categoryList}
          existing={categoryBudgets}
          onClose={() => {
            clearSaveError();
            setEditMonthly(false);
          }}
          onSave={(draft) => saveMonthlyBudget(draft.budgetAmount)}
          onDelete={() => {
            // 카테고리 예산과 같은 흐름 — 수정 폼을 닫고 확인창 하나
            clearSaveError();
            setEditMonthly(false);
            setConfirmTotalDelete(monthlyBudget);
          }}
          submitting={submitting}
          saveFailed={saveFailed}
          saveError={saveError}
        />
      )}
      {confirmDelete && (
        <AlertConfirm
          title={t("deleteTitle", { name: deleteName(confirmDelete) })}
          message={t("deleteMessage")}
          confirmLabel={tCommon("delete")}
          onConfirm={() => deleteMut.mutateAsync(confirmDelete.rowId)}
          onError={() => deleteFailed(confirmDelete)}
          onClose={() => setConfirmDelete(null)}
        />
      )}
      {confirmTotalDelete && (
        <AlertConfirm
          title={t("deleteTotalTitle", {
            month,
            monthName: formatMonthShort(month),
          })}
          message={t("deleteTotalMessage")}
          confirmLabel={tCommon("delete")}
          // 지운 뒤 초점은 폼을 연 글 버튼([수정] → [예산 설정], 같은 요소)으로 — 확인창의 닫힌 뒤 초점 길이 정한다(focusOpener)
          onConfirm={() => deleteMut.mutateAsync(confirmTotalDelete.rowId)}
          onError={() => deleteFailed(confirmTotalDelete)}
          onClose={() => setConfirmTotalDelete(null)}
        />
      )}
      {confirmCopy && (
        <AlertConfirm
          title={t("copyTitle")}
          message={t("copyOverwriteMessage", { count: overwriteCount })}
          confirmLabel={t("copy")}
          tone="criticalSolid"
          onConfirm={() => startCopy(false)}
          // startCopy 는 실패를 스스로 잡아 스낵바(+ 다시 시도)로 알린다 — 여기까지 던지지 않는다
          onError={() => {}}
          onClose={() => setConfirmCopy(false)}
        />
      )}
    </>
  );
}

// ── 총 예산 ─────────────────────────────────────────────────────
function TotalArea({
  mobile,
  month,
  monthlyBudget,
  monthlyLimit,
  totalSpent,
  totalAssigned,
  remaining,
  overAllocated,
  onEdit,
  disabled,
}: {
  mobile: boolean;
  month: number;
  monthlyBudget: ExpenseBudget | null;
  monthlyLimit: number;
  totalSpent: number;
  totalAssigned: number;
  remaining: number;
  overAllocated: boolean;
  onEdit: () => void;
  disabled: boolean;
}) {
  const { t } = useTranslation("budget");
  const { t: tCommon } = useTranslation("common");
  const mask = useMasked("budget.manage", "expense");
  const stats: KeyValue[] = [
    { key: "spent", name: t("manager.spent"), value: mask(won(totalSpent)) },
    {
      key: "assigned",
      name: t("manager.assigned"),
      value: mask(won(totalAssigned)),
    },
    {
      key: "assignable",
      name: t("manager.assignable"),
      // 0 은 부호 없이 "0원" · 기본 색(+ 와 brand 는 짝)
      value: mask(plusOf(remaining) + won(Math.abs(remaining))),
      tone: remaining < 0 ? "critical" : remaining > 0 ? "brand" : "default",
    },
  ];
  const content = (
    <>
      <div className="flex items-center justify-between gap-x2">
        <Eyebrow>
          {t("manager.monthlyTotal", {
            month,
            monthName: formatMonthShort(month),
          })}
        </Eyebrow>
        <Button
          type="button"
          variant="ghost"
          ghostColor="neutralMuted"
          size="small"
          className="-my-x2 -mr-x3_5"
          onClick={onEdit}
          disabled={disabled}
        >
          {monthlyBudget ? tCommon("edit") : t("manager.setBudget")}
        </Button>
      </div>
      {monthlyBudget ? (
        <>
          <BigAmount className="mt-x3" value={mask(won(monthlyLimit))} />
          <MeterBar
            className="mt-x4"
            label={t("manager.monthlyTotal", {
              month,
              monthName: formatMonthShort(month),
            })}
            value={totalSpent}
            max={monthlyLimit}
            formatValue={(n) => mask(won(n))}
            amountsHidden={mask.hidden}
          />
        </>
      ) : (
        <p className="m-0 mt-x3 text-t5 text-fg-neutral-subtle">
          {t("manager.notSet")}
        </p>
      )}
    </>
  );
  const alert = overAllocated ? (
    <Callout tone="critical">
      {t("manager.overCap", { amount: mask(won(Math.abs(remaining))) })}
    </Callout>
  ) : null;
  if (mobile) {
    return (
      <section data-section="total">
        <div className="px-x6">{content}</div>
        <KeyValueRows
          className="mt-x3 [&_[data-slot=list-content]]:py-x2"
          items={stats}
        />
        {alert && <div className="px-x6 pt-x3">{alert}</div>}
        <div className={alert ? "pb-x6" : "pb-x4"} />
      </section>
    );
  }
  return (
    <Card>
      <CardContent className="gap-0">
        {content}
        <StatGrid items={stats} />
        {alert && <div className="pt-x3">{alert}</div>}
      </CardContent>
    </Card>
  );
}

// ── 카테고리별 예산 ─────────────────────────────────────────────
function CategoryArea({
  mobile,
  categoryBudgets,
  categoryMap,
  spentByCategory,
  allCategoriesBudgeted,
  loading,
  onAdd,
  onEdit,
  onDelete,
}: {
  mobile: boolean;
  categoryBudgets: ExpenseBudget[];
  categoryMap: Map<number, ExpenseCategory>;
  spentByCategory: Map<number, number>;
  allCategoriesBudgeted: boolean;
  loading: boolean;
  onAdd: () => void;
  onEdit: (b: ExpenseBudget) => void;
  onDelete: (b: ExpenseBudget) => void;
}) {
  const { t } = useTranslation("budget");
  const { t: tCommon } = useTranslation("common");
  const mask = useMasked("budget.manage", "expense");
  const title = (
    <ListTitle
      id="budget-manage-list-title"
      first={!mobile}
      action={{
        label: t("addBudget"),
        onClick: onAdd,
        disabled: loading || allCategoriesBudgeted,
        title: allCategoriesBudgeted
          ? t("manager.allBudgetedTooltip")
          : undefined,
      }}
    >
      {t("manager.categoryBudgets", { count: categoryBudgets.length })}
    </ListTitle>
  );
  const rows =
    categoryBudgets.length === 0 ? (
      <div className="px-x6 pb-x3">
        <BandEmpty>{t("manager.emptyCategory")}</BandEmpty>
      </div>
    ) : (
      <List aria-labelledby="budget-manage-list-title">
        {categoryBudgets.map((b) => {
          const catId = b.categoryRowId as number;
          const cat = categoryMap.get(catId);
          const palette = getPaletteByColor(cat?.color);
          const spent = spentByCategory.get(catId) ?? 0;
          const limitAmt = b.budgetAmount;
          const over = spent > limitAmt;
          const label =
            cat?.categoryName ??
            b.categoryName ??
            t("manager.categoryFallback", { id: catId });
          // 폰은 밀면 수정 · 삭제가 바로 나온다. 탭은 그대로 수정으로 — 스와이프는 지름길이지 유일한 경로가 아니다(swipe-actions.md · WCAG 2.1.1).
          const swipeActions: SwipeAction[] = [
            {
              label: tCommon("edit"),
              icon: <Pencil />,
              kind: "primary",
              onSelect: () => onEdit(b),
            },
            {
              label: tCommon("delete"),
              icon: <Trash2 />,
              kind: "destructive",
              // ds 밀기는 묻지 않는다 — 화면이 ds Alert Dialog 를 띄운다(삭제 버튼 · 수정 폼의 [삭제] 와 같은 확인창)
              onSelect: () => onDelete(b),
            },
          ];
          const common = {
            prefix: (
              <ListTile
                style={{ background: palette.bg, color: palette.color }}
              >
                <Icon name={cat?.icon ?? "tag"} size={20} />
              </ListTile>
            ),
            title: label,
            detail: (
              <span className={over ? "text-fg-critical" : undefined}>
                {over
                  ? t("manager.overLimitAmt", {
                      amount: mask(won(spent - limitAmt)),
                    })
                  : t("remainingAmt", {
                      amount: mask(won(Math.max(0, limitAmt - spent))),
                    })}
              </span>
            ),
          };
          const values = (
            <StackedAmount
              main={mask(won(spent))}
              sub={mask(won(limitAmt))}
              critical={over}
            />
          );
          return (
            <BarredItem
              key={b.rowId}
              wrap={(inner) => (
                <SwipeActions
                  rowLabel={label}
                  enabled={mobile}
                  actions={swipeActions}
                >
                  {inner}
                </SwipeActions>
              )}
              row={
                // 줄을 누르면 수정 — 폰 · 데스크톱 같다. 삭제는 수정 폼 바닥 왼쪽 [삭제](list.md "줄의 동작은 들어간 화면에" ·
                // menu.md "줄의 동작"). 줄 끝에 수정 · 삭제 아이콘을 늘어놓지 않는다
                <ListButtonItem
                  as="div"
                  align="top"
                  {...common}
                  suffix={values}
                  onClick={() => onEdit(b)}
                />
              }
              bar={
                <MeterBar
                  label={t("budgetName", { name: label })}
                  value={spent}
                  max={limitAmt}
                  formatValue={(n) => mask(won(n))}
                  amountsHidden={mask.hidden}
                />
              }
            />
          );
        })}
      </List>
    );
  if (mobile) {
    return (
      <section data-section="list" className="pb-x3">
        {title}
        {rows}
      </section>
    );
  }
  return (
    <Card body="list">
      {title}
      {rows}
    </Card>
  );
}

/** 불러오는 중 — 달 줄 · 틀은 그대로, 값 자리만 스켈레톤(총 예산 구역 + 목록 줄) */
function ManagerSkeleton({ mobile }: { mobile: boolean }) {
  // 맨 위 합계 — 화면 전체를 대신해 기다리는 첫 영역이라 5초 오래 걸림 글을 화면에 둔다(앱 budget_settings 와 같다).
  // 아래 키-값 · 줄은 부속(알림만)
  const total = (
    <LoadingRegion
      pending
      showSlowText
      fallback={
        <div aria-hidden>
          <Skeleton text="t3" className="w-1/4" />
          <Skeleton text="t9" radius="8" className="mt-x3 w-1/2" />
          <Skeleton className="mt-x4 h-[8px] w-full" radius="full" />
        </div>
      }
    />
  );
  const rows = (
    <div aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <div key={i}>
          <div className="flex items-center gap-x3 px-x6 py-x3">
            <Skeleton radius="12" className="size-x10 shrink-0" />
            <div className="flex min-w-0 flex-1 flex-col gap-x0_5">
              <Skeleton text="t5" className="w-1/2" />
              <Skeleton text="t3" className="w-1/3" />
            </div>
            <Skeleton text="t5" className="w-x10 shrink-0" />
          </div>
          <div className="px-x6 pb-x3 pt-x1">
            <Skeleton className="h-[8px] w-full" radius="full" />
          </div>
        </div>
      ))}
    </div>
  );
  if (mobile) {
    return (
      <>
        <div className="px-x6">{total}</div>
        <KeyValueSkeleton rows={3} />
        <div className="pb-x4" />
        {rows}
      </>
    );
  }
  return (
    <>
      <Card>
        <CardContent className="gap-0">{total}</CardContent>
      </Card>
      <Card body="list">{rows}</Card>
    </>
  );
}
