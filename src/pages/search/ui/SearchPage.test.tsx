// 거래 검색의 날짜 머리는 가계부 원장과 같은 요일 형식이다 — "11월 5일 (목) · 어제"(I-wrap-b1 ε 3).
// 종전엔 "26. 11. 5(목)" 이었다(날짜 규칙 밖 · 원장과 다름).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Expense } from "@/entities/expense";
import { stripInvisibleBreaks } from "@/shared/lib/copy-clean";

/** 보이는 글 — 잇기 · 끊을 자리 글자(U+2060 · U+200B)를 걷은 글(복사한 글과 같다) */
const shown = (el: Element) => stripInvisibleBreaks(el.textContent ?? "");

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const st = vi.hoisted(() => ({
  data: [] as unknown[] | undefined,
  error: false,
  refetch: 0,
  opts: [] as unknown[],
}));

vi.mock("react-i18next", () => ({
  useTranslation: (ns?: string) => ({
    t: (k: string) =>
      ns === "ds" && k === "common.retry"
        ? "다시 시도"
        : ns === "expense" && k === "txm.today"
          ? "오늘"
          : ns === "expense" && k === "txm.yesterday"
            ? "어제"
            : k,
    i18n: { language: "ko" },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("react-router-dom", () => ({
  useOutletContext: () => ({ mobile: true }),
  useSearchParams: () => [new URLSearchParams("q=커피"), () => {}],
}));
vi.mock("@/features/expense/model/useExpenses", () => ({
  useSearchExpenses: (_p: unknown, opts?: unknown) => {
    st.opts.push(opts);
    return {
      data: st.error ? undefined : st.data,
      isLoading: false,
      isFetching: false,
      isError: st.error,
      refetch: async () => {
        st.refetch += 1;
      },
    };
  },
}));
vi.mock("@/entities/expense", async (orig) => ({
  ...(await orig<typeof import("@/entities/expense")>()),
  ExpenseRow: ({ expense }: { expense: Expense }) => (
    <div data-row={expense.rowId} />
  ),
}));
vi.mock("@/widgets/expense-detail/ui/TxDetailDialog", () => ({
  TxDetailDialog: () => null,
}));
vi.mock("@/widgets/transaction-search", async () => {
  const m = await import("@/widgets/transaction-search/model/search-state");
  return { ...m, AdvancedFilter: () => null };
});

const { SearchPage } = await import("./SearchPage");

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  Object.assign(st, { data: [], error: false, refetch: 0, opts: [] });
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 6, 12, 0, 0));
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

const tx = (rowId: number, date: string) =>
  ({
    rowId,
    expenseDate: `${date}T09:00:00`,
    amount: 1000,
    expenseType: "EXPENSE",
  }) as unknown as Expense;

describe("검색 날짜 머리 (I-wrap-b1 ε 3)", () => {
  it('올해 "11월 5일 (목) · 어제" · 오늘 · 다른 해는 연도를 붙인다 — 옛 "26. 11. 5(목)" 이 없다', () => {
    st.data = [
      tx(1, "2026-11-06"),
      tx(2, "2026-11-05"),
      tx(3, "2026-10-29"),
      tx(4, "2025-11-05"),
    ];
    act(() => root.render(<SearchPage />));
    const heads = [...container.querySelectorAll("h2")].map((h) =>
      h.textContent?.replace(/\u00a0/g, " "),
    );
    expect(heads).toEqual([
      "11월 6일 (금) · 오늘",
      "11월 5일 (목) · 어제",
      "10월 29일 (목)",
      "2025년 11월 5일 (수)",
    ]);
    expect(shown(container)).not.toMatch(/\d{2}\. \d+\. \d+\(/);
  });
});

describe("검색 실패 (I-wrap-b1 ε · 앱 α 검수)", () => {
  it("그 자리 Result Section + [다시 시도] — 누르면 같은 조건으로 다시 받고, 서버 원문 토스트는 끈다", () => {
    st.error = true;
    act(() => root.render(<SearchPage />));
    const result = container.querySelector("[data-slot=result-section]");
    expect(shown(result!)).toContain("searchFailed");
    const retry = [...container.querySelectorAll("button")].find(
      (b) => b.textContent === "다시 시도",
    );
    if (!retry) throw new Error("[다시 시도] 가 없다");
    act(() => retry.click());
    expect(st.refetch).toBe(1);
    expect(st.opts[st.opts.length - 1]).toEqual({ silent: true });
  });
});

// 날짜 머리 오른쪽은 가계부 원장과 같은 부품 — 그날 지출 · 수입 따로, "원" 포함, 수입은 + 파란 글, 자르지 않음(I-wrap-b1 ε 판단).
describe("검색 날짜 머리 합계 (I-wrap-b1 ε)", () => {
  const typed = (
    rowId: number,
    date: string,
    amount: number,
    expenseType: "EXPENSE" | "INCOME",
  ) =>
    ({
      rowId,
      expenseDate: `${date}T09:00:00`,
      amount,
      expenseType,
    }) as unknown as Expense;
  const sums = () =>
    [...container.querySelectorAll("[data-ledger-day]")].map((g) =>
      [...g.querySelectorAll("[data-slot=ledger-day-totals] > span")].map(
        (s) => ({
          text: stripInvisibleBreaks(s.textContent ?? "").replace(
            /\u00a0/g,
            " ",
          ),
          brand: s.className.includes("text-fg-brand"),
        }),
      ),
    );
  // 금액 글(원 · ₩)은 앱 언어를 따른다 — 시험 기본(en)이 아니라 ko 로
  beforeEach(async () => {
    const { i18n } = await import("@/shared/i18n/config");
    await i18n.changeLanguage("ko");
  });
  it('지출만 · 수입만 · 둘 다 — "원" 포함, 수입은 + 파란 글, 1억 넘어도 자르지 않는다', () => {
    st.data = [
      typed(1, "2026-11-04", 3_000, "EXPENSE"),
      typed(2, "2026-11-03", 123_456_789, "INCOME"),
      typed(3, "2026-11-02", 3_000, "EXPENSE"),
      typed(4, "2026-11-02", 5_000, "INCOME"),
    ];
    act(() => root.render(<SearchPage />));
    expect(sums()).toEqual([
      [{ text: "−3,000원", brand: false }],
      [{ text: "+123,456,789원", brand: true }],
      [
        { text: "−3,000원", brand: false },
        { text: "+5,000원", brand: true },
      ],
    ]);
  });
});

// N1 — 칩 줄(Scroll Auto Hide)이 스크롤 상자에 붙는다. 부모 효과로 ref 를 채우면 자식 효과가 먼저 돌아 null 을 보고 빠졌다
// (production 은 StrictMode 가 없어 한 번만 돈다 — 이 시험도 StrictMode 없이 한 번 그린다).
describe("검색 칩 줄은 셸 스크롤 상자에 붙는다 (N1)", () => {
  const stubWidth = (phone: boolean) => {
    window.matchMedia = ((query: string) => ({
      matches: !phone && query.includes("min-width"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  };
  const scrollListeners = (target: EventTarget) => {
    const spy = vi.spyOn(target, "addEventListener");
    act(() => root.render(<SearchPage />));
    const heard = spy.mock.calls.filter(([type]) => type === "scroll").length;
    spy.mockRestore();
    return heard;
  };

  it("768 이상은 main 에 scroll 을 듣는다", () => {
    stubWidth(false);
    const main = document.createElement("main");
    main.id = "main";
    document.body.appendChild(main);
    try {
      expect(scrollListeners(main)).toBeGreaterThan(0);
    } finally {
      main.remove();
    }
  });

  it("폰은 문서(document)에 scroll 을 듣는다", () => {
    stubWidth(true);
    const main = document.createElement("main");
    main.id = "main";
    document.body.appendChild(main);
    try {
      expect(scrollListeners(document)).toBeGreaterThan(0);
    } finally {
      main.remove();
    }
  });
});
