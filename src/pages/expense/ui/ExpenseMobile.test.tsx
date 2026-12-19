// 폰 가계부(ExpenseMobile) — 실제 화면을 띄운 채로 I-07 7 · 8 · 11 · 12 · 14 · 16 을 잠근다.
// 번역은 CSV 원본에서 읽는다(키 이름이 아니라 사용자가 읽는 글로 본다). 고정한 오늘 + 데이터의 날짜도 함께 고정한다.
import { readFileSync } from "node:fs";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Expense } from "@/entities/expense";
import { SnackbarProvider } from "@/shared/ds/snackbar";
import { stripInvisibleBreaks } from "@/shared/lib/copy-clean";
import { setHiddenCardsLocal } from "@/shared/lib/groo/hide-amounts-core";
import { CALENDAR_CELL_CARDS } from "@/pages/expense/model/mobile-consts";

/** 보이는 글 — 잇기 · 끊을 자리 글자(U+2060 · U+200B)를 걷은 글(복사한 글과 같다) */
const shown = (el: Element) => stripInvisibleBreaks(el.textContent ?? "");

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

function koCopy(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of readFileSync("i18n/translations.csv", "utf-8").split(
    "\n",
  )) {
    const cells: string[] = [];
    let cur = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') {
        if (quoted && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else quoted = !quoted;
      } else if (c === "," && !quoted) {
        cells.push(cur);
        cur = "";
      } else cur += c;
    }
    cells.push(cur);
    const [ns, key, ko] = cells;
    if ((ns === "expense" || ns === "common") && key)
      out[`${ns}:${key}`] = ko ?? "";
  }
  return out;
}
const COPY = koCopy();

const st = vi.hoisted(() => ({
  search: "",
  /** 이 달(2026-10) 거래 */
  list: [] as unknown[],
  /** 다른 달은 아직 받는 중이다 */
  otherMonthLoading: false,
  failed: false,
  /** 이체 목록은 거래보다 늦게 온다 */
  transfersLoading: false,
  incomeSum: 450_000,
  expenseSum: 12_000,
}));

vi.mock(
  "@/shared/ui/groo/month-title",
  async () => import("@/shared/ui/groo/month-title.test-double"),
);
vi.mock("react-i18next", () => ({
  useTranslation: (ns?: string) => ({
    t: (k: string, opts?: Record<string, unknown>) => {
      const raw = COPY[`${ns ?? "common"}:${k}`];
      if (raw == null) return k;
      return raw.replace(/\{\{(\w+)\}\}/g, (_m, name: string) =>
        String(opts?.[name] ?? ""),
      );
    },
    i18n: { language: "ko" },
  }),
  Trans: ({ i18nKey }: { i18nKey: string }) => <span>{i18nKey}</span>,
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
// 폰도 고른 달을 주소(`?month=`)에 적는다(I-wrap-b1 ε 9) — 바꾸면 다시 그린다
vi.mock("react-router-dom", async () => {
  const { useReducer } = await import("react");
  return {
    useSearchParams: () => {
      const [, rerender] = useReducer((n: number) => n + 1, 0);
      return [
        new URLSearchParams(st.search),
        (next: URLSearchParams | ((p: URLSearchParams) => URLSearchParams)) => {
          const n =
            typeof next === "function"
              ? next(new URLSearchParams(st.search))
              : next;
          st.search = n.toString();
          rerender();
        },
      ];
    },
  };
});

const query = (data: unknown, loading = false) => ({
  // react-query 처럼 — 처음 불러오기 실패면 값이 없다
  data: loading || st.failed ? undefined : data,
  isLoading: loading,
  isError: st.failed,
  refetch: async () => {},
});
vi.mock("@/features/expense", () => ({
  useExpenses: (p: { startDate: string }) => {
    const other = !p.startDate.startsWith("2026-10");
    return query(other ? [] : st.list, other ? st.otherMonthLoading : false);
  },
  useRangeSummary: (start: string) =>
    query(
      {
        totalIncome: st.incomeSum,
        totalExpense: st.expenseSum,
        categoryBreakdown: [],
      },
      !start.startsWith("2026-10") && st.otherMonthLoading,
    ),
  useExpenseCategories: () => ({ data: [] }),
  useDeleteExpense: () => ({ mutateAsync: async () => ({}), isPending: false }),
  useLedgerResultToast: () => () => {},
}));
vi.mock("@/features/asset", () => ({
  // 이체 줄 통화(1e49f429) — 모르면 원화로 찍힌다
  useAssetCurrencyOf: () => () => null,
  useAssets: () => ({ data: { assets: [] } }),
  useAsset: () => ({ data: { rowId: 1, assetName: "생활비 통장" } }),
  useAssetTransfers: () => query({ transfers: [] }, st.transfersLoading),
}));
vi.mock("@/widgets/add-tx", () => ({ AddTxSheet: () => null }));
vi.mock("@/widgets/expense-detail/ui/TxDetailDialog", () => ({
  TxDetailDialog: () => null,
}));
vi.mock("@/widgets/expense-detail/ui/TransferDetailDialog", () => ({
  TransferDetailDialog: () => null,
}));

const { ExpenseMobile, ExpenseMobileSkeleton } =
  await import("./ExpenseMobile");
const { ExpenseOverlays } = await import("./ExpenseOverlays");
const { useExpenseScreen } =
  await import("@/pages/expense/model/expense-screen");
const { i18n } = await import("@/shared/i18n/config");

const tx = (
  rowId: number,
  day: number,
  amount: number,
  o: Partial<Expense> = {},
): Expense => ({
  rowId,
  categoryRowId: 11,
  categoryName: "식비",
  assetRowId: 9,
  assetName: "생활비 통장",
  expenseType: "EXPENSE",
  amount,
  description: null,
  merchant: `가게${rowId}`,
  expenseDate: `2026-10-${String(day).padStart(2, "0")}T10:00:00`,
  paymentMethod: "CARD",
  installmentMonths: null,
  refundedAt: null,
  refundTransferRowId: null,
  originalAmount: null,
  originalCurrency: null,
  exchangeRate: null,
  calendarEventRowId: null,
  todoRowId: null,
  autoSource: null,
  createAt: "2026-10-01T10:00:00",
  modifyAt: "2026-10-01T10:00:00",
  ...o,
});

let container: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  // 요일 · 월 이름 · 돈 꼴이 한국어로 나오게 — 번역 mock 은 언어를 정하지 않는다
  await i18n.changeLanguage("ko");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-15T12:00:00"));
  st.search = "";
  st.list = [
    tx(1, 15, 12_000),
    tx(2, 14, 5_000),
    tx(3, 14, 450_000, {
      expenseType: "INCOME",
    }),
  ];
  st.otherMonthLoading = false;
  st.failed = false;
  st.transfersLoading = false;
  if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

/** 페이지처럼 — 연 것은 갈림 밖이 들고 시트 · 확인창도 거기서 그린다(I-wrap-b1 ε 9) */
function Host() {
  const screen = useExpenseScreen();
  return (
    <>
      <ExpenseMobile onAddTx={() => {}} screen={screen} />
      <ExpenseOverlays screen={screen} mobile />
    </>
  );
}
const render = () =>
  act(() =>
    // 줄 밀기 확인창이 useConfirmFail(스낵바)을 쓴다 — 앱 맨 위처럼 공급자를 둔다
    root.render(
      <SnackbarProvider>
        <Host />
      </SnackbarProvider>,
    ),
  );
const byName = (name: string) =>
  Array.from(container.querySelectorAll<HTMLElement>("button")).find(
    (b) => (b.getAttribute("aria-label") ?? b.textContent) === name,
  );
const click = (el: HTMLElement | undefined) => {
  expect(el, "누를 단추가 있다").toBeTruthy();
  act(() => el!.click());
};

describe("머리 — 단추 · 요약 · 달력 (I-07 7 · 8 · 11)", () => {
  it("월 이동 · 거르기 · 추가는 이름이 있는 아이콘 단추다 — 개수 배지가 없다", () => {
    render();
    for (const name of ["이전 달", "다음 달", "필터", "거래 추가"])
      expect(byName(name), name).toBeTruthy();

    // 걸린 조건은 아래 칩 줄이 말한다 — 거르기 단추 안에 숫자가 없다
    st.search = "assetId=1";
    render();
    expect(shown(byName("필터")!)).toBe("");
    expect(byName("필터")!.querySelector("span")).toBeNull();
  });

  it('"소비 요약" 과 "월 달력" 은 하나만 펼친다', () => {
    render();
    const summary = () => byName("소비 요약")!;
    const month = () => byName("월 달력")!;
    const rows = () => container.querySelectorAll("[data-slot=list-item]");
    const before = rows().length;

    click(summary());
    expect(summary().getAttribute("aria-expanded")).toBe("true");
    expect(month().getAttribute("aria-expanded")).toBe("false");
    expect(rows().length).toBe(before + 3);

    click(month());
    expect(month().getAttribute("aria-expanded")).toBe("true");
    expect(summary().getAttribute("aria-expanded")).toBe("false");
    expect(rows().length).toBe(before);

    click(summary());
    expect(summary().getAttribute("aria-expanded")).toBe("true");
    expect(month().getAttribute("aria-expanded")).toBe("false");
  });

  it("펼친 요약은 카드 · 그림자 없이 보기만 하는 List 줄 셋이다 — 수입 + · 지출 −", () => {
    render();
    click(byName("소비 요약"));
    const section = container.querySelector<HTMLElement>(
      "ul[data-slot=list]:not([class*=gutter])",
    );
    const lists = Array.from(
      container.querySelectorAll<HTMLElement>("ul[data-slot=list]"),
    );
    const summary = lists.find((l) => l.textContent?.includes("합계"));

    expect(section).not.toBeNull();
    expect(summary, "요약 목록").toBeTruthy();
    expect(summary!.closest("[data-slot=card]")).toBeNull();
    expect(summary!.className).not.toMatch(/shadow|animate/);
    expect(shown(summary!)).toContain("+450,000");
    expect(shown(summary!)).toContain("−12,000");
    // 화면 끝까지 — ds List 는 w-full 이라 음수 여백만으로는 왼쪽으로 밀리기만 한다(오른쪽 48 모자람). 폭을 +2×gutter 로 준다
    const list = container.querySelector("ul[data-slot=list]")!;
    expect(list.className).toContain(
      "w-[calc(100%+2*var(--spacing-global-gutter))]",
    );
    expect(list.className).toContain("-mx-global-gutter");
  });

  it("오는 날 글자는 fg-neutral-subtle 이고 불투명도로 흐리지 않는다", () => {
    render();
    const num = (d: string) =>
      Array.from(container.querySelectorAll<HTMLElement>("button span")).find(
        (s) => s.textContent === d && s.className.includes("rounded-full"),
      )!;
    // 오늘 15 일(목) 이후 — 한 주만 보인다: 11 ~ 17
    const future = num("17");
    const past = num("13");

    expect(future.className).toContain("text-fg-neutral-subtle");
    expect(future.className).not.toMatch(/opacity/);
    expect(future.style.opacity).toBe("");
    expect(past.className).not.toContain("text-fg-neutral-subtle");
  });

  it("머리는 Scroll Auto Hide 다 — 옛 접힘(max-h · compact)이 아니다", () => {
    render();
    const head = container.querySelector("[data-scroll-auto-hide]");

    expect(head).not.toBeNull();
    expect(shown(head!)).toContain("소비 요약");
    expect(container.querySelector("[data-ledger-collapse]")).toBeNull();
  });
});

describe("고정 덩어리 — 달 줄 + (주 달력 또는 칩 줄)", () => {
  it("평소: 주 달력 · 꺾쇠가 머리 안 남는 부분(Keep)이고 총액 · [소비 요약] 은 숨는 부분이다", () => {
    render();
    const pin = container.querySelector<HTMLElement>(
      "[data-scroll-auto-hide]",
    )!;
    const keep = pin.querySelector<HTMLElement>("[data-ledger-keep]")!;
    expect(keep.querySelector('[aria-label="월 달력"]')).not.toBeNull();
    expect(shown(keep)).not.toContain("소비 요약");
    expect(shown(pin)).toContain("소비 요약");
    expect(
      container.querySelector("[data-ledger-bar]")!.className.split(" "),
    ).toContain("sticky");
  });

  it("거르기 중: 칩 줄이 Keep 으로 남고(sticky Pin 안, 위에 숨는 부분 없음) 달 줄도 남는다", () => {
    st.search = "assetId=1";
    render();
    const pin = container.querySelector<HTMLElement>(
      "[data-scroll-auto-hide]",
    )!;
    const keep = pin.querySelector<HTMLElement>("[data-ledger-keep]")!;
    expect(pin.className.split(" ")).toContain("sticky");
    // 칩 줄 — 걸린 자산 이름이 Keep 안에 있다
    expect(shown(keep)).toContain("생활비 통장");
    // 숨는 부분이 없다 — Keep 이 Pin 의 첫 자식
    expect(pin.firstElementChild).toBe(keep);
    expect(shown(pin)).not.toContain("소비 요약");
    expect(container.querySelector("[data-ledger-bar]")).not.toBeNull();
  });

  it("거르기 중 칩 줄 아래에 여백(pb-x3) 뒤 주 달력 덩어리와 같은 선 하나를 긋는다", () => {
    st.search = "assetId=1";
    render();
    const keep = container.querySelector<HTMLElement>("[data-ledger-keep]")!;
    const chips = keep.firstElementChild as HTMLElement;
    expect(chips.className.split(" ")).toEqual(
      expect.arrayContaining(["pt-x2", "pb-x3"]),
    );
    const line = keep.lastElementChild as HTMLElement;
    expect(line.getAttribute("data-slot")).toBe("divider");
    expect(keep.querySelectorAll("[data-slot=divider]").length).toBe(1);
    // 평소 주 달력 덩어리의 선과 같은 부품 · 같은 클래스
    act(() => root.unmount());
    root = createRoot(container);
    st.search = "";
    render();
    const calLine = container
      .querySelector("[data-ledger-keep]")!
      .querySelector<HTMLElement>("[data-slot=divider]")!;
    expect(calLine.className).toBe(line.className);
  });
});

describe("날짜 묶음 (I-07 14)", () => {
  it("머리는 h2 · List Header(t4 · 500)이고 그날 합계는 머리 안에 있다", () => {
    render();
    const headers = container.querySelectorAll<HTMLElement>(
      "[data-slot=list-header]",
    );

    expect(headers.length).toBe(2);
    const h = headers[0]!;
    expect(h.className).toContain("text-t4");
    expect(h.className).toContain("font-medium");
    expect(shown(h.querySelector("h2")!)).toContain("10월 15일 (목)");
    expect(shown(h.querySelector("h2")!)).toContain("오늘");
    // 합계는 h2 밖이라 머리말 이름에 섞이지 않는다
    expect(shown(h.querySelector("h2")!)).not.toContain("12,000");
    expect(shown(h)).toContain("12,000");
  });

  it("날짜 글은 요일 형식이다 — 올해 '10월 14일 (수)' + 어제, 할 일 원장과 같은 꼴(옛 '26. 10. 14(수)' 이 아니다)", () => {
    render();
    const h2 = Array.from(container.querySelectorAll("h2")).map(
      (e) => e.textContent ?? "",
    );
    expect(h2[1]).toContain("10월 14일 (수)");
    expect(h2[1]).toContain("어제");
    expect(h2.join(" ")).not.toMatch(/\d{2}\. \d+\. \d+\(/);
  });

  it("다른 해면 표준 + 요일 '2026년 10월 15일 (목)' — 오늘 · 어제는 붙지 않는다", () => {
    vi.setSystemTime(new Date("2027-01-05T12:00:00"));
    st.search = "month=2026-10";
    render();
    const h2 = Array.from(container.querySelectorAll("h2")).map(
      (e) => e.textContent ?? "",
    );
    expect(h2[0]).toContain("2026년 10월 15일 (목)");
    expect(h2[0]).not.toContain("오늘");
  });

  it("영어는 'E, MMM d' — 'Thu, Oct 15'", async () => {
    await i18n.changeLanguage("en");
    render();
    expect(shown(container.querySelector("h2")!)).toContain("Thu, Oct 15");
  });

  it("지출 합계는 fg-neutral · 수입은 fg-brand + '+' 다", () => {
    render();
    const headers = container.querySelectorAll<HTMLElement>(
      "[data-slot=list-header]",
    );
    const second = headers[1]!;
    const out = second.querySelector("span.text-fg-neutral");
    const inc = second.querySelector("span.text-fg-brand");

    expect(shown(out!)).toContain("5,000");
    expect(shown(inc!)).toContain("+450,000");
  });
});

/**
 * 결과 자리가 남은 높이를 채우는가 — Result Section(grow)의 부모부터 [root] 까지 조상마다 세로 flex · 늘어남(flex-1 · grow)이어야
 * 결과가 남은 자리의 가운데에 선다(groo-design result-section.md "놓인 자리의 가운데"). 끊는 조상의 class 를 돌려준다
 */
function fillBreaks(rs: Element, root: Element): string[] {
  const broken: string[] = [];
  for (let el = rs.parentElement; el; el = el.parentElement) {
    const c = el.classList;
    const fills =
      c.contains("flex") &&
      c.contains("flex-col") &&
      (c.contains("flex-1") || c.contains("grow"));
    if (!fills) broken.push(el.className || el.tagName);
    if (el === root) break;
  }
  return broken;
}

describe("비어 있음 · 실패 · 불러오기 (I-07 16)", () => {
  it("이 달 거래가 0건이면 '거래가 없어요' + 설명, 버튼은 없다", () => {
    st.list = [];
    render();
    const result = container.querySelector("[data-slot=result-section]");

    expect(shown(result!)).toContain("10월 거래가 없어요");
    expect(result?.querySelector("button")).toBeNull();
  });

  it("걸러서 0건이면 '조건에 맞는 거래가 없어요' + 깔때기 아이콘 · 버튼 없음", () => {
    st.list = [];
    st.search = "assetId=1";
    render();
    const result = container.querySelector<HTMLElement>(
      "[data-slot=result-section]",
    );

    expect(shown(result!)).toContain("조건에 맞는 거래가 없어요");
    expect(shown(result!)).toContain("조건을 바꾸거나 지워보세요.");
    expect(result?.querySelector("svg.lucide-funnel-x")).not.toBeNull();
    expect(result?.querySelector("button")).toBeNull();
  });

  it("불러오지 못하면 실패로 그린다 — 오류 원문을 화면에 내지 않고 '다시 시도' 가 있다", () => {
    st.failed = true;
    render();
    const result = container.querySelector<HTMLElement>(
      "[data-slot=result-section]",
    );

    expect(shown(result!)).toContain("거래를 불러오지 못했어요");
    expect(shown(result!)).not.toMatch(/Error|undefined|500/);
    expect(result?.querySelector("button")).not.toBeNull();
    // 0원 · 빈 달로 거짓말하지 않는다
    expect(shown(container)).not.toContain("거래가 없어요");
  });

  it("실패 · 0건 — 결과가 머리 · 주 달력 아래 남은 자리의 세로 가운데(원장 · 목록이 세로 flex 로 늘어난다)", () => {
    for (const failed of [true, false]) {
      st.failed = failed;
      st.list = [];
      render();
      const rs = container.querySelector("[data-slot=result-section]")!;
      const shell = rs.closest("[data-row-list]")!.parentElement!;
      expect(fillBreaks(rs, shell)).toEqual([]);
    }
  });

  it("달을 옮기면 달 이름은 바로 바뀌고 숫자 · 목록 자리만 기다린다 — 옛 달 숫자를 남기지 않는다", () => {
    render();
    expect(shown(container)).toContain("10월");
    expect(shown(container)).toContain("12,000원");

    st.otherMonthLoading = true;
    click(byName("이전 달"));

    expect(shown(container)).toContain("9월");
    expect(container.querySelector("[aria-busy=true]")).not.toBeNull();
    // 옛 달(10월)의 합계 · 거래가 9월 머리 아래 남아 있지 않다
    expect(shown(container)).not.toContain("12,000원");
    expect(
      container.querySelectorAll("[data-slot=list-header] h2").length,
    ).toBe(0);
  });
});

describe("알림 · 검색에서 들어온 줄 (I-07 6 · ?txId=)", () => {
  it("그 줄을 List 강조 바탕으로 알리고 가운데로 옮긴다 — 이체 목록이 늦게 와 줄이 나중에 그려져도", () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    st.search = "txId=2";
    st.transfersLoading = true;
    render();
    // 아직 줄이 없다 — 옮길 곳이 없다
    expect(scrollIntoView).not.toHaveBeenCalled();

    // 이체 목록이 도착한다 — 거래 수는 그대로지만 줄이 그려진다(예전엔 여기서 한 번도 옮기지 못했다)
    st.transfersLoading = false;
    render();

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "center",
    });
    // ds List 의 강조 바탕(brand-weak · 누름 brand-weak-pressed) — 손으로 짠 before: 바탕이 아니다
    const hl = container
      .querySelector('[class*="bg-bg-brand-weak"]')
      ?.closest("[data-slot=list-item]");
    expect(shown(hl!)).toContain("가게2");
    expect(container.innerHTML).toContain("bg-bg-brand-weak-pressed");
    expect(container.innerHTML).not.toContain("before:bg-bg-brand-weak");
    expect(container.innerHTML).not.toContain("brand-subtle");
  });
});

describe("검수 고침 — 요약 0 원 · 실패 틀 · 빼기 부호", () => {
  it("요약을 펼친 채 달을 옮기면 받는 동안 0 원 줄을 그리지 않고 [소비 요약] 을 막는다", () => {
    render();
    click(byName("소비 요약"));
    st.otherMonthLoading = true;
    click(byName("이전 달"));

    const summary = byName("소비 요약")!;
    expect(summary.hasAttribute("disabled")).toBe(true);
    // 펼친 줄이 보이므로 펼침 상태를 그대로 말한다(막힘은 disabled 가 말한다)
    expect(summary.getAttribute("aria-expanded")).toBe("true");
    const lists = Array.from(
      container.querySelectorAll<HTMLElement>("ul[data-slot=list]"),
    ).filter((l) => l.textContent?.includes("합계"));
    for (const l of lists) expect(shown(l)).not.toMatch(/[+−]0원|0원/);
  });

  it("불러오지 못해도 머리 · 주 달력은 그대로 그린다(틀 먼저) — 합계는 비고 [소비 요약] 은 막힌다", () => {
    st.failed = true;
    render();

    for (const name of ["이전 달", "다음 달", "필터", "거래 추가", "월 달력"])
      expect(byName(name), name).toBeTruthy();
    expect(byName("소비 요약")!.hasAttribute("disabled")).toBe(true);
    expect(
      container.querySelector("[data-slot=result-section]"),
    ).not.toBeNull();
  });

  it("빼기는 U+2212 다 — 그날 합계 · 칸 금액", () => {
    render();
    const head = container.querySelector("[data-slot=list-header]")!;
    expect(shown(head)).toContain("−12,000");
    expect(shown(head)).not.toContain("-12,000");
    const cell = container.querySelector("button[data-sel]")!;
    expect(shown(container)).toContain("−5,000");
    expect(cell).toBeTruthy();
  });

  it("날 칸 이름에 그날 지출 · 수입이 원까지 든다 — 칸 금액이 점이어도 낭독은 같다(B3 2A)", () => {
    render();
    const names = Array.from(
      container.querySelectorAll<HTMLElement>("button[data-sel]"),
    ).map((b) => b.getAttribute("aria-label") ?? "");
    expect(names.length).toBeGreaterThan(0);
    expect(names.some((n) => /지출 −5,000원/.test(n))).toBe(true);
    // 금액이 없는 날은 날짜만
    expect(names.some((n) => !/지출|수입/.test(n) && n.length > 0)).toBe(true);
    // 앱과 같은 이름 꼴
    expect(names).toContain("10월 14일 (수), 지출 −5,000원, 수입 +450,000원");
    expect(names).toContain("10월 13일 (화)");
  });

  it("금액을 가리면 날 칸 이름에 금액 대신 '금액 가림' — 금액 없는 날은 그대로", () => {
    act(() => setHiddenCardsLocal(CALENDAR_CELL_CARDS));
    render();
    const names = Array.from(
      container.querySelectorAll<HTMLElement>("button[data-sel]"),
    ).map((b) => b.getAttribute("aria-label") ?? "");
    expect(names).toContain("10월 14일 (수), 금액 가림");
    expect(names.join("|")).not.toMatch(/5,000|450,000/);
    expect(names).toContain("10월 13일 (화)");
    act(() => setHiddenCardsLocal([]));
  });
});

describe("첫 진입 스켈레톤 — 실제 달력과 같은 주 · 같은 칸", () => {
  const renderSkel = (month?: string) =>
    act(() => root.render(<ExpenseMobileSkeleton month={month} />));
  const cells = () =>
    Array.from(
      container.querySelectorAll<HTMLElement>(
        "[data-slot=ledger-cell], div.group\\/cell",
      ),
    );

  it("이 달이면 오늘이 든 주를 그리고 오는 날(16 · 17)만 옅게 한다", () => {
    renderSkel("2026-10");
    const days = cells().map((c) => c.querySelector("span"));
    expect(days.map((d) => d?.textContent)).toEqual([
      "11",
      "12",
      "13",
      "14",
      "15",
      "16",
      "17",
    ]);
    const subtle = days
      .filter((d) => d?.className.includes("text-fg-neutral-subtle"))
      .map((d) => d?.textContent);
    expect(subtle).toEqual(["16", "17"]);
  });

  it("머리 금액 자리 스켈레톤은 금액 표지 안 — 머리가 그 폭으로 단추 자리를 판정한다(300% 에서 단추와 겹치지 않는다)", () => {
    renderSkel("2026-10");
    const head = container.querySelector("[data-slot=ledger-head]")!;
    const amount = head.querySelector("[data-amount-row-amount]");
    expect(amount).not.toBeNull();
    expect(
      amount!.querySelector("[data-slot=skeleton][data-text=t9]"),
    ).not.toBeNull();
  });

  it("?month= 가 다른 달이면 그 달 첫 주 — 달 밖 자리는 숫자 없는 빈 칸이다", () => {
    renderSkel("2026-09");
    const cs = cells();
    // 2026-09 는 화요일 시작 — 일 · 월 빈 칸, 1 ~ 5
    expect(cs.map((c) => c.querySelector("span")?.textContent ?? "")).toEqual([
      "",
      "",
      "1",
      "2",
      "3",
      "4",
      "5",
    ]);
  });

  it("오는 달이면 첫 주 전체가 옅다", () => {
    renderSkel("2026-11");
    const subtle = cells().map((c) =>
      c.querySelector("span")?.className.includes("text-fg-neutral-subtle"),
    );
    expect(subtle).toEqual(Array(7).fill(true));
  });
});

describe("고른 달은 주소에 (I-wrap-b1 ε 9)", () => {
  it("달을 옮기면 `?month=` 에 적는다 — 폭이 768 을 넘나들어 넓은 화면이 같은 주소를 읽어도 보던 달이 남는다", () => {
    st.search = "month=2026-10&txId=2";
    render();
    click(byName("이전 달"));
    const p = new URLSearchParams(st.search);
    expect(p.get("month")).toBe("2026-09");
    // 다른 달로 옮기면 들어온 줄 강조는 남기지 않는다(넓은 화면과 같다)
    expect(p.get("txId")).toBeNull();
    expect(shown(container)).toContain("9월");
  });
});

describe("주소의 달이 이상하면 이번 달 (I-wrap-b1 ε 9)", () => {
  it.each(["abc", "2026-13", "", "9999-01"])(
    "?month=%s — 이번 달(2026년 10월)과 그 달 거래를 그린다",
    (raw) => {
      st.search = `month=${raw}`;
      render();
      expect(shown(container)).toContain("10월");
      expect(shown(container)).not.toMatch(/9999|NaN/);
      expect(shown(container)).toContain("12,000원");
    },
  );
});

describe("주소가 달을 바꿔도 같은 정리 (I-wrap-b1 ε 검수 L4)", () => {
  it("뒤로 · 앞으로 · 링크로 ?month= 가 바뀌면 펼친 달력을 접고 새 달을 보인다 — ‹ › 와 같은 길", () => {
    st.search = "month=2026-10";
    render();
    const month = () => byName("월 달력")!;
    click(month());
    expect(month().getAttribute("aria-expanded")).toBe("true");

    // 주소만 바뀐다(브라우저 뒤로 · 같은 화면 링크) — ‹ › 를 누르지 않았다
    st.search = "month=2026-09";
    render();

    expect(shown(container)).toContain("9월");
    expect(month().getAttribute("aria-expanded")).toBe("false");
  });
});

// 디자인시스템 판정(2026-12-15) — 영어 칸 툴팁이 "−" | "₩230,000" 으로 줄이 끊겼다. 부호(− · +)와 ₩ 는 줄바꿈 규칙에서 둘 다
// 앞붙이라 그 사이가 끊을 자리가 된다. 스펙 돈 규칙에서 부호와 금액 사이는 끊을 자리가 아니다 — 부호 뒤에 U+2060(WORD JOINER)을
// 두어 한 덩어리로 묶는다. 판정(2026-12-20): 잇기 글자는 글 값이 아니라 그리는 자리의 aria-hidden 상자(ds withJoiners — #773 과 같은
// 방식)에 둔다 — 글에 바로 넣으면 크로미움이 읽는 이름에 남는다. 칸 이름(낭독)은 그대로다.
describe("영어 칸 툴팁 — 부호와 ₩ 금액은 한 덩어리", () => {
  it("올리면 뜨는 툴팁의 지출 · 수입은 부호 뒤가 aria-hidden U+2060 상자로 ₩ 에 이어진다", async () => {
    await i18n.changeLanguage("en");
    render();
    const cell = Array.from(
      container.querySelectorAll<HTMLElement>("button[data-sel]"),
    ).find((b) => b.textContent?.includes("450,000"));
    expect(cell, "14일 칸").toBeTruthy();
    act(() => {
      cell!.dispatchEvent(
        new MouseEvent("mouseover", { bubbles: true, relatedTarget: null }),
      );
    });
    const text = container.textContent ?? "";
    expect(text).toContain("−\u2060₩5,000");
    expect(text).toContain("+\u2060₩450,000");
    // 이어 두지 않은 부호 + ₩ 가 하나도 없다
    expect(text).not.toMatch(/[−+]₩/);
    // 잇기 글자는 모두 aria-hidden 상자 안 — 읽는 글에 남지 않는다
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!/\u2060/.test(n.nodeValue ?? "")) continue;
      expect(n.nodeValue).toBe("\u2060");
      expect(n.parentElement?.getAttribute("aria-hidden")).toBe("true");
    }
    // 칸 이름(낭독)은 숫자를 그대로 읽는다 — 잇는 글자가 들지 않는다
    expect(cell!.getAttribute("aria-label") ?? "").not.toContain("⁠");
  });
});
