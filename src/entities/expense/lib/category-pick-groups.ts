import type { ExpenseCategory } from "../model/types";

/** 카테고리 고르기의 묶음 하나 — 제목(최상위 카테고리)과 그 아래 고르는 줄 */
export interface CategoryPickGroup {
  /** 묶음 제목 — 최상위 카테고리 */
  parent: ExpenseCategory;
  /** 고르는 줄 — 하위가 있으면 하위들, 없으면 그 최상위 자신 하나(제목 "여행" + 줄 "여행") */
  rows: ExpenseCategory[];
}

/**
 * 카테고리 고르기(거래 추가 · 수정, 반복, 프리셋, 거래 나누기)의 묶음 — 지금 종류의 최상위마다 제 묶음이다.
 * 하위가 있는 최상위는 고를 수 없어(서버 `EXPENSE_CATEGORY_NOT_LEAF`) 제목만이고 하위를 고른다.
 * 하위가 없는 최상위도 제 이름의 제목 아래 같은 이름의 줄 하나로 둔다 — 제목 없이 이어지면 바로 위 묶음의 하위로 읽힌다.
 * 한데 모으거나 맨 위로 올리지 않는다. 묶음 · 줄 차례는 사용자가 정한 순서(sortOrder) 그대로다.
 */
export function groupCategoriesForPick(
  categories: readonly ExpenseCategory[],
  /** 지금 종류(INCOME · EXPENSE) — 이체처럼 카테고리가 없는 종류면 빈 목록 */
  kind: string,
): CategoryPickGroup[] {
  const inKind = categories
    .filter((c) => c.expenseType === kind)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return inKind
    .filter((c) => c.parentRowId == null)
    .map((parent) => {
      const kids = inKind.filter((c) => c.parentRowId === parent.rowId);
      return { parent, rows: kids.length > 0 ? kids : [parent] };
    });
}
