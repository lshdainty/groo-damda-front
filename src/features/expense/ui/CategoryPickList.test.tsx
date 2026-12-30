// 카테고리 고르기 본문(I-20 C 19) — 하위가 있는 상위는 목록 제목(고를 수 없다), 하위와 하위 없는 최상위만 고르는 줄.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ExpenseCategory } from "@/entities/expense";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

const { CategoryPickList } = await import("./CategoryPickList");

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

const cats = [
  cat(1, "식비"),
  cat(2, "교통", { hasChildren: true }),
  cat(3, "버스", { parentRowId: 2 }),
  cat(4, "월급", { expenseType: "INCOME" }),
];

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

const mount = (kind: "EXPENSE" | "INCOME", selected: number | null = null) => {
  const onPick = vi.fn();
  act(() =>
    root.render(
      <CategoryPickList
        categories={cats}
        kind={kind}
        selectedRowId={selected}
        onPick={onPick}
      />,
    ),
  );
  return onPick;
};
const rows = () =>
  Array.from(container.querySelectorAll<HTMLElement>("[data-slot=list-body]"));

const mountWith = (list: ExpenseCategory[]) => {
  act(() =>
    root.render(
      <CategoryPickList
        categories={list}
        kind="EXPENSE"
        selectedRowId={null}
        onPick={vi.fn()}
      />,
    ),
  );
};
const headers = () => Array.from(container.querySelectorAll<HTMLElement>("h3"));
const lists = () => Array.from(container.querySelectorAll<HTMLElement>("ul"));
/** 목록마다 [읽는 이름(이은 제목의 글), 줄 글] */
const groups = () =>
  lists().map((ul) => [
    document.getElementById(ul.getAttribute("aria-labelledby") ?? "")
      ?.textContent ?? null,
    Array.from(ul.querySelectorAll("[data-slot=list-body]")).map(
      (r) => r.textContent,
    ),
  ]);

const MIXED = [
  cat(1, "카페"),
  cat(2, "식비", { hasChildren: true }),
  cat(3, "점심", { parentRowId: 2 }),
  cat(4, "선물"),
  cat(5, "차량", { hasChildren: true }),
  cat(6, "주유", { parentRowId: 5 }),
  cat(7, "여행"),
];

describe("카테고리 고르기", () => {
  it("하위가 있는 상위는 제목이고 고르는 줄이 아니다 — 하위 없는 최상위는 제 이름 제목 아래 같은 이름 줄", () => {
    mount("EXPENSE");
    expect(rows().map((r) => r.textContent)).toEqual(["식비", "버스"]);
    expect(headers().map((h) => h.textContent)).toEqual(["식비", "교통"]);
  });

  it("하위 없는 최상위가 섞여도 정한 순서 그대로 — 모으거나 맨 위로 올리지 않는다", () => {
    mountWith(MIXED);
    expect(groups()).toEqual([
      ["카페", ["카페"]],
      ["식비", ["점심"]],
      ["선물", ["선물"]],
      ["차량", ["주유"]],
      ["여행", ["여행"]],
    ]);
  });

  it("하위 없는 최상위가 하나도 없으면 하위 있는 묶음만", () => {
    mountWith([
      cat(2, "식비", { hasChildren: true }),
      cat(3, "점심", { parentRowId: 2 }),
    ]);
    expect(groups()).toEqual([["식비", ["점심"]]]);
  });

  it("전부 하위 없는 최상위면 저마다 제목 + 같은 이름 줄", () => {
    mountWith([cat(1, "카페"), cat(4, "선물")]);
    expect(groups()).toEqual([
      ["카페", ["카페"]],
      ["선물", ["선물"]],
    ]);
  });

  it("목록의 읽는 이름은 보이는 제목(aria-labelledby) — 목록 · 줄에 aria-label 을 두지 않는다", () => {
    mountWith(MIXED);
    expect(lists()).toHaveLength(5);
    for (const ul of lists()) {
      expect(ul.hasAttribute("aria-label")).toBe(false);
      const id = ul.getAttribute("aria-labelledby");
      expect(id && document.getElementById(id)?.tagName).toBe("H3");
    }
    expect(container.querySelectorAll("[aria-label]")).toHaveLength(0);
  });

  it("제목은 mediumWeak h3, 둘째 묶음부터 제목 위를 16 늘리고 묶음 사이 선은 없다", () => {
    mountWith(MIXED);
    const [first, ...rest] = headers();
    expect(first!.className).not.toContain("mt-x4");
    for (const h of rest) expect(h.className).toContain("mt-x4");
    expect(headers().every((h) => h.className.includes("font-medium"))).toBe(
      true,
    );
    expect(container.querySelector("[data-slot=list-divider], hr")).toBeNull();
  });

  it("지금 종류의 카테고리만 — 수입이면 수입 것만", () => {
    mount("INCOME");
    expect(rows().map((r) => r.textContent)).toEqual(["월급"]);
  });

  it("누르면 그 카테고리를 고르고, 고른 줄은 aria-current — 하위 없는 최상위 줄은 그 자신을 고른다", () => {
    const onPick = mount("EXPENSE", 3);
    expect(rows()[1]!.getAttribute("aria-current")).toBe("true");
    act(() => rows()[0]!.click());
    expect(onPick).toHaveBeenCalledWith(1);
  });
});

// 열 때 이미 고른 줄이 보이는 자리로 — 목록이 길어 고른 줄이 스크롤 칸 아래에 있으면 가운데로 스크롤한다(Searchable List 의 "열면 지금
// 값이 보이게 가운데로" 와 같은 규칙, 사용자 승인 2026-12-30 10번). 키보드 초점은 옮기지 않는다(지금대로)
describe("열 때 고른 줄이 보이는 자리로", () => {
  const many = Array.from({ length: 12 }, (_, i) =>
    cat(100 + i, `카테고리 ${i + 1}`),
  );
  const scroller = () =>
    container.querySelector<HTMLElement>("[data-testid=scroller]")!;
  const open = (selected: number | null) => {
    // 스크롤 칸 — 높이 300 · 내용 1200 · 위 100(화면 기준)
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(
      function (this: HTMLElement) {
        return this.dataset.testid === "scroller" ? 1200 : 0;
      },
    );
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(
      function (this: HTMLElement) {
        return this.dataset.testid === "scroller" ? 300 : 0;
      },
    );
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      function (this: HTMLElement) {
        const r = (top: number, height: number) =>
          ({
            top,
            bottom: top + height,
            height,
            left: 0,
            right: 0,
            width: 0,
            x: 0,
            y: top,
            toJSON() {},
          }) as DOMRect;
        if (this.dataset.testid === "scroller") return r(100, 300);
        // 고른 줄 — 칸 위에서 900 아래(보이지 않는다)
        if (
          this.getAttribute("aria-current") === "true" ||
          (this.querySelector("[aria-current=true]") &&
            this.dataset.slot === "list-item")
        )
          return r(1000, 56);
        return r(0, 0);
      },
    );
    act(() =>
      root.render(
        <div data-testid="scroller" style={{ overflowY: "auto" }}>
          <CategoryPickList
            categories={many}
            kind="EXPENSE"
            selectedRowId={selected}
            onPick={() => {}}
          />
        </div>,
      ),
    );
  };
  afterEach(() => vi.restoreAllMocks());

  it("고른 줄이 칸 아래에 있으면 칸 가운데로 스크롤한다", () => {
    open(111);
    // 줄 가운데 1028 − 칸 가운데 250 = 778
    expect(scroller().scrollTop).toBe(778);
  });

  it("고른 것이 없으면 맨 위 그대로", () => {
    open(null);
    expect(scroller().scrollTop).toBe(0);
  });

  it("초점은 옮기지 않는다", () => {
    const before = document.activeElement;
    open(111);
    expect(document.activeElement).toBe(before);
  });
});
