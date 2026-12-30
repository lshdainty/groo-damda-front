// 카테고리 고르기 — 거래 추가(pick-bodies) · 거래 나누기(split-parts)도 반복 · 프리셋의 CategoryPickList 와 같은 결과
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ExpenseCategory } from "@/entities/expense";
import type { TxForm } from "../model/use-tx-form";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

const { CategoryPickBody } = await import("./pick-bodies");
const { LeafCategoryPick } = await import("./split-parts");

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

const loaded = {
  data: [],
  isError: false,
  isFetching: false,
  isFetchedAfterMount: true,
  refetch: () => Promise.resolve(),
};

const MIXED = [
  cat(1, "카페"),
  cat(2, "식비", { hasChildren: true }),
  cat(3, "점심", { parentRowId: 2 }),
  cat(4, "선물"),
  cat(5, "차량", { hasChildren: true }),
  cat(6, "주유", { parentRowId: 5 }),
  cat(7, "여행"),
];
const NO_TOP = [
  cat(2, "식비", { hasChildren: true }),
  cat(3, "점심", { parentRowId: 2 }),
];
const ALL_TOP = [cat(1, "카페"), cat(4, "선물")];

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const renderAdd = (categories: ExpenseCategory[]) =>
  act(() =>
    root.render(
      <CategoryPickBody
        f={
          {
            categoriesQ: loaded,
            categories,
            type: "EXPENSE",
            categoryRowId: null,
            setCategoryRowId: vi.fn(),
            clearPresetMark: vi.fn(),
          } as unknown as TxForm
        }
        close={vi.fn()}
      />,
    ),
  );
const renderSplit = (categories: ExpenseCategory[]) =>
  act(() =>
    root.render(
      <LeafCategoryPick
        categories={categories}
        type="EXPENSE"
        value={null}
        categoriesQuery={loaded}
        onPick={vi.fn()}
      />,
    ),
  );

/** 목록마다 [읽는 이름(이은 제목의 글), 줄 글] */
const groups = () =>
  Array.from(container.querySelectorAll<HTMLElement>("ul")).map((ul) => [
    document.getElementById(ul.getAttribute("aria-labelledby") ?? "")
      ?.textContent ?? null,
    Array.from(ul.querySelectorAll("[data-slot=list-body]")).map(
      (r) => r.textContent,
    ),
  ]);

describe.each([
  ["거래 추가 · 수정(pick-bodies)", renderAdd],
  ["거래 나누기(split-parts)", renderSplit],
])("카테고리 고르기 — %s", (_, render) => {
  it("최상위마다 제 묶음 — 하위 없는 최상위는 제 이름 제목 + 같은 이름 줄, 정한 순서 그대로", () => {
    render(MIXED);
    expect(groups()).toEqual([
      ["카페", ["카페"]],
      ["식비", ["점심"]],
      ["선물", ["선물"]],
      ["차량", ["주유"]],
      ["여행", ["여행"]],
    ]);
    const hs = Array.from(container.querySelectorAll<HTMLElement>("h3"));
    expect(hs[0]!.className).not.toContain("mt-x4");
    for (const h of hs.slice(1)) expect(h.className).toContain("mt-x4");
  });

  it("하위 없는 최상위가 없으면 하위 있는 묶음만", () => {
    render(NO_TOP);
    expect(groups()).toEqual([["식비", ["점심"]]]);
  });

  it("전부 하위 없는 최상위면 저마다 제목 + 같은 이름 줄", () => {
    render(ALL_TOP);
    expect(groups()).toEqual([
      ["카페", ["카페"]],
      ["선물", ["선물"]],
    ]);
  });

  it("읽는 이름은 보이는 제목뿐 — aria-label 이 없다", () => {
    render(MIXED);
    expect(container.querySelectorAll("[aria-label]")).toHaveLength(0);
  });
});
