// 데스크톱 · 태블릿 홈 — 격자 · 카드 값 · 차트 타일 · 구역 안 실패(I-06 17 · 30 ~ 33)
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stripInvisibleBreaks } from "@/shared/lib/copy-clean";
import {
  changeTickScale,
  edgeLabelBox,
  installValueAxisHarness,
  layoutCharts,
  tickScale,
  yTickLabels,
} from "@/shared/lib/groo/value-axis.test-utils";
import {
  DAILY_AVERAGE_CASES,
  monthKeyOf,
} from "@/shared/lib/groo/daily-average.test-utils";
import {
  HIDE_AMOUNTS_MASK,
  setHiddenCardsLocal,
} from "@/shared/lib/groo/hide-amounts-core";

/** 보이는 글 — 잇기 · 끊을 자리 글자(U+2060 · U+200B)를 걷은 글(복사한 글과 같다) */
const shown = (el: Element) => stripInvisibleBreaks(el.textContent ?? "");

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
vi.mock("react-router-dom", () => ({ useNavigate: () => () => {} }));
vi.mock("@/shared/ui/groo/month-title", () => ({
  MonthTitle: ({
    month,
    max,
    onChange,
  }: {
    month: string;
    max?: string;
    onChange: (v: string) => void;
  }) => (
    <button
      data-testid="month-picker"
      data-month={month}
      data-max={max}
      onClick={() => onChange("2026-01")}
    />
  ),
}));

const q = (data: unknown, extra: object = {}) => ({
  data,
  isError: false,
  refetch: vi.fn(),
  ...extra,
});
const state = {
  summary: q(undefined) as ReturnType<typeof q>,
  asset: q(undefined) as ReturnType<typeof q>,
  monthly: q(undefined) as ReturnType<typeof q>,
  recent: q(undefined) as ReturnType<typeof q>,
  budgets: q(undefined) as ReturnType<typeof q>,
  cats: q(undefined) as ReturnType<typeof q>,
  recurring: q(undefined) as ReturnType<typeof q>,
};
vi.mock("@/features/dashboard", () => ({
  useDashboardSummary: () => state.summary,
}));
vi.mock("@/features/asset", () => ({ useAssetSummary: () => state.asset }));
vi.mock("@/features/recurring-transaction", () => ({
  useRecurringTransactions: () => state.recurring,
}));
const calls = {
  range: [] as [string, string][],
  expenses: [] as { startDate?: string; endDate?: string }[],
};
vi.mock("@/features/expense", () => ({
  useRangeSummary: (a: string, b: string) => {
    calls.range.push([a, b]);
    return state.monthly;
  },
  useExpenses: (params: { startDate?: string; endDate?: string }) => {
    calls.expenses.push(params);
    return state.recent;
  },
  useExpenseBudgets: () => state.budgets,
  useExpenseCategories: () => state.cats,
}));

const { HomeDesktop } = await import("./HomeDesktop");
const { useMonthNote } = await import("./use-month-note");

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  state.summary = q({
    todoSummary: { overDueCount: 0 },
    expenseSummary: { monthlyIncome: 0, monthlyExpense: 0 },
    upcomingEvents: [],
    recentTodos: [],
  });
  state.asset = q({
    netWorth: 100,
    totalAssets: 100,
    totalDebt: 0,
    lastMonthNetWorth: 0,
  });
  state.monthly = q({
    totalIncome: 1,
    totalExpense: 1,
    categoryBreakdown: [],
    monthlyBuckets: [],
  });
  calls.range.length = 0;
  calls.expenses.length = 0;
  state.recent = q([]);
  state.budgets = q([]);
  state.cats = q([]);
  state.recurring = q([]);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
const render = () => act(() => root.render(<HomeDesktop />));

describe("데스크톱 홈", () => {
  it("격자는 minmax(0, ·) 2 : 1 — 오른쪽 열 넘침을 막고 칸 사이 24 · 쌓은 카드 8", () => {
    render();
    const grid = container.querySelector(
      "[data-slot=home-desktop] .grid",
    ) as HTMLElement;
    expect(grid.className).toContain(
      "lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]",
    );
    expect(grid.className).toContain("lg:gap-[var(--layout-gutter)]");
    for (const col of Array.from(grid.children))
      expect(col.className).toContain("gap-x2");
    // 본문 최대 720(태블릿) · 1040(1440 이상) 가운데
    const body = container.querySelector(
      "[data-slot=home-desktop] > div",
    ) as HTMLElement;
    expect(body.className).toContain("max-w-[var(--layout-max-low)]");
    expect(body.className).toContain("lg:max-w-[var(--layout-max-medium)]");
    // 여백 — 위 spacing-nav-to-title · 좌우 layout-margin · 아래 spacing-screen-bottom(숫자 눈금이 아니라 토큰 이름)
    const page = container.querySelector(
      "[data-slot=home-desktop]",
    ) as HTMLElement;
    for (const c of [
      "pt-nav-to-title",
      "px-[var(--layout-margin)]",
      "pb-screen-bottom",
    ])
      expect(page.className).toContain(c);
    expect(body.className).toContain("mx-auto");
  });

  it("카드는 ds Card — 순자산 hero · 목록 카드 4 · 옛 줄 사이 선 0", () => {
    render();
    expect(
      container.querySelectorAll("[data-slot=card][data-variant=hero]"),
    ).toHaveLength(1);
    expect(
      container.querySelectorAll("[data-slot=card][data-body=list]"),
    ).toHaveLength(4);
    expect(container.querySelector("hr, [data-slot=list-divider]")).toBeNull();
  });

  it("수입 · 지출 지표 타일 둘 — 마지막 하나는 끌 수 없고 달 고르기가 있다", () => {
    render();
    const tiles = container.querySelectorAll<HTMLElement>(
      "[data-slot=chart-legend-tile]",
    );
    expect(tiles).toHaveLength(2);
    // 큰 글자 처리는 ds 가 한다 — 화면이 타일 폭을 덮지 않는다
    expect(
      container.querySelector("[data-slot=chart-legend-tiles]")!.className,
    ).not.toContain("min-w-max");
    act(() => tiles[0]?.click());
    const after = container.querySelectorAll<HTMLElement>(
      "[data-slot=chart-legend-tile]",
    );
    expect(after[0]?.getAttribute("aria-pressed")).toBe("false");
    // 하나 남으면 그 타일은 못 끈다
    act(() => after[1]?.click());
    expect(after[1]?.getAttribute("aria-pressed")).toBe("true");
    expect(
      container.querySelector("[data-testid=month-picker]"),
    ).not.toBeNull();
  });

  it("수입 · 지출 카드 — 타일 ↔ 차트 8(타일 아래 8 · 본문 간격 0) · 차트 ↔ 안내 16", () => {
    render();
    const content = container.querySelector(
      "[data-slot=card-content]",
    ) as HTMLElement;
    expect(content.className).toContain("gap-0");
    expect(
      content.querySelector("[data-slot=chart-legend-list]")!.className,
    ).toContain("mb-x2");
    expect(
      Array.from(content.children).some((c) => c.className.includes("mt-x4")),
    ).toBe(true);
  });

  it("달을 골라도 '오늘 쓴 돈'은 늘 오늘 — 거래 질의가 오늘 하루이고 고른 달에 따라 바뀌지 않는다", () => {
    render();
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    expect(calls.expenses[calls.expenses.length - 1]).toEqual({
      startDate: today,
      endDate: today,
    });
    act(() =>
      (
        container.querySelector("[data-testid=month-picker]") as HTMLElement
      ).click(),
    );
    expect(calls.expenses[calls.expenses.length - 1]).toEqual({
      startDate: today,
      endDate: today,
    });
  });

  it("6개월 막대 · 전월 대비는 고른 달까지 — 범위가 고른 달 직전 5개월 첫날 ~ 고른 달 말일", () => {
    render();
    act(() =>
      (
        container.querySelector("[data-testid=month-picker]") as HTMLElement
      ).click(),
    );
    // 2026-01 을 골랐다 → 2025-08-01 ~ 2026-01-31
    expect(calls.range).toContainEqual(["2025-08-01", "2026-01-31"]);
  });

  it("도넛 합계 라벨 — 이번 달이 아니면 '{n}월 지출'", () => {
    state.monthly = q({
      totalIncome: 0,
      totalExpense: 100,
      monthlyBuckets: [],
      categoryBreakdown: [
        {
          categoryRowId: 1,
          categoryName: "식비",
          totalAmount: 100,
          parentCategoryRowId: null,
          expenseType: "EXPENSE",
        },
      ],
    });
    render();
    const total = () =>
      container.querySelector("[data-slot=home-donut-total]")?.textContent ??
      container.querySelector("[data-slot=chart-donut-center]")?.textContent ??
      "";
    expect(total()).toContain("summary.monthlyExpense");
    act(() =>
      (
        container.querySelector("[data-testid=month-picker]") as HTMLElement
      ).click(),
    );
    expect(total()).toContain("summary.monthExpenseN");
  });

  it("달 고르기는 화면 제목 줄 오른쪽 — 달 글 하나뿐(‹ › 없음), 카드 머리에는 없다(Q2-B · I-27)", () => {
    render();
    const right = container.querySelector(".page__head .right") as HTMLElement;
    expect(right.querySelector("[data-testid=month-picker]")).not.toBeNull();
    expect(right.querySelector("[aria-label='prevMonth']")).toBeNull();
    expect(right.querySelector("[aria-label='nextMonth']")).toBeNull();
    expect(
      container.querySelector(
        "[data-slot=card-header] [data-testid=month-picker]",
      ),
    ).toBeNull();
    // 홈은 미래 달을 이번 달로 되돌린다 — 달 글에 max(이번 달)를 넘긴다(사용자 10-29 (가))
    const title = right.querySelector("[data-testid=month-picker]")!;
    expect(title.getAttribute("data-max")).toMatch(/^\d{4}-\d{2}$/);
    expect(title.getAttribute("data-max")).toBe(
      title.getAttribute("data-month"),
    );
    // 고른 달이 같은 달 상태를 바꾼다 — 6개월 범위가 따라간다
    const before = calls.range.length;
    act(() =>
      (
        right.querySelector("[data-testid=month-picker]") as HTMLElement
      ).click(),
    );
    expect(calls.range.length).toBeGreaterThan(before);
  });

  it("월별 수입 · 지출 세로 눈금 — 수입 0 · 지출 5.8만 · 글자 200% 에서 0 · 2만 · 4만 · 6만 을 모두 그린다(niceValueAxis · interval 0)", async () => {
    installValueAxisHarness();
    tickScale.value = 2;
    const now = new Date();
    state.monthly = q({
      totalIncome: 0,
      totalExpense: 58_000,
      categoryBreakdown: [],
      monthlyBuckets: [0, 1, 2, 3, 4, 5].map((back) => {
        const d = new Date(now.getFullYear(), now.getMonth() - back, 1);
        return {
          year: d.getFullYear(),
          month: d.getMonth() + 1,
          totalIncome: 0,
          totalExpense: [58_000, 12_000, 31_000, 0, 44_000, 7_000][back]!,
        };
      }),
    });
    render();
    // 태블릿 768 의 카드 본문 폭 어림 — 높이는 차트 상자의 280
    await layoutCharts(600);
    const chart = Array.from(
      container.querySelectorAll("[data-slot=chart]"),
    ).findIndex((c) => c.querySelector(".recharts-bar"));
    expect(yTickLabels(container, { chart })).toEqual([
      "0",
      "2만",
      "4만",
      "6만",
    ]);
    vi.restoreAllMocks();
  });

  // 세로축 끝 글의 자리(#250) — 글자 300% 에서 맨 위 세로 글이 차트 상자(지표 타일 바로 아래) 밖으로 나가지 않고, 맨 아래 글이 첫 달 글과
  // 겹치지 않는다. 처음부터 300% · 뜬 뒤 300% 둘 다
  for (const after of [false, true]) {
    it(`월별 수입 · 지출 — 글자 300%(${after ? "뜬 뒤" : "처음부터"}) 세로축 끝 글이 상자 안 · 가로 글과 겹치지 않는다`, async () => {
      installValueAxisHarness();
      tickScale.value = after ? 1 : 3;
      const now = new Date();
      state.monthly = q({
        totalIncome: 0,
        totalExpense: 58_000,
        categoryBreakdown: [],
        monthlyBuckets: [0, 1, 2, 3, 4, 5].map((back) => {
          const d = new Date(now.getFullYear(), now.getMonth() - back, 1);
          return {
            year: d.getFullYear(),
            month: d.getMonth() + 1,
            totalIncome: 0,
            totalExpense: [58_000, 12_000, 31_000, 0, 44_000, 7_000][back]!,
          };
        }),
      });
      render();
      await layoutCharts(600);
      if (after) {
        await changeTickScale(3);
        await layoutCharts(600);
      }
      const chart = Array.from(
        container.querySelectorAll("[data-slot=chart]"),
      ).findIndex((c) => c.querySelector(".recharts-bar"));
      const { yTop, yBottom, xTop } = edgeLabelBox(container, { chart });
      expect(yTop).toBeGreaterThanOrEqual(0);
      expect(yBottom).toBeLessThanOrEqual(xTop);
      vi.restoreAllMocks();
    });
  }

  it("한 질의가 실패하면 그 카드만 실패 — 0원 없음 · 다시 시도는 그 질의 하나만", () => {
    const refetch = vi.fn();
    state.monthly = q(undefined, { isError: true, refetch });
    render();
    expect(container.textContent).toContain("loadFailed.category");
    expect(container.textContent).toContain("loadFailed.month");
    // 실패한 카드 안에 0원이 없다 — 다른 카드(순자산 · 부채 0원 등)의 진짜 값은 따지지 않는다
    const failedCards = Array.from(
      container.querySelectorAll("[data-slot=card]"),
    ).filter((c) => /loadFailed\.(month|category)/.test(c.textContent ?? ""));
    expect(failedCards.length).toBe(2);
    for (const c of failedCards) expect(c.textContent).not.toMatch(/(^|\D)0원/);
    // [다시 시도] 는 ds 고정 글(한국어)이다
    const retry = Array.from(container.querySelectorAll("button")).filter((b) =>
      b.textContent?.includes("다시 시도"),
    );
    expect(retry.length).toBeGreaterThan(0);
    act(() => retry[0]?.click());
    expect(refetch).toHaveBeenCalled();
    expect(state.asset.refetch).not.toHaveBeenCalled();
  });
});

// 하루 평균 — groo-design #259. 홈 두 곳(데스크톱 카드 안내 · 폰 useMonthNote)이 예산 · 통계와 같은 경우에서 같은 값(daily-average.test-utils)
describe("월 요약을 받는 동안 수입 · 지출 타일에 0원 · 대체값을 쓰지 않는다(판정 2026-12-07)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("타일 합계 · 아래 안내는 0 ~ 1초 빈 자리, 1초부터 스켈레톤 — 홈 요약(이번 달) 값으로 채우지 않는다", () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    state.summary = q({
      todoSummary: { overDueCount: 0 },
      expenseSummary: { monthlyIncome: 3_456_789, monthlyExpense: 1_234_567 },
      upcomingEvents: [],
      recentTodos: [],
    });
    // 그 달 요약은 받는 중
    state.monthly = q(undefined);
    render();
    const tiles = () =>
      Array.from(
        container.querySelectorAll<HTMLElement>(
          "[data-slot=chart-legend-tile]",
        ),
      );
    const totals = () =>
      tiles().map((t) =>
        t.querySelector<HTMLElement>("[data-slot=chart-legend-total]")!,
      );
    const note = () =>
      container.querySelector<HTMLElement>("[data-slot=month-note-skeleton]");

    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(tiles()).toHaveLength(2);
    for (const t of totals()) {
      expect(t.textContent).toBe("");
      expect(
        t
          .querySelector("[data-slot=legend-total-skeleton]")
          ?.getAttribute("data-wait"),
      ).toBe("quiet");
    }
    expect(note()?.getAttribute("data-wait")).toBe("quiet");
    const card = tiles()[0]!.closest("[data-slot=card]")!;
    expect(card.textContent).not.toMatch(/\d원|3,456,789|1,234,567/);
    expect(card.textContent).not.toContain("avg.daily");

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    for (const t of totals())
      expect(
        t
          .querySelector("[data-slot=legend-total-skeleton]")
          ?.getAttribute("data-wait"),
      ).toBe("waiting");
    expect(note()?.getAttribute("data-wait")).toBe("waiting");
    expect(card.textContent).not.toMatch(/\d원|3,456,789|1,234,567/);

    // 받으면 그 달 값
    state.monthly = q({
      totalIncome: 200_000,
      totalExpense: 50_000,
      categoryBreakdown: [],
      monthlyBuckets: [],
    });
    render();
    expect(
      container.querySelector("[data-slot=legend-total-skeleton]"),
    ).toBeNull();
    expect(shown(totals()[0]!)).toContain("200,000");
    expect(shown(totals()[1]!)).toContain("50,000");
    expect(note()).toBeNull();
  });
});

describe("홈 하루 평균 — 이번 달은 1일부터 오늘까지, 지난 달은 그 달 전체, 원 단위 half-up", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  /** "하루 평균 1,636원 썼어요" 의 금액 — "avg.daily" 문장의 굵은 값(앞의 잔액 굵은 글은 건너뛴다) */
  const noteAmount = () => {
    const p = Array.from(container.querySelectorAll("p")).find((el) =>
      el.textContent?.includes("avg.daily"),
    );
    let seenLabel = false;
    for (const n of Array.from(p?.childNodes ?? [])) {
      if (n.textContent?.includes("avg.daily")) seenLabel = true;
      else if (seenLabel && n.nodeName === "B") return n.textContent;
    }
    return undefined;
  };
  const wonText = (n: number) =>
    `${n < 0 ? "\u2212" : ""}${Math.abs(n).toLocaleString("ko-KR")}원`;

  for (const c of DAILY_AVERAGE_CASES) {
    it(`데스크톱 — ${c.name}`, () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(c.today);
      state.monthly = q({
        totalIncome: 0,
        totalExpense: c.total,
        categoryBreakdown: [],
        monthlyBuckets: [],
      });
      render();
      // 지난 달 — 달 고르기(가짜)가 2026-01 을 고른다
      if (
        monthKeyOf(c) !==
        `${c.today.getFullYear()}-${String(c.today.getMonth() + 1).padStart(2, "0")}`
      ) {
        expect(monthKeyOf(c)).toBe("2026-01");
        act(() =>
          container
            .querySelector<HTMLElement>("[data-testid=month-picker]")
            ?.click(),
        );
      }
      expect(noteAmount()).toBe(wonText(c.expected));
    });

    it(`폰(useMonthNote) — ${c.name}`, () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(c.today);
      const seen: number[] = [];
      const Probe = () => {
        seen.push(useMonthNote(c.year, c.month, c.total).dailyAvg);
        return null;
      };
      act(() => root.render(<Probe />));
      expect(seen[seen.length - 1]).toBe(c.expected);
    });
  }
});

// 예정된 결제는 지출 반복만이다 — 지출을 가리면 함께 가린다(사용자 결정 12-30, QA fix830 1440)
describe("데스크톱 홈 예정된 결제 — 지출 거래 가리기", () => {
  afterEach(() => act(() => setHiddenCardsLocal([])));
  const next = new Date(Date.now() + 5 * 86_400_000);
  const iso = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
  const payments = () =>
    shown(
      Array.from(container.querySelectorAll("[data-slot=card]")).find((c) =>
        c.textContent?.includes("넷플릭스"),
      )!,
    );
  beforeEach(() => {
    state.recurring = q([
      {
        rowId: 7,
        isActive: "Y",
        expenseType: "EXPENSE",
        description: "넷플릭스",
        amount: 9900,
        nextExecutionDate: iso,
      },
    ]);
  });

  it("아무것도 안 가리면 금액이 보인다", () => {
    render();
    expect(payments()).toContain("9,900");
  });

  it.each([["kind.expense"], ["home.upcoming"]])(
    "%s 를 가리면 금액을 가린다",
    (card) => {
      act(() => setHiddenCardsLocal([card as "kind.expense"]));
      render();
      expect(payments()).not.toContain("9,900");
      expect(payments()).toContain(HIDE_AMOUNTS_MASK);
    },
  );

  it("수입 거래만 가리면 그대로", () => {
    act(() => setHiddenCardsLocal(["kind.income"]));
    render();
    expect(payments()).toContain("9,900");
  });
});
