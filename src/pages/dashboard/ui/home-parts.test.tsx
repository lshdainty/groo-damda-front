// 홈 일정 · 할 일 줄 — 사흘 안은 warning(넘침만 critical), 할 일 앞은 할 일 화면과 같은 square neutral 칸 (I-28 28-1)
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DashboardSummary } from "@/features/dashboard";
import {
  BudgetBody,
  CategoryBody,
  EventRows,
  HeroCard,
  MonthNote,
  NetWorthFailure,
  TodayTotal,
  TodoRows,
  type ColoredSlice,
} from "./home-parts";
import {
  HIDE_AMOUNTS_MASK,
  setHiddenCardsLocal,
} from "@/shared/lib/groo/hide-amounts-core";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      o ? `${k}${JSON.stringify(o)}` : k,
    i18n: { language: "ko" },
  }),
  // 문장 안 값 자리는 <b> 로 — 키 뒤에 넘긴 값(금액 · %)을 굵게 붙인다
  Trans: ({
    i18nKey,
    values,
  }: {
    i18nKey: string;
    values?: Record<string, string>;
  }) => (
    <>
      {i18nKey}
      {Object.values(values ?? {}).map((v) => (
        <b key={v}>{v}</b>
      ))}
    </>
  ),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  }
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const ev = (rowId: number, daysUntil: number) =>
  ({
    rowId,
    title: `일정${rowId}`,
    color: null,
    daysUntil,
  }) as unknown as DashboardSummary["upcomingEvents"][number];
const todo = (rowId: number, status: string, dueDate: string | null) =>
  ({
    rowId,
    title: `할일${rowId}`,
    status,
    dueDate,
  }) as unknown as DashboardSummary["recentTodos"][number];

describe("다가오는 일정 줄", () => {
  it("사흘 안(오늘 · 내일 · 3일)은 fg-warning, 4일부터는 기본색 — critical 아님", () => {
    act(() =>
      root.render(
        <EventRows
          events={[ev(1, 0), ev(2, 1), ev(3, 3), ev(4, 4)]}
          onOpen={() => {}}
        />,
      ),
    );
    const sufs = Array.from(
      container.querySelectorAll<HTMLElement>("[data-slot=list-suffix] span"),
    );
    const within = sufs.slice(0, 3);
    const out = sufs[3]!;
    for (const s of within) {
      expect(s.className).toContain("text-fg-warning");
      expect(s.className).not.toContain("text-fg-critical");
    }
    expect(out.className).not.toContain("text-fg-warning");
    expect(out.className).not.toContain("text-fg-critical");
  });
});

describe("최근 할 일 줄", () => {
  it("앞은 square neutral 칸(24) — 표시용(aria-hidden · 눌리지 않음), 완료는 체크 + 취소선", () => {
    act(() =>
      root.render(
        <TodoRows
          todos={[
            todo(1, "ACTIVE", "2026-10-30"),
            todo(2, "COMPLETED", null),
            todo(3, "ACTIVE", "2026-10-20"),
          ]}
          todayStr="2026-10-29"
          onOpen={() => {}}
        />,
      ),
    );
    const boxes = Array.from(
      container.querySelectorAll<HTMLElement>("[role=checkbox]"),
    );
    expect(boxes).toHaveLength(3);
    for (const b of boxes) {
      expect(b.getAttribute("aria-hidden")).toBe("true");
      expect(b.tabIndex).toBe(-1);
      expect(b.className).toContain("pointer-events-none");
      expect(b.className).toContain("rounded"); // square: 원이 아니다
      expect(b.className).not.toContain("rounded-full");
    }
    expect(boxes[0]!.getAttribute("data-state")).toBe("unchecked");
    expect(boxes[1]!.getAttribute("data-state")).toBe("checked");
    expect(boxes[2]!.className).toContain("border-stroke-critical-solid");
    const done = container.querySelector(".line-through")!;
    expect(done.className).toContain("text-fg-disabled");
  });
});

describe("MonthNote 전월 대비 비율", () => {
  it("소수 둘째 자리까지 보인다 — 3.76% (4% 로 반올림하지 않는다)", () => {
    act(() => {
      root.render(
        <MonthNote dailyAvg={34593} prevExpense={1042400} savingsPct={3.76} />,
      );
    });
    expect(container.textContent).toContain("3.76%");
    expect(container.textContent).not.toContain("4%");
  });
});

describe("홈 지출 도넛 비중(B3 1A — 비중은 늘 소수 한 자리)", () => {
  it("범례 · 표가 같은 한 자리 값이고 아주 작은 몫은 '0.1% 미만'", () => {
    const slice = (id: string, amount: number, i: number) =>
      ({
        id,
        name: `카테고리${id}`,
        amount,
        color: "blue",
        fill: `var(--c${i})`,
      }) as unknown as ColoredSlice;
    act(() =>
      root.render(
        <CategoryBody
          size={180}
          center={false}
          month={11}
          slices={[
            slice("a", 3_000_000, 0),
            slice("b", 6_999_000, 1),
            slice("c", 1, 2),
          ]}
        />,
      ),
    );
    const legend = container.querySelector(
      "[data-slot=chart-donut-legend]",
    )!.textContent!;
    expect(legend).toContain("30.0%");
    expect(legend).toContain("70.0%");
    expect(legend).toContain("0.1% 미만");
    expect(legend).not.toMatch(/(^|[^.\d])30%/);
    const table = Array.from(container.querySelectorAll("td")).map(
      (td) => td.textContent,
    );
    expect(table).toContain("30.0%");
  });
});

describe("오늘 쓴 돈 합계 가리기", () => {
  afterEach(() => act(() => setHiddenCardsLocal([])));

  it("아무것도 안 가리면 합계가 보인다", () => {
    act(() => setHiddenCardsLocal([]));
    act(() => root.render(<TodayTotal total={12_000} />));
    expect(container.textContent).not.toContain(HIDE_AMOUNTS_MASK);
    expect(container.textContent).toMatch(/^\u221212,\u200b?000원$/);
  });

  it("홈 카드를 가리면 합계도 가린다", () => {
    act(() => setHiddenCardsLocal(["home.todaySpend"]));
    act(() => root.render(<TodayTotal total={12_000} />));
    expect(container.textContent).toBe(HIDE_AMOUNTS_MASK);
  });

  it("지출 거래만 가려도 합계를 가린다 — 줄이 가려지는데 지출만 더한 합계가 보이면 안 된다", () => {
    act(() => setHiddenCardsLocal(["kind.expense"]));
    act(() => root.render(<TodayTotal total={12_000} />));
    expect(container.textContent).toBe(HIDE_AMOUNTS_MASK);
  });

  it("수입 거래만 가리면 합계는 그대로 — 지출만 더한 값이다", () => {
    act(() => setHiddenCardsLocal(["kind.income"]));
    act(() => root.render(<TodayTotal total={12_000} />));
    expect(container.textContent).not.toContain(HIDE_AMOUNTS_MASK);
  });
});

// 지출을 가리면 홈 도넛(가운데 · 범례 · 표 · 툴팁) · 예산 금액도 함께 가린다 — 도넛 합계가 가린 "이번 달 지출" 과 같은 값이라
// 그대로 드러났다(사용자 결정 12-30, QA fix830 1440). 조각 비율 · 퍼센트 · 막대는 그대로(디자인시스템 판정 대상)
describe("지출 거래 가리기 — 홈 도넛 · 예산", () => {
  afterEach(() => act(() => setHiddenCardsLocal([])));
  const slices = [
    { id: "a", name: "카페", amount: 22_240, color: "blue", fill: "var(--c0)" },
    { id: "b", name: "식비", amount: 4_567, color: "red", fill: "var(--c1)" },
  ] as unknown as ColoredSlice[];
  const donut = () =>
    act(() =>
      root.render(
        <CategoryBody size={180} center={false} month={12} slices={slices} />,
      ),
    );
  const text = () =>
    (container.textContent ?? "").replace(/[\u200b\u2060]/g, "");

  it("지출을 가리면 합계 · 범례 · 표 금액을 가리고 퍼센트는 남긴다", () => {
    act(() => setHiddenCardsLocal(["kind.expense"]));
    donut();
    expect(text()).not.toContain("26,807");
    expect(text()).not.toContain("22,240");
    expect(text()).not.toContain("4,567");
    expect(
      container.querySelector("[data-slot=donut-total-amount]")!.textContent,
    ).toBe(HIDE_AMOUNTS_MASK);
    expect(text()).toContain("83.0%");
  });

  it("수입만 가리면 도넛 금액은 그대로", () => {
    act(() => setHiddenCardsLocal(["kind.income"]));
    donut();
    expect(text()).toContain("26,807");
    expect(text()).toContain("22,240");
  });

  it("지출을 가리면 예산의 쓴 돈 · 예산 금액을 가린다", () => {
    act(() => setHiddenCardsLocal(["kind.expense"]));
    act(() =>
      root.render(
        <BudgetBody
          items={[
            {
              rowId: 1,
              categoryName: "식비",
              isAll: false,
              budgetAmount: 200_000,
              spent: 4_567,
            },
          ]}
        />,
      ),
    );
    expect(
      container.querySelector("[data-slot=progress-amount]")!.textContent,
    ).toBe(`${HIDE_AMOUNTS_MASK} / ${HIDE_AMOUNTS_MASK}`);
  });

  // 막대의 접근성 값에도 금액이 남지 않는다 — 금액 대신 비율(QA 12-30: aria-valuenow="36707" aria-valuemax="200000" 가 남았다)
  const budget = () =>
    act(() =>
      root.render(
        <BudgetBody
          items={[
            {
              rowId: 0,
              categoryName: "",
              isAll: true,
              budgetAmount: 200_000,
              spent: 36_707,
            },
            {
              rowId: 1,
              categoryName: "식비",
              isAll: false,
              budgetAmount: 50_000,
              spent: 4_567,
            },
          ]}
        />,
      ),
    );
  const meters = () =>
    Array.from(container.querySelectorAll<HTMLElement>("[role=meter]"));

  it("지출을 가리면 예산 막대의 접근성 값은 금액 대신 비율 — 총 예산 · 카테고리 모두", () => {
    act(() => setHiddenCardsLocal(["kind.expense"]));
    budget();
    const [all, food] = meters() as [HTMLElement, HTMLElement];
    expect(all.getAttribute("aria-valuemax")).toBe("100");
    expect(all.getAttribute("aria-valuenow")).toBe("18");
    expect(food.getAttribute("aria-valuemax")).toBe("100");
    expect(food.getAttribute("aria-valuenow")).toBe("9");
    for (const m of meters()) {
      const attrs = Array.from(m.attributes)
        .map((a) => a.value)
        .join(" ")
        .replace(/[\u200b\u2060,]/g, "");
      for (const n of ["36707", "200000", "4567", "50000"])
        expect(attrs).not.toContain(n);
    }
  });

  it("수입만 가리면 예산 막대의 접근성 값은 지금처럼 금액", () => {
    act(() => setHiddenCardsLocal(["kind.income"]));
    budget();
    const [all] = meters() as [HTMLElement];
    expect(all.getAttribute("aria-valuemax")).toBe("200000");
    expect(all.getAttribute("aria-valuenow")).toBe("36707");
  });
});

describe("순자산을 다시 받은 뒤 초점", () => {
  it("카드 맨 위의 '순자산' 이름 글로 — 금액이 아니다", async () => {
    const show = (failed: boolean) =>
      act(() =>
        root.render(
          failed ? (
            <NetWorthFailure
              title="순자산을 불러오지 못했어요"
              query={{
                data: undefined,
                isError: true,
                isFetching: false,
                isFetchedAfterMount: true,
                refetch: async () => {},
              }}
            />
          ) : (
            <HeroCard
              data={{
                loading: false,
                label: "순자산",
                netWorth: 1_250_000,
                totalAssets: 1_250_000,
                totalDebt: 0,
                assetLabel: "총 자산",
                debtLabel: "총 부채",
                hasLastMonth: true,
                changePercent: 0,
                changeAmount: 0,
                showChangeAmount: false,
                onHideSettings: () => {},
              }}
            />
          ),
        ),
      );
    show(true);
    const retry = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("다시 시도"),
    )!;
    act(() => retry.focus());
    expect(document.activeElement).toBe(retry);
    show(false);
    await act(() => new Promise((r) => setTimeout(r, 20)));
    expect(document.activeElement?.textContent).toBe("순자산");
    expect(document.activeElement?.tagName).toBe("DIV");
    // 파란 채움 위라 기본 링(파랑)은 묻힌다 — 눈 단추와 같은 흰 링
    expect(document.activeElement?.className).toContain(
      "focus-visible:outline-static-white",
    );
  });
});
