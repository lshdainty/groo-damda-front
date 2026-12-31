// 요청이 끝나기 전에 그 요청을 부른 화면이 닫혀도 결과가 사라지지 않는다 — `mutate(값, { onError })` 의 콜백은 부른 컴포넌트가
// 사라지면(또 같은 훅으로 다음 요청을 보내면) 불리지 않아, 실패 띠 · 별빛 알림 · 이어지는 요청이 조용히 없어졌다(QA 2026-12-31).
// 반대로 화면을 닫거나 옮기는 일은 그 화면이 아직 떠 있을 때만 한다. 화면마다 실제 요청 · 확인창 · 스낵바로 본다
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";
import type { AssetTransfer } from "@/entities/asset";
import type { Expense } from "@/entities/expense";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
vi.mock("react-i18next", async (importOriginal) => {
  const t = (k: string) => k;
  return {
    ...(await importOriginal<typeof import("react-i18next")>()),
    useTranslation: () => ({ t, i18n: { language: "ko" } }),
  };
});

const { apiClient } = await import("@/shared/api");
const { SnackbarProvider } = await import("@/shared/ds/snackbar");
const { LeftSaveNotice } = await import("./providers");
const { TxDetailDialog } =
  await import("@/widgets/expense-detail/ui/TxDetailDialog");
const { TransferDetailDialog } =
  await import("@/widgets/expense-detail/ui/TransferDetailDialog");
const { DutchPayPage } = await import("@/pages/dutch-pay/ui/DutchPayPage");
const { TodoPage } = await import("@/pages/todo/ui/TodoPage");
const { PresetManager } =
  await import("@/widgets/preset-manage/ui/PresetManager");
const { RecurringManager } =
  await import("@/widgets/recurring-manage/ui/RecurringManager");
const { AssetDetailPage } =
  await import("@/pages/asset-detail/ui/AssetDetailPage");
const { SavingGoalAddDialog } =
  await import("@/widgets/asset-full/ui/SavingGoalAddDialog");

const { AddTxSheet } = await import("@/widgets/add-tx/ui/AddTxSheet");
const { RecurringAddDialog } =
  await import("@/features/recurring-transaction/ui/RecurringAddDialog");
const { MemoPage } = await import("@/pages/memo/ui/MemoPage");
const { BudgetManager } =
  await import("@/widgets/budget-manage/ui/BudgetManager");
const { CategoryManager } =
  await import("@/widgets/category-manage/ui/CategoryManager");
const { CalendarEventFormHost } =
  await import("@/widgets/calendar/ui/CalendarEventFormHost");
const { TradeStepHost } =
  await import("@/widgets/asset-full/ui/trade-step.test-utils");

const AT = "2026-12-30T10:00:00";
/** 시험마다 새 번호 — 지운 표시는 화면이 떠 있는 동안 남는다 */
let row = 5000;
const base = (id = row) => ({
  rowId: id,
  userRowId: 1,
  createAt: AT,
  modifyAt: AT,
});
const expense = (over: Partial<Expense> = {}) =>
  ({
    ...base(),
    categoryRowId: row + 2,
    assetRowId: null,
    assetName: null,
    expenseType: "EXPENSE",
    amount: 3000,
    description: null,
    merchant: "김밥천국",
    expenseDate: AT,
    paymentMethod: null,
    installmentMonths: null,
    refundedAt: null,
    refundTransferRowId: null,
    originalAmount: null,
    originalCurrency: null,
    exchangeRate: null,
    calendarEventRowId: null,
    todoRowId: null,
    autoSource: null,
    ...over,
  }) as Expense;
const transfer = () =>
  ({
    ...base(),
    fromAssetRowId: 1,
    fromAssetName: "가",
    toAssetRowId: 2,
    toAssetName: "나",
    amount: 1000,
    fee: null,
    interestAmount: null,
    description: null,
    transferDate: AT,
    autoSource: null,
  }) as unknown as AssetTransfer;
const asset = () => ({
  ...base(),
  assetName: "통장",
  assetType: "BANK_ACCOUNT",
  balance: 1000,
  cashBalance: 1000,
  holdingBalance: 0,
  currency: "KRW",
  exchangeRate: 1,
  color: null,
  institution: null,
  memo: null,
  sortOrder: 1,
  isIncludedInTotal: "Y",
  isAmountHidden: "N",
  cardCatalog: null,
  holdings: [],
});
const dutch = (id: number, title: string) => ({
  ...base(id),
  sourceExpenseRowId: null,
  title,
  description: null,
  totalAmount: 2000,
  currency: "KRW",
  splitMethod: "EQUAL",
  dutchPayDate: "2026-12-30",
  isSettled: false,
  participants: [1, 2].map((rowId) => ({
    rowId,
    participantName: `p${rowId}`,
    amount: 1000,
    isPaid: false,
    paidAt: null,
    userRowId: rowId === 1 ? 1 : null,
    isPayer: rowId === 1,
  })),
});
const todo = (id: number, title: string) => ({
  ...base(id),
  title,
  content: null,
  priority: "MEDIUM",
  category: null,
  status: "PENDING",
  type: "TODO",
  isPinned: "N",
  dueDate: null,
  completedAt: null,
  sortOrder: 0,
  parentRowId: null,
  tags: [],
  subtaskCount: 0,
  subtaskCompletedCount: 0,
});
const goal = () => ({
  ...base(),
  title: "여행",
  description: null,
  targetAmount: 1000,
  currentAmount: 0,
  currency: "KRW",
  deadlineDate: null,
  icon: null,
  color: null,
  linkedAssetRowId: null,
  sortOrder: 0,
  isAchieved: "N",
  achievedAt: null,
});

/** 받는 길(GET) → data. 앞이 맞는 첫 줄을 쓴다 */
const gets = (): [RegExp, unknown][] => [
  [/asset\/\d+\/recurring-transactions/, { recurringTransactions: [] }],
  [
    /recurring-transactions/,
    {
      recurringTransactions: [
        {
          ...base(),
          categoryRowId: row + 2,
          categoryName: "식비",
          assetRowId: null,
          assetName: null,
          toAssetRowId: null,
          toAssetName: null,
          expenseType: "EXPENSE",
          amount: 1000,
          description: "구독",
          merchant: null,
          frequency: "MONTHLY",
          intervalValue: 1,
          dayOfWeek: null,
          dayOfMonth: 1,
          startDate: "2026-01-01",
          endDate: null,
          maxOccurrences: null,
          executedCount: 0,
          nextExecutionDate: "2027-01-01",
          isActive: "Y",
          autoLog: true,
          notifyDayBefore: false,
        },
      ],
    },
  ],
  [
    /expense-templates/,
    {
      templates: [
        {
          ...base(),
          templateName: "점심",
          categoryRowId: row + 2,
          categoryName: "식비",
          expenseType: "EXPENSE",
          amount: 1000,
          useCount: 0,
          sortOrder: 0,
          lockAmount: "N",
          lastUsedAt: null,
        },
      ],
    },
  ],
  [/expense\/categories/, { categories: [] }],
  [/saving-goals/, { goals: [goal()] }],
  [/asset-trades/, []],
  [/assets$/, { assets: [asset()] }],
  [/todo-tags/, { tags: [] }],
  [/\/todos$/, { todos: [todo(row, "빨래"), todo(row + 1, "설거지")] }],
  [
    /constellations\/today/,
    {
      constellation: { key: "x", name: "별", nameEn: "Star", stars: [] },
      points: 0,
      goal: 100,
    },
  ],
  [/constellations\/sky/, { days: [] }],
  [/dutch-pays/, { dutchPays: [dutch(row, "저녁"), dutch(row + 1, "점심밥")] }],
];

const originalAdapter = apiClient.defaults.adapter;
let root: Root;
let container: HTMLDivElement;
let writes: string[];
/** 기다리는 쓰기 — 부르면 그 답이 온다 */
let pending: ((status: number, data?: unknown) => void)[];

/** 이 시험만 다르게 받는 GET — 앞에서 먼저 맞춘다 */
let extraGets: [RegExp, unknown][];

const respond = (
  config: InternalAxiosRequestConfig,
  data: unknown,
  status = 200,
  code = "X",
) =>
  ({
    data: { success: status === 200, code, message: "", data },
    status,
    statusText: "",
    headers: { "content-type": "application/json" },
    config,
  }) as AxiosResponse;

const setWidth = (width: number) => {
  window.innerWidth = width;
  window.matchMedia = ((query: string) => {
    const max = /max-width:\s*([\d.]+)px/.exec(query);
    const min = /min-width:\s*([\d.]+)px/.exec(query);
    return {
      matches: max
        ? width <= Number(max[1])
        : min
          ? width >= Number(min[1])
          : false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
    };
  }) as unknown as typeof window.matchMedia;
};

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  row += 10;
  writes = [];
  pending = [];
  extraGets = [];
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  setWidth(375);
  apiClient.defaults.adapter = async (config) => {
    const url = (config.url ?? "").split("?")[0]!;
    if (config.method === "get")
      return respond(
        config,
        [...extraGets, ...gets()].find(([re]) => re.test(url))?.[1] ?? {},
      );
    if (url.endsWith("/preview")) return respond(config, {});
    writes.push(`${config.method} ${url}`);
    return new Promise((resolve, reject) =>
      pending.push((status, data = null) =>
        status === 200
          ? resolve(respond(config, data))
          : reject(
              new AxiosError(
                "",
                "ERR",
                config,
                null,
                respond(config, null, status, String(data ?? "X")),
              ),
            ),
      ),
    );
  };
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  apiClient.defaults.adapter = originalAdapter;
});

const settle = () => act(() => new Promise((r) => setTimeout(r, 50)));
const strip = () =>
  document.querySelector("[data-state=open] [data-slot=snackbar-action]");
const snack = () =>
  document.querySelector("[data-slot=snackbar][data-state=open]")
    ?.textContent ?? "";
const press = async (find: () => Element | null | undefined) => {
  await vi.waitFor(() => expect(find()).toBeTruthy(), 3000);
  await act(async () => (find() as HTMLElement).click());
  await settle();
};
const button = (text: string) => () => {
  const found = [
    ...document.querySelectorAll("button,[role=menuitem],[role=switch]"),
  ].filter(
    (b) => b.textContent === text || b.getAttribute("aria-label") === text,
  );
  return found[found.length - 1];
};
const starts = (text: string) => () =>
  [...document.querySelectorAll("button")].find((b) =>
    (b.getAttribute("aria-label") ?? b.textContent ?? "").startsWith(text),
  );
const swipeDelete = () =>
  document.querySelector("[data-slot=swipe-action][data-kind=destructive]");
const confirm = () => document.querySelector("[data-slot=alert-dialog-action]");
/** 가장 오래 기다린 쓰기에 답한다 — 실패면 `data` 가 오류 코드다 */
const answer = async (status: number, data?: unknown) => {
  await vi.waitFor(() => expect(pending.length).toBeGreaterThan(0));
  await act(async () => pending.shift()!(status, data));
  await settle();
};

let client: QueryClient;
/** 화면만 갈아 끼운다 — 스낵바 자리 · 요청 캐시는 앱처럼 그대로 산다 */
const show = async (node: ReactNode, path = "/", mobile = true) => {
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <SnackbarProvider>
          <LeftSaveNotice />
          <MemoryRouter initialEntries={["/before", path]}>
            <Routes>
              <Route element={<Outlet context={{ mobile }} />}>
                <Route path="/desk/asset/:assetId" element={node} />
                <Route path="*" element={node} />
              </Route>
            </Routes>
          </MemoryRouter>
        </SnackbarProvider>
      </QueryClientProvider>,
    ),
  );
  await settle();
};
beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

const close = vi.fn();
beforeEach(() => close.mockReset());

type Detail = [
  name: string,
  node: () => ReactNode,
  steps: (() => Element | null | undefined)[],
  message: string,
];
const details: Detail[] = [
  [
    "거래 삭제",
    () => <TxDetailDialog mobile expense={expense()} onClose={close} />,
    [button("delete"), confirm],
    "txDetail.deleteFailed",
  ],
  [
    "환불 취소",
    () => (
      <TxDetailDialog
        mobile
        expense={expense({ refundedAt: AT })}
        onClose={close}
      />
    ),
    [button("txDetail.refundCancel"), confirm],
    "txDetail.refundCancelFailed",
  ],
  [
    "이체 삭제",
    () => <TransferDetailDialog mobile transfer={transfer()} onClose={close} />,
    [button("delete"), confirm],
    "transferDeleteFailed",
  ],
];

it.each(details)(
  "%s — 실패한 뒤 상세를 닫고 [다시 시도] 가 또 실패하면 띠가 다시 뜬다",
  async (_name, node, steps, message) => {
    await show(node());
    for (const step of steps) await press(step);
    await answer(500);
    await vi.waitFor(() => expect(snack()).toContain(message));
    await show(null);
    for (let again = 0; again < 2; again++) {
      await press(strip);
      await answer(500);
      await vi.waitFor(() => expect(snack()).toContain(message));
      expect(strip()).not.toBeNull();
    }
    expect(writes).toHaveLength(3);
  },
);

it.each(details.filter(([name]) => name !== "환불 취소"))(
  "%s — 상세를 닫은 뒤 [다시 시도] 가 성공해도 그 사이 연 다른 상세를 닫지 않는다",
  async (_name, node, steps) => {
    await show(node());
    for (const step of steps) await press(step);
    await answer(500);
    await vi.waitFor(() => expect(strip()).not.toBeNull());
    await show(null);
    await press(strip);
    await answer(200, {});
    expect(close).not.toHaveBeenCalled();
  },
);

it("거래 삭제 — 상세를 닫은 뒤 [다시 시도] 로 지워 미리 낸 돈이 돌아오면 그 금액을 알린다", async () => {
  await show(<TxDetailDialog mobile expense={expense()} onClose={close} />);
  await press(button("delete"));
  await press(confirm);
  await answer(500);
  await vi.waitFor(() => expect(strip()).not.toBeNull());
  await show(null);
  await press(strip);
  await answer(200, { refundedAmount: 500 });
  await vi.waitFor(() =>
    expect(snack()).toContain("closedCycle.prepaidRefunded"),
  );
});

it("거래 삭제 — 상세가 떠 있으면 지운 뒤 닫는다", async () => {
  await show(<TxDetailDialog mobile expense={expense()} onClose={close} />);
  await press(button("delete"));
  await press(confirm);
  await answer(200, {});
  expect(close).toHaveBeenCalledTimes(1);
});

const leaves: [
  string,
  () => ReactNode,
  (() => Element | null | undefined)[],
  string,
  string?,
][] = [
  [
    "프리셋 삭제",
    () => <PresetManager mobile />,
    [swipeDelete, confirm],
    "preset.deleteFailed",
  ],
  [
    "반복 삭제",
    () => <RecurringManager mobile />,
    [swipeDelete, confirm],
    "deleteFailed",
  ],
  [
    "반복 일시정지",
    () => <RecurringManager mobile />,
    [starts("구독"), button("pause")],
    "pauseFailed",
  ],
];
it.each(leaves)(
  "%s — 요청 중에 화면을 떠나도 실패를 알린다",
  async (_name, node, steps, message) => {
    await show(node());
    for (const step of steps) await press(step);
    await show(null);
    await answer(500);
    await vi.waitFor(() => expect(snack()).toContain(message));
  },
);

it("자산 금액 가리기 — 요청 중에 화면을 떠나도 실패를 알린다", async () => {
  // 폰은 가리기가 수정 폼에 있다 — 바로 바꾸는 토글은 넓은 화면뿐이다
  setWidth(1280);
  await show(<AssetDetailPage />, `/desk/asset/${row}`, false);
  await press(button("assetDetail.hideAmounts"));
  expect(writes).toHaveLength(1);
  await show(null);
  await answer(500);
  await vi.waitFor(() => expect(snack()).toContain("assetDetail.hideFailed"));
});

it("할 일 — 둘을 잇달아 완료하면 먼저 것의 별빛도 알린다", async () => {
  await show(<TodoPage />);
  const boxes = () => [...document.querySelectorAll("[role=checkbox]")];
  await vi.waitFor(() => expect(boxes().length).toBeGreaterThan(1), 3000);
  const [a, b] = boxes();
  await act(async () => (a as HTMLElement).click());
  await act(async () => (b as HTMLElement).click());
  await settle();
  expect(writes).toHaveLength(2);
  await answer(200, { ...todo(row, "빨래"), earnedStarlight: 5 });
  await vi.waitFor(() => expect(snack()).toContain("starToast.progress"));
});

it("더치페이 — 상세를 닫고 다른 상세를 연 뒤 [다시 시도] 가 성공해도 연 상세를 닫지 않는다", async () => {
  await show(<DutchPayPage />);
  await press(starts("저녁"));
  await press(button("delete"));
  await press(confirm);
  await answer(500);
  await vi.waitFor(() => expect(strip()).not.toBeNull());
  const sheet = () => document.querySelector("[role=dialog]");
  await press(
    () =>
      sheet()?.querySelector("[data-slot=bottom-sheet-close]") ??
      sheet()?.querySelector("[aria-label=close]"),
  );
  await vi.waitFor(() => expect(sheet()).toBeNull());
  await press(starts("점심밥"));
  await press(strip);
  await answer(200, {});
  expect(sheet()?.textContent ?? "").toContain("점심밥");
});

it("저축 목표 수정 — 목표를 저장하는 사이 화면을 떠나도 모은 금액을 이어서 보낸다", async () => {
  await show(<SavingGoalAddDialog goal={goal() as never} onClose={close} />);
  const current = [...document.querySelectorAll("input")].find(
    (i) => i.value === "0" || i.value === "",
  )!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(current, "300");
    current.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await press(button("save"));
  expect(writes).toHaveLength(1);
  await show(null);
  await answer(200, goal());
  await vi.waitFor(() => expect(writes).toHaveLength(2));
  expect(writes[1]).toContain("contribute");
});

// 저장하는 사이 폼을 떠났다(1280 이상에서 브라우저 뒤로 가기) — 폼 맨 위 Callout 을 그릴 자리가 없으니 띠로 알린다
const category = () => ({
  ...base(row + 2),
  categoryName: "식비",
  icon: null,
  color: null,
  expenseType: "EXPENSE",
  sortOrder: 0,
  parentRowId: null,
  hasChildren: false,
});
const memo = () => ({
  ...base(),
  title: "장 볼 것",
  content: "우유",
  tag: null,
  color: null,
  isPinned: false,
});
const now = new Date();
const budget = () => ({
  ...base(),
  categoryRowId: row + 2,
  categoryName: "식비",
  budgetAmount: 1000,
  budgetYear: now.getFullYear(),
  budgetMonth: now.getMonth() + 1,
});
const event = () => ({
  ...base(),
  title: "회의",
  description: null,
  eventType: "PERSONAL",
  color: "#2c70bf",
  startDate: AT,
  endDate: "2026-12-30T11:00:00",
  isAllDay: false,
  labelRowId: null,
  labelName: null,
  labelColor: null,
  location: null,
  rrule: null,
  recurrenceId: null,
  isException: false,
  reminders: [],
  calendarRowId: null,
  calendarName: null,
  calendarColor: null,
});
const type = (find: () => HTMLInputElement | null | undefined, v: string) => {
  const el = find();
  if (!el) throw new Error("칸이 없다");
  act(() => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const inputOf = (label: string) => () => {
  const found = [...document.querySelectorAll("label")].find((l) =>
    (l.textContent ?? "").startsWith(label),
  );
  return document.getElementById(
    found?.htmlFor ?? "",
  ) as HTMLInputElement | null;
};

const forms: [name: string, open: () => Promise<void>, message: string][] = [
  [
    "거래",
    async () => {
      extraGets.push([/\/splits$/, { splits: [] }]);
      await show(
        <AddTxSheet
          mobile
          expense={expense({ assetRowId: row, assetName: "통장" })}
          onClose={close}
        />,
      );
      await press(button("save"));
    },
    "addTx.leftExpense",
  ],
  [
    "이체",
    async () => {
      extraGets.push([
        /assets$/,
        {
          assets: [
            { ...asset(), rowId: 1, assetName: "가" },
            { ...asset(), rowId: 2, assetName: "나" },
          ],
        },
      ]);
      await show(
        <AddTxSheet mobile editTransfer={transfer()} onClose={close} />,
      );
      await press(button("save"));
    },
    "addTx.leftTransfer",
  ],
  [
    "반복 거래",
    async () => {
      const recurring = (
        gets().find(([re]) => re.source === "recurring-transactions")![1] as {
          recurringTransactions: never[];
        }
      ).recurringTransactions[0];
      await show(<RecurringAddDialog recurring={recurring} onClose={close} />);
      await press(button("save"));
    },
    "leftSaveFailed",
  ],
  [
    "할 일",
    async () => {
      await show(<TodoPage />);
      await press(starts("빨래"));
      await press(button("edit"));
      await press(button("save"));
    },
    "saveFailed",
  ],
  [
    "예산",
    async () => {
      extraGets.push([/budgets$/, { budgets: [budget()] }]);
      await show(<BudgetManager mobile />);
      await press(starts("식비"));
      await press(button("save"));
    },
    "edit.saveFailed",
  ],
  [
    "저축 목표",
    async () => {
      await show(
        <SavingGoalAddDialog goal={goal() as never} onClose={close} />,
      );
      await press(button("save"));
    },
    "savingGoal.saveFailed",
  ],
  [
    "일정",
    async () => {
      await show(
        <CalendarEventFormHost event={event() as never} onClose={close} />,
      );
      await press(button("save"));
    },
    "form.leftSaveFailed",
  ],
  [
    "카테고리",
    async () => {
      await show(<CategoryManager mobile />);
      await press(starts("식비"));
      await press(button("save"));
    },
    "saveFailed",
  ],
  [
    "자산",
    async () => {
      await show(<AssetDetailPage />, `/desk/asset/${row}`);
      await press(button("edit"));
      await press(button("save"));
    },
    "editDialog.saveFailed",
  ],
  [
    "매매 기록",
    async () => {
      await show(
        <TradeStepHost
          asset={{ ...asset(), assetType: "INVESTMENT" } as never}
          holding={
            {
              rowId: 1,
              linked: true,
              tossSymbol: "AAPL",
              holdingType: "STOCK",
              quantity: "20",
              avgPrice: "200000",
              nameKr: "애플",
            } as never
          }
          onClose={close}
        />,
      );
      type(inputOf("trade.quantity"), "1");
      type(inputOf("trade.amount"), "1000");
      await press(button("trade.actionBuy"));
    },
    "trade.leftSaveFailed",
  ],
];
const saveMemo = async () => {
  extraGets.push([/\/memos$/, { memos: [memo()] }]);
  await show(<MemoPage />);
  await press(starts("장 볼 것"));
  await press(button("edit"));
  await press(button("save"));
};
const callout = () => document.querySelector("[data-slot=callout]");
const alone = () =>
  document.querySelector("[data-slot=snackbar][data-state=open]");

describe.each(forms)("%s — 저장하는 사이", (_name, open, message) => {
  beforeEach(() => {
    extraGets.push([/expense\/categories/, { categories: [category()] }]);
  });
  it.each([
    [500, `${message} query.retryLater`],
    [400, message],
    [504, "query.unconfirmedSave"],
  ])(
    "폼을 떠난 뒤 %i 이면 단추 없는 띠 하나로 알린다",
    async (status, text) => {
      await open();
      expect(writes).toHaveLength(1);
      await show(null);
      await answer(status);
      await vi.waitFor(() => expect(snack()).toBe(text));
      expect(strip()).toBeNull();
    },
  );
  it("폼이 떠 있으면 폼의 글만 — 띠는 없다. 그 뒤 떠나도 다시 알리지 않는다", async () => {
    await open();
    await answer(500);
    await vi.waitFor(() => expect(callout()).not.toBeNull());
    expect(alone()).toBeNull();
    await show(null);
    expect(alone()).toBeNull();
  });
  it("폼을 떠난 뒤 저장되면 실패를 말하지 않는다", async () => {
    await open();
    await show(null);
    await answer(200, {});
    expect(snack()).not.toContain(message);
    expect(snack()).not.toContain("query.");
  });
});

it.each([
  ["자산", "AST_037", "editDialog.saveFailed editDialog.saveCardForeign"],
  ["자산", "AST_036", "editDialog.saveFailed editDialog.saveRateRequired"],
  ["자산", "AST_040", "editDialog.saveFailed"],
  ["매매 기록", "ASSET_012", "trade.leftSaveFailed trade.saveInsufficientQty"],
  ["매매 기록", "AST_043", "trade.leftSaveFailed"],
])(
  "%s — 떠난 뒤 거절(%s)은 폼 없이도 뜻이 통하는 까닭만 잇는다",
  async (name, code, text) => {
    await forms.find((f) => f[0] === name)![1]();
    await show(null);
    await answer(400, code);
    await vi.waitFor(() => expect(snack()).toBe(text));
  },
);

it("저축 목표 — 떠난 뒤 이어서 보낸 모은 금액이 실패해도 한 번 알린다", async () => {
  await show(<SavingGoalAddDialog goal={goal() as never} onClose={close} />);
  type(
    () =>
      [...document.querySelectorAll("input")].find(
        (i) => i.value === "0" || i.value === "",
      ),
    "300",
  );
  await press(button("save"));
  await show(null);
  await answer(200, goal());
  expect(snack()).toBe("");
  await answer(500);
  await vi.waitFor(() =>
    expect(snack()).toBe("savingGoal.saveFailed query.retryLater"),
  );
});

describe("메모 — 저장하는 사이 폼을 떠난 뒤", () => {
  it("다시 하면 될 실패는 [다시 시도] 로 같은 메모를 다시 보내고, 또 실패하면 띠가 또 뜬다", async () => {
    await saveMemo();
    await show(null);
    for (let again = 1; again <= 3; again++) {
      await answer(500);
      await vi.waitFor(() => expect(strip()).not.toBeNull());
      expect(snack()).toContain("saveFailedSnack");
      expect(snack()).not.toContain("query.retryLater");
      if (again < 3) await press(strip);
    }
    expect(new Set(writes).size).toBe(1);
    expect(writes).toHaveLength(3);
  });
  it.each([
    [400, "saveFailedSnack"],
    [504, "query.unconfirmedSave"],
  ])("%i 이면 단추 없이 한 문장", async (status, text) => {
    await saveMemo();
    await show(null);
    await answer(status);
    await vi.waitFor(() => expect(snack()).toBe(text));
    expect(strip()).toBeNull();
  });
  it("폼이 떠 있으면 폼의 글만 — 띠는 없다", async () => {
    await saveMemo();
    await answer(500);
    await vi.waitFor(() => expect(callout()).not.toBeNull());
    expect(alone()).toBeNull();
  });
});

// `mutate(값, { … })` 의 콜백은 그 컴포넌트 안의 상태만 만진다. 화면 밖에 알리거나 이어지는 요청을 보내는 일은 mutateAsync().then 에 둔다
it("mutate 의 콜백에서 띠를 띄우거나 다음 요청을 보내지 않는다(소스 검사)", () => {
  const sources = import.meta.glob<string>(
    ["/src/**/*.{ts,tsx}", "!/src/**/*.test.{ts,tsx}"],
    { query: "?raw", import: "default", eager: true },
  );
  const found: string[] = [];
  let calls = 0;
  for (const [path, text] of Object.entries(sources)) {
    for (const m of text.matchAll(/\bmutate\(/g)) {
      let depth = 1;
      let end = m.index + m[0].length;
      while (depth > 0 && end < text.length) {
        if (text[end] === "(") depth++;
        else if (text[end] === ")") depth--;
        end++;
      }
      const args = text.slice(m.index + m[0].length, end);
      if (!/\bon(Success|Error|Settled)\b/.test(args)) continue;
      calls++;
      if (
        /snack|toggleFail|confirmFail|\b(?!set)\w+Failed\(|notifyResult|\bmutate(Async)?\(|navigate\(|\bask\w*\(/i.test(
          args,
        )
      )
        found.push(`${path}:${text.slice(0, m.index).split("\n").length}`);
    }
  }
  expect(calls).toBeGreaterThan(0);
  expect(found).toEqual([]);
});
