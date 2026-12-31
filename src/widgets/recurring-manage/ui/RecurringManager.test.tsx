// 반복 거래 관리(I-20 D 21 ~ 25) — 종류별 묶음(지출 → 수입 → 이체) · 묶음 머리 "이번 달" 합 · 줄 · 줄 누름 = 상세 · 줄 ⋮ 없음.
// 합은 규칙으로 센다(매주 · 매년 포함, 쉬는 반복 제외) — 셈 표 자체는 recurring-schedule.test.ts 가 본다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SwipeActionsProvider } from "@/shared/ds/swipe-actions";
import { MINUS } from "@/shared/lib/groo/format";
import type { RecurringTransaction } from "@/entities/recurring-transaction";
import type { TxKind } from "@/entities/expense";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const state = vi.hoisted(() => ({
  items: [] as RecurringTransaction[],
  isLoading: false,
  isError: false,
  // 켜기/멈추기 — 다음 요청의 실패(없으면 성공) · 다시 받기가 돌려줄 목록
  toggleError: null as unknown,
  toggles: 0,
  refetched: null as RecurringTransaction[] | null,
  snack: [] as Array<{
    message: string;
    tone?: string;
    action?: { label?: string; onClick: () => void };
  }>,
}));

vi.mock("@/features/recurring-transaction", () => ({
  useRecurringTransactions: () => ({
    data: state.isError ? undefined : state.items,
    isLoading: state.isLoading,
    isError: state.isError,
    refetch: async () => ({ data: state.refetched ?? state.items }),
  }),
  useToggleRecurringTransaction: () => {
    const run = async () => {
      state.toggles += 1;
      if (state.toggleError) throw state.toggleError;
    };
    return {
      mutate: (
        _id: number,
        o?: { onSuccess?: () => void; onError?: (e: unknown) => void },
      ) => {
        run().then(
          () => o?.onSuccess?.(),
          (e: unknown) => o?.onError?.(e),
        );
      },
      mutateAsync: run,
      isPending: false,
    };
  },
  useDeleteRecurringTransaction: () => ({
    mutate: () => {},
    mutateAsync: () => Promise.resolve(),
    isPending: false,
  }),
}));
vi.mock("@/features/expense", () => ({
  useExpenseCategories: () => ({ data: [], isLoading: false }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      o ? `${k}${JSON.stringify(o)}` : k,
    i18n: { language: "ko" },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@/shared/ds/snackbar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/ds/snackbar")>()),
  useSnackbar: () => ({
    show: (o: (typeof state.snack)[number]) => void state.snack.push(o),
    dismiss: () => {},
  }),
}));
// 추가·상세 다이얼로그는 자체 쿼리를 여럿 건다 — 여기선 목록만 본다.
vi.mock("@/features/recurring-transaction/ui/RecurringAddDialog", () => ({
  // 수정으로 열렸는지만 본다(추가는 그리지 않는다)
  RecurringAddDialog: (p: { recurring?: { rowId: number } }) =>
    p.recurring ? (
      <div data-testid="recurring-edit" data-id={p.recurring.rowId} />
    ) : null,
}));
vi.mock("@/features/recurring-transaction/ui/RecurringDetailDialog", () => ({
  // 열렸는지만 본다 — 안의 내용은 이 다이얼로그의 자기 테스트가 본다.
  RecurringDetailDialog: (p: {
    item: { rowId: number };
    onToggle?: () => void;
  }) => (
    <div data-testid="recurring-detail" data-id={p.item.rowId}>
      <button type="button" data-testid="toggle" onClick={p.onToggle} />
    </div>
  ),
}));

const { RecurringManager } = await import("./RecurringManager");

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  state.items = [];
  state.isLoading = false;
  state.isError = false;
  state.toggleError = null;
  state.toggles = 0;
  state.refetched = null;
  state.snack = [];
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const txOf = (
  amount: number,
  expenseType: TxKind = "EXPENSE",
): RecurringTransaction => ({
  rowId: 1,
  userRowId: 1,
  categoryRowId: null,
  categoryName: null,
  assetRowId: null,
  assetName: null,
  toAssetRowId: null,
  toAssetName: null,
  fee: null,
  interestAmount: null,
  sourceExpenseRowId: null,
  expenseType,
  amount,
  description: "구독",
  merchant: null,
  paymentMethod: null,
  frequency: "MONTHLY",
  intervalValue: 1,
  dayOfWeek: null,
  dayOfMonth: 1,
  executionTime: null,
  startDate: "2026-01-01",
  endDate: null,
  maxOccurrences: null,
  executedCount: 0,
  nextExecutionDate: "2099-01-01",
  lastExecutedAt: null,
  isActive: "Y",
  autoLog: false,
  notifyDayBefore: false,
  createAt: "2026-01-01T00:00:00",
  modifyAt: "2026-01-01T00:00:00",
});

// 시험 시계 고정 — 이번 달 = 2026년 10월(데이터의 날짜도 이 달에 걸려 있다)
const NOW = new Date(2026, 9, 23);

function render(mobile: boolean): string {
  act(() =>
    root.render(
      <SwipeActionsProvider>
        <RecurringManager mobile={mobile} now={NOW} />
      </SwipeActionsProvider>,
    ),
  );
  return container.textContent ?? "";
}

const named = (id: number, over: Partial<RecurringTransaction>) => ({
  ...txOf(7_000),
  rowId: id,
  ...over,
});

describe.each([
  ["폰", true],
  ["데스크톱", false],
])("종류별 묶음 (%s)", (_label, mobile) => {
  it("묶음 차례는 지출 → 수입 → 이체 · 빈 묶음은 그리지 않는다", () => {
    state.items = [
      named(1, { expenseType: "TRANSFER", description: "이체줄" }),
      named(2, { expenseType: "INCOME", description: "수입줄" }),
      named(3, { description: "지출줄" }),
    ];
    render(mobile);
    const heads = [...container.querySelectorAll("h2")].map(
      (h) => h.textContent,
    );
    expect(heads).toEqual([
      'groupTitle{"kind":"kindExpense","count":1}',
      'groupTitle{"kind":"kindIncome","count":1}',
      'groupTitle{"kind":"kindTransfer","count":1}',
    ]);
    state.items = [named(3, { description: "지출줄" })];
    render(mobile);
    expect(container.querySelectorAll("h2")).toHaveLength(1);
  });

  it("지출 합은 U+2212 부호 · 수입 합은 + · 이체 묶음에는 합이 없다", () => {
    state.items = [
      named(1, {
        description: "지출줄",
        amount: 7_560,
        startDate: "2026-01-01",
      }),
      named(2, {
        expenseType: "INCOME",
        description: "수입줄",
        amount: 3_200_000,
      }),
      named(3, { expenseType: "TRANSFER", description: "이체줄" }),
    ];
    const out = render(mobile);
    expect(out).toContain(`monthLead ${MINUS}7,560원`);
    expect(out).toContain("monthLead +3,200,000원");
    expect(out.match(/monthLead/g)).toHaveLength(2);
  });

  it("쉬는 반복은 합에서 빼고 줄에 배지를 단다(흐리지 않는다)", () => {
    state.items = [
      named(1, { description: "쉬는줄", amount: 9_999, isActive: "N" }),
    ];
    const out = render(mobile);
    // 합이 0 이면 부호 없이 "0원"(앱과 같다)
    expect(out).toContain("monthLead 0원");
    expect(out).not.toContain(`${MINUS}0원`);
    expect(out).toContain("paused");
    const row = container.querySelector<HTMLElement>("[data-slot=list-item]")!;
    expect(row.style.opacity).toBe("");
  });

  it("목록이 없으면 빈 화면 · 실패하면 실패 화면", () => {
    state.items = [];
    expect(render(mobile)).toContain("emptyTitle");
    state.isError = true;
    expect(render(mobile)).toContain("loadFailed");
  });
});

// 화면 전체 결과는 흰 면의 남은 자리 세로 가운데(groo-design result-section.md) — jsdom 은 배치를 재지 않아 구조를 잠근다:
// 폰 껍데기가 세로 flex · 남은 높이 채움(flex-1)이고, 결과(ResultSection — grow)가 그 바로 아래 자식이다.
describe("줄 설명 — 다음 날짜 · 주기", () => {
  it("항목은 통째로 다음 줄로 가되, 칸보다 길면 안의 띄어쓰기에서 바뀐다 — 구분은 상자 안 끝(320 · 글자 200% 에서 화면 밖으로 나갔다)", () => {
    state.items = [txOf(9900)];
    act(() =>
      root.render(
        <SwipeActionsProvider>
          <RecurringManager mobile addRequest={0} />
        </SwipeActionsProvider>,
      ),
    );
    const group = container.querySelector("[data-slot=tag-group]")!;
    const items = [...group.querySelectorAll("[data-slot=tag-group-item]")];
    expect(items.length).toBeGreaterThan(1);
    const boxes = items.map((it) => it.querySelector("[data-chunk]")!);
    for (const box of boxes) {
      expect(box.className).toContain("inline-block");
      expect(box.className).toContain("max-w-full");
    }
    // 띄어쓰기를 NBSP 로 묶지 않는다 — NBSP 는 구분 "\u00a0·" 앞 하나뿐
    expect(boxes[0]!.textContent!.match(/\u00a0/g)).toEqual(["\u00a0"]);
    expect(boxes[0]!.textContent!.endsWith("\u00a0·")).toBe(true);
    expect(boxes[boxes.length - 1]!.textContent).not.toContain("\u00a0");
  });
});

describe("폰 — 결과는 남은 자리 가운데, 목록은 그대로", () => {
  const phone = () =>
    container.querySelector<HTMLElement>("[data-slot=recurring-phone]")!;
  const classes = (el: Element) => el.getAttribute("class")?.split(/\s+/) ?? [];

  it.each([
    ["비어 있음", false],
    ["실패", true],
  ])(
    "%s — 껍데기가 세로 flex · flex-1, 결과가 바로 아래 자식(grow)",
    (_n, err) => {
      state.items = [];
      state.isError = err;
      render(true);
      expect(classes(phone())).toEqual(
        expect.arrayContaining(["flex", "flex-1", "flex-col"]),
      );
      const result = phone().querySelector(
        ":scope > [data-slot=result-section]",
      );
      expect(result).not.toBeNull();
      expect(classes(result!)).toContain("grow");
    },
  );

  it("목록 — 결과가 없고 늘어나는 자식이 없다(위에 그대로 선다)", () => {
    state.items = [named(1, { description: "지출줄" })];
    render(true);
    expect(phone().querySelector("[data-slot=result-section]")).toBeNull();
    for (const child of Array.from(phone().children)) {
      expect(classes(child)).not.toContain("grow");
      expect(classes(child)).not.toContain("flex-1");
    }
  });

  it("데스크톱은 껍데기를 두지 않는다(카드 안 결과)", () => {
    state.items = [];
    render(false);
    expect(container.querySelector("[data-slot=recurring-phone]")).toBeNull();
    expect(
      container.querySelector("[data-slot=card] [data-slot=result-section]"),
    ).not.toBeNull();
  });
});

describe("줄", () => {
  const rows = () => [
    ...container.querySelectorAll<HTMLElement>("[data-slot=list-body]"),
  ];

  it("줄 끝 ⋮ 가 없다 — 좁은 목록 줄은 누르면 상세로 들어간다(10-25 원칙)", () => {
    state.items = [txOf(7_000)];
    render(true);
    expect(container.querySelector("button[aria-label*='moreOf']")).toBeNull();
    expect(container.querySelector("[data-slot=menu-trigger]")).toBeNull();
  });

  it("줄을 누르면 상세가 열린다(폰 · 데스크톱 모두)", () => {
    for (const mobile of [true, false]) {
      state.items = [txOf(7_000)];
      render(mobile);
      const r = rows().find((el) => el.textContent?.includes("구독"));
      expect(r).toBeTruthy();
      act(() => r!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
      expect(
        document.body.querySelector("[data-testid='recurring-detail']"),
      ).not.toBeNull();
      act(() => root.render(<div />));
    }
  });

  it("지출 금액은 빨강이 아니라 fg-neutral · 수입은 fg-brand", () => {
    state.items = [
      named(1, { description: "지출줄" }),
      named(2, { expenseType: "INCOME", description: "수입줄" }),
    ];
    render(true);
    const amounts = [...container.querySelectorAll<HTMLElement>("span")].filter(
      (el) =>
        /^[−+]7,000원$/.test(el.textContent ?? "") &&
        el.className.includes("font-bold"),
    );
    expect(amounts.map((a) => a.className.includes("text-fg-neutral"))).toEqual(
      [true, false],
    );
    expect(amounts[1]!.className).toContain("text-fg-brand");
  });

  it("금액이 0 이면 부호 없이 '0원' — 지출 · 수입 모두, 색도 fg-neutral(+ 와 fg-brand 는 짝 — DESIGN.desk.md 「금액 색」)", () => {
    state.items = [
      named(1, { description: "지출영", amount: 0 }),
      named(2, { expenseType: "INCOME", description: "수입영", amount: 0 }),
    ];
    render(true);
    const amounts = [...container.querySelectorAll<HTMLElement>("span")].filter(
      (el) =>
        /0원$/.test(el.textContent ?? "") && el.className.includes("font-bold"),
    );
    expect(amounts.map((a) => a.textContent)).toEqual(["0원", "0원"]);
    expect(amounts[1]!.className).toContain("text-fg-neutral");
    expect(amounts[1]!.className).not.toContain("text-fg-brand");
    expect(container.textContent).not.toMatch(/[−+]0원/);
  });
});

/**
 * 켜기/멈추기 — 앱(recurring_actions.dart _toggleBody)과 같은 규칙. API 는 뒤집기만 하므로 다시 시도는 먼저 서버 상태를 받아
 * 이미 목표 상태면 보내지 않는다. 응답을 못 받았으면 [다시 시도] 없이 "바뀌었는지 확인하지 못했어요."
 */
describe("켜기/멈추기 실패", () => {
  const openAndToggle = async () => {
    state.items = [named(1, { isActive: "Y" })];
    render(false);
    act(() =>
      [...container.querySelectorAll<HTMLElement>("button, [role=button]")]
        .find((b) => b.textContent?.includes("구독"))!
        .click(),
    );
    await act(async () => {
      container.querySelector<HTMLElement>("[data-testid=toggle]")!.click();
      await Promise.resolve();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  };

  it("실패면 [다시 시도] — 서버가 이미 목표(멈춤)면 보내지 않는다(두 번 뒤집지 않는다)", async () => {
    state.toggleError = new Error("500");
    await openAndToggle();
    expect(state.toggles).toBe(1);
    expect(state.snack[state.snack.length - 1]).toMatchObject({
      message: "pauseFailed",
      tone: "critical",
    });
    // 첫 요청이 서버엔 반영됐다 — 다시 받은 목록은 이미 멈춤
    state.refetched = [named(1, { isActive: "N" })];
    state.toggleError = null;
    await act(async () => {
      state.snack[state.snack.length - 1]!.action!.onClick();
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(state.toggles).toBe(1);
  });

  it("실패면 [다시 시도] — 서버가 아직 켜짐이면 다시 보낸다", async () => {
    state.toggleError = new Error("500");
    await openAndToggle();
    state.refetched = [named(1, { isActive: "Y" })];
    state.toggleError = null;
    await act(async () => {
      state.snack[state.snack.length - 1]!.action!.onClick();
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(state.toggles).toBe(2);
  });

  it('응답을 못 받았으면 [다시 시도] 없이 "바뀌었는지 확인하지 못했어요."', async () => {
    const { WriteUnconfirmedError } = await import("@/shared/api/base");
    state.toggleError = new WriteUnconfirmedError(0);
    await openAndToggle();
    expect(state.snack[state.snack.length - 1]).toEqual({
      message: "query.unconfirmedToggle",
      tone: "critical",
    });
  });
});

/**
 * 지운 계좌를 쓰는 반복 다시 켜기 — 서버 400 EXP_052 는 다시 해도 같다(QA254). [다시 시도] 대신 해결법 글 + [수정],
 * [수정] 은 상세를 닫고 수정 창을 연다. 다른 실패는 그대로 "다시 켜지 못했어요" + [다시 시도].
 */
describe("다시 켜기 — 지운 계좌(EXP_052)", () => {
  const openAndResume = async () => {
    state.items = [named(1, { isActive: "N", assetDeleted: true })];
    render(false);
    act(() =>
      [...container.querySelectorAll<HTMLElement>("button, [role=button]")]
        .find((b) => b.textContent?.includes("구독"))!
        .click(),
    );
    await act(async () => {
      container.querySelector<HTMLElement>("[data-testid=toggle]")!.click();
      await new Promise((r) => setTimeout(r, 0));
    });
  };
  const http400 = (code: string) =>
    Object.assign(new Error("400"), {
      response: { status: 400, data: { success: false, code, message: "x" } },
    });

  it("EXP_052 면 해결법 글 + [수정] — [다시 시도] 가 없다", async () => {
    state.toggleError = http400("EXP_052");
    await openAndResume();
    const last = state.snack[state.snack.length - 1]!;
    expect(last.message).toBe("resumeBlockedDeletedAsset");
    expect(last.tone).toBe("critical");
    expect(last.action?.label).toBe("edit");
    expect(state.snack.some((x) => x.action?.label === "retry")).toBe(false);
  });

  it("[수정] 을 누르면 상세가 닫히고 그 반복의 수정 창이 열린다 — 다시 보내지 않는다", async () => {
    state.toggleError = http400("EXP_052");
    await openAndResume();
    act(() => state.snack[state.snack.length - 1]!.action!.onClick());
    expect(
      container.querySelector("[data-testid=recurring-detail]"),
    ).toBeNull();
    expect(
      container
        .querySelector("[data-testid=recurring-edit]")
        ?.getAttribute("data-id"),
    ).toBe("1");
    expect(state.toggles).toBe(1);
  });

  it("다른 400 은 그대로 — 다시 켜지 못했어요 + [다시 시도]", async () => {
    state.toggleError = http400("EXP_001");
    await openAndResume();
    const last = state.snack[state.snack.length - 1]!;
    expect(last.message).toBe("resumeFailed");
    expect(last.action?.label).toBe("retry");
  });
});
