// 카테고리 고르기 묶음 — 최상위 카테고리마다 제 묶음(제목 = 그 이름). 하위가 있으면 하위 줄, 없으면 같은 이름의 줄 하나.
// 하위 없는 최상위를 한데 모으거나 맨 위로 올리지 않는다 — 사용자가 정한 순서 그대로.
import { describe, expect, it } from "vitest";
import type { ExpenseCategory } from "../model/types";
import { groupCategoriesForPick } from "./category-pick-groups";

const cat = (
  rowId: number,
  categoryName: string,
  o: Partial<ExpenseCategory> = {},
): ExpenseCategory =>
  ({
    rowId,
    categoryName,
    icon: "tag",
    color: "#2c70bf",
    expenseType: "EXPENSE",
    sortOrder: rowId,
    parentRowId: null,
    hasChildren: false,
    ...o,
  }) as ExpenseCategory;

/** [제목, 줄 이름들] */
const shape = (g: ReturnType<typeof groupCategoriesForPick>) =>
  g.map((x) => [x.parent.categoryName, x.rows.map((r) => r.categoryName)]);

describe("groupCategoriesForPick", () => {
  it("하위 없는 최상위가 중간에 섞여도 정한 순서 그대로 — 저마다 제 묶음에 같은 이름 줄 하나", () => {
    const g = groupCategoriesForPick(
      [
        cat(1, "카페", { sortOrder: 1 }),
        cat(2, "식비", { sortOrder: 2, hasChildren: true }),
        cat(3, "점심", { sortOrder: 1, parentRowId: 2 }),
        cat(4, "선물", { sortOrder: 3 }),
        cat(5, "차량", { sortOrder: 4, hasChildren: true }),
        cat(6, "주유", { sortOrder: 1, parentRowId: 5 }),
        cat(7, "여행", { sortOrder: 5 }),
        cat(8, "배달", { sortOrder: 2, parentRowId: 2 }),
      ],
      "EXPENSE",
    );
    expect(shape(g)).toEqual([
      ["카페", ["카페"]],
      ["식비", ["점심", "배달"]],
      ["선물", ["선물"]],
      ["차량", ["주유"]],
      ["여행", ["여행"]],
    ]);
    // 하위 없는 최상위의 줄은 그 카테고리 자신이다(고르면 그 rowId)
    expect(g[0]!.rows[0]!.rowId).toBe(1);
  });

  it("하위 없는 최상위가 하나도 없으면 하위 있는 묶음만", () => {
    const g = groupCategoriesForPick(
      [cat(2, "식비"), cat(3, "점심", { parentRowId: 2 })],
      "EXPENSE",
    );
    expect(shape(g)).toEqual([["식비", ["점심"]]]);
  });

  it("전부 하위 없는 최상위면 저마다 제목 + 같은 이름 줄", () => {
    const g = groupCategoriesForPick(
      [cat(1, "카페"), cat(2, "선물")],
      "EXPENSE",
    );
    expect(shape(g)).toEqual([
      ["카페", ["카페"]],
      ["선물", ["선물"]],
    ]);
  });

  it("지금 종류만 — 다른 종류의 카테고리는 빠진다", () => {
    const g = groupCategoriesForPick(
      [cat(1, "카페"), cat(4, "월급", { expenseType: "INCOME" })],
      "INCOME",
    );
    expect(shape(g)).toEqual([["월급", ["월급"]]]);
  });

  it("카테고리가 없으면 빈 목록", () => {
    expect(groupCategoriesForPick([], "EXPENSE")).toEqual([]);
  });
});
