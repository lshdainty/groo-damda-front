// 삭제 실패 띠가 떠 있는 사이 다른 길로 그 줄을 이미 지웠으면 [다시 시도] 는 요청하지 않고 띠도 다시 띄우지 않는다 —
// 전에는 없는 줄을 또 지우려다 404 를 받고 "못했어요" 를 거짓으로 또 띄웠다. 화면마다 실제 요청 · 확인창 · 스낵바로 본다
import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";
import type { DutchPay } from "@/entities/dutch-pay";
import type { Notification } from "@/entities/notification";
import type { Asset } from "@/entities/asset";
import type { CardDetail } from "@/widgets/asset-full/ui/detail/use-card-detail";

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
const { NotificationMoreMenu } = await import("@/features/notification");
const { notificationApi } =
  await import("@/features/notification/api/notificationApi");
const { WatchGroupDeleteConfirm } =
  await import("@/features/stock/ui/phone/watch-groups");
const { stockApi } = await import("@/features/stock/api/stockApi");
const { TodoPage } = await import("@/pages/todo/ui/TodoPage");
const { todoApi } = await import("@/features/todo/api/todoApi");
const { DutchPayPage } = await import("@/pages/dutch-pay/ui/DutchPayPage");
const { dutchPayApi } = await import("@/features/dutch-pay/api/dutchPayApi");
const { AssetDetailPage } =
  await import("@/pages/asset-detail/ui/AssetDetailPage");
const { AccountManager } =
  await import("@/widgets/asset-full/ui/AccountManager");
const { SavingGoalManager } =
  await import("@/widgets/asset-full/ui/SavingGoalManager");
const { savingGoalApi } =
  await import("@/features/savingGoal/api/savingGoalApi");
const { TradeHistory } =
  await import("@/widgets/asset-full/ui/detail/HoldingsSection");
const { assetApi } = await import("@/features/asset/api/assetApi");
const { CategoryManager } =
  await import("@/widgets/category-manage/ui/CategoryManager");
const { expenseCategoryApi } =
  await import("@/features/expense/api/expenseCategoryApi");
const { PresetManager } =
  await import("@/widgets/preset-manage/ui/PresetManager");
const { expenseTemplateApi } =
  await import("@/features/expense/api/expenseTemplateApi");
const { BudgetManager } =
  await import("@/widgets/budget-manage/ui/BudgetManager");
const { expenseBudgetApi } =
  await import("@/features/expense/api/expenseBudgetApi");
const { RecurringManager } =
  await import("@/widgets/recurring-manage/ui/RecurringManager");
const { recurringTransactionApi } =
  await import("@/features/recurring-transaction/api/recurringTransactionApi");
const { CalendarLabelsSection } =
  await import("@/widgets/calendar-manage/ui/CalendarLabelsSection");
const { eventLabelApi } =
  await import("@/features/event-label/api/eventLabelApi");
const { CalendarManagePage } =
  await import("@/widgets/calendar-manage/ui/CalendarManagePage");
const { userCalendarApi } =
  await import("@/features/user-calendar/api/userCalendarApi");
const { TodoTagManager } =
  await import("@/widgets/calendar-manage/ui/TodoTagManager");
const { todoTagApi } = await import("@/features/todo-tag/api/todoTagApi");
const { MemoTagManager } =
  await import("@/widgets/memo-manage/ui/MemoTagManager");
const { memoTagApi } = await import("@/features/memo-tag/api/memoTagApi");
const { SavingGoalAddDialog } =
  await import("@/widgets/asset-full/ui/SavingGoalAddDialog");
const { CardOverlays } =
  await import("@/widgets/asset-full/ui/detail/CardOverlays");
const { useCancelCardPayment } = await import("@/features/asset");
const { useMarkRead } = await import("@/features/notification");
const { MemoPage } = await import("@/pages/memo/ui/MemoPage");
const { memoApi } = await import("@/features/memo/api/memoApi");

const AT = "2026-12-30T10:00:00";
/** 시험마다 새 번호 — 지운 표시는 화면이 떠 있는 동안 남는다 */
let row = 100;
const base = () => ({ rowId: row, userRowId: 1, createAt: AT, modifyAt: AT });
const asset = () =>
  ({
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
  }) as unknown as Asset;
const dutch = () =>
  ({
    ...base(),
    sourceExpenseRowId: null,
    title: "저녁",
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
  }) as unknown as DutchPay;
const year = new Date().getFullYear();
const month = new Date().getMonth() + 1;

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
  [/budgets\/compliance/, { months: [] }],
  [
    /expense\/budgets/,
    {
      budgets: [
        {
          rowId: row,
          categoryRowId: row + 2,
          categoryName: "식비",
          budgetAmount: 1000,
          budgetYear: year,
          budgetMonth: month,
          createAt: AT,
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
  [
    /expense\/categories/,
    {
      categories: [
        {
          rowId: row + 2,
          categoryName: "식비",
          icon: null,
          color: null,
          expenseType: "EXPENSE",
          sortOrder: 0,
          parentRowId: null,
          hasChildren: false,
          createAt: AT,
          modifyAt: AT,
        },
      ],
    },
  ],
  [
    /saving-goals/,
    {
      goals: [
        {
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
        },
      ],
    },
  ],
  [
    /asset-trades/,
    [
      {
        rowId: row,
        assetRowId: row + 1,
        tradeType: "BUY",
        holdingType: "STOCK",
        holdingKey: "종목",
        linked: false,
        quantity: "1",
        amount: 1000,
        fee: 0,
        tradeDate: AT,
      },
    ],
  ],
  [/assets$/, { assets: [asset()] }],
  [
    /calendar\/labels/,
    {
      labels: [{ ...base(), labelName: "일", color: "#111111", sortOrder: 0 }],
    },
  ],
  [
    /calendars\/\d+\/members/,
    {
      members: shared
        ? ["OWNER", "EDIT"].map((permission, i) => ({
            rowId: row + 3 + i,
            userRowId: 1 + i,
            userName: `m${i}`,
            userEmail: "",
            permission,
            joinedAt: AT,
          }))
        : [],
    },
  ],
  [
    /calendar\/calendars/,
    {
      calendars: [
        {
          rowId: row,
          ownerRowId: 1,
          ownerName: "나",
          calendarName: "모임",
          color: "#111111",
          sortOrder: 0,
          isDefault: "N",
          isVisible: "Y",
          inviteCode: null,
          isShared: shared ? "Y" : "N",
          isOwner: shared !== "member",
          myRole: shared === "member" ? "EDIT" : "OWNER",
          memberCount: shared ? 2 : 1,
        },
      ],
    },
  ],
  [/stock-watch\/groups/, []],
  [/(todo|memo)-tags/, { tags: [{ ...base(), tagName: "태그", color: null }] }],
  [
    /\/todos$/,
    {
      todos: [
        {
          ...base(),
          title: "빨래",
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
        },
      ],
    },
  ],
  [
    /\/memos$/,
    {
      memos: [
        {
          ...base(),
          title: "메모",
          content: "글",
          tag: null,
          color: null,
          isPinned: "N",
        },
      ],
    },
  ],
  [
    /constellations\/today/,
    {
      constellation: { key: "x", name: "별", nameEn: "Star", stars: [] },
      points: 0,
      goal: 1,
    },
  ],
  [/constellations\/sky/, { days: [] }],
  [/dutch-pays/, { dutchPays: [dutch()] }],
];

const originalAdapter = apiClient.defaults.adapter;
let root: Root;
let container: HTMLDivElement;
/** 보낸 쓰기(지우기 · 받음 처리 · 읽음) */
let writes: string[];
/** 지운 주소 — 그 뒤의 쓰기는 모두 404 다 */
let gone: boolean;
let failing: boolean;
/** 다른 멤버가 있는 캘린더 — 내가 소유자인가 멤버인가. null 이면 혼자 쓴다 */
let shared: "owner" | "member" | null;

const respond = (
  config: InternalAxiosRequestConfig,
  data: unknown,
  status = 200,
) =>
  ({
    data: { success: status === 200, code: "X", message: "", data },
    status,
    statusText: "",
    headers: { "content-type": "application/json" },
    config,
  }) as AxiosResponse;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  row += 10;
  writes = [];
  gone = false;
  failing = true;
  shared = null;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  window.innerWidth = 375;
  window.matchMedia = ((query: string) => {
    const max = /max-width:\s*([\d.]+)px/.exec(query);
    const min = /min-width:\s*([\d.]+)px/.exec(query);
    return {
      matches: max
        ? 375 <= Number(max[1])
        : min
          ? 375 >= Number(min[1])
          : false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
    };
  }) as unknown as typeof window.matchMedia;
  apiClient.defaults.adapter = async (config) => {
    const url = (config.url ?? "").split("?")[0]!;
    if (config.method === "get")
      return respond(config, gets().find(([re]) => re.test(url))?.[1] ?? {});
    // 저축 목표 만들기 · 캘린더 다시 참여는 늘 된다
    if (config.method === "post" && /saving-goal$|calendars\/join$/.test(url)) {
      gone = false;
      return respond(config, { ...base(), title: "여행" });
    }
    writes.push(`${config.method} ${url}`);
    const status = gone ? 404 : failing ? 500 : 200;
    if (status !== 200)
      throw new AxiosError(
        "",
        "ERR",
        config,
        null,
        respond(config, null, status),
      );
    gone = true;
    return respond(config, null);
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
const press = async (find: () => Element | null | undefined) => {
  await vi.waitFor(() => expect(find()).toBeTruthy(), 3000);
  await act(async () => (find() as HTMLElement).click());
  await settle();
};
const swipeDelete = () =>
  document.querySelector("[data-slot=swipe-action][data-kind=destructive]");
const button = (text: string) => () => {
  const found = [...document.querySelectorAll("button,[role=menuitem]")].filter(
    (b) => b.textContent === text || b.getAttribute("aria-label") === text,
  );
  return found[found.length - 1];
};
const starts = (text: string) => () =>
  [...document.querySelectorAll("button")].find((b) =>
    (b.getAttribute("aria-label") ?? b.textContent ?? "").startsWith(text),
  );
const confirm = () => document.querySelector("[data-slot=alert-dialog-action]");

/** 칸에 친다 */
const typed = (index: number, text: string) => () => {
  const input = document.querySelectorAll<HTMLInputElement>(
    "[data-slot=text-input-value]",
  )[index];
  if (input && input.value !== text) {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
  return input;
};

/** 결제 취소 확인창이 열린 카드 상세 */
function CancelPayment() {
  const cancelPayment = useCancelCardPayment();
  const [open, setOpen] = useState(true);
  const c = {
    confirmCancelPay: open,
    setConfirmCancelPay: setOpen,
    cancelPayment,
    lastPayment: { rowId: row, paymentDate: "2026-12-01", billingAmount: 1000 },
    installmentPayoff: { isPending: false },
    payCard: { isPending: false },
  } as unknown as CardDetail;
  return <CardOverlays asset={{ ...asset(), rowId: row + 1 }} c={c} />;
}
function ReadButton() {
  const markRead = useMarkRead();
  return <button onClick={() => markRead.mutate(row)}>읽음</button>;
}
const calendarOf = (as: "owner" | "member") => () => {
  shared = as;
  return plain(<CalendarManagePage mobile calendarId={row} />);
};
const removeMember = [
  button("shareSection.manageOf"),
  button("shareSection.removeMemberAction"),
  confirm,
];
const transfer = [
  button("shareSection.transferAndLeave"),
  starts("m1"),
  confirm,
];
const leave = [button("shareSection.leaveCalendar"), confirm];
const cancelPaid = [confirm];

const at = (path: string, route: string, node: ReactNode) => (
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route element={<Outlet context={{ mobile: true }} />}>
        <Route path={route} element={node} />
        <Route path="*" element={null} />
      </Route>
    </Routes>
  </MemoryRouter>
);
const plain = (node: ReactNode) => at("/", "/", node);

type Case = [
  name: string,
  node: () => ReactNode,
  /** 실패까지 누르는 것 */
  steps: (() => Element | null | undefined)[],
  /** 다른 길로 지운다 */
  remove: () => Promise<unknown>,
];
const swipe = [swipeDelete, confirm];
const cases: Case[] = [
  ["할 일", () => plain(<TodoPage />), swipe, () => todoApi.deleteTodo(row)],
  ["메모", () => plain(<MemoPage />), swipe, () => memoApi.deleteMemo(row)],
  [
    "할 일 태그",
    () => plain(<TodoTagManager mobile />),
    swipe,
    () => todoTagApi.deleteTag(row),
  ],
  [
    "메모 태그",
    () => plain(<MemoTagManager mobile />),
    swipe,
    () => memoTagApi.deleteTag(row),
  ],
  [
    "일정 라벨",
    () => plain(<CalendarLabelsSection mobile />),
    swipe,
    () => eventLabelApi.deleteLabel(row),
  ],
  [
    "캘린더",
    () => plain(<CalendarManagePage mobile calendarId={row} />),
    [button("deleteCalendar"), confirm],
    () => userCalendarApi.deleteCalendar(row),
  ],
  [
    "멤버 내보내기",
    calendarOf("owner"),
    removeMember,
    () => userCalendarApi.removeMember(row, row + 4),
  ],
  [
    "지운 캘린더의 멤버 내보내기",
    calendarOf("owner"),
    removeMember,
    () => userCalendarApi.deleteCalendar(row),
  ],
  [
    "넘기고 나가기",
    calendarOf("owner"),
    transfer,
    () => userCalendarApi.transferOwnership(row, row + 4),
  ],
  [
    "지운 캘린더의 넘기고 나가기",
    calendarOf("owner"),
    transfer,
    () => userCalendarApi.deleteCalendar(row),
  ],
  [
    "캘린더 나가기",
    calendarOf("member"),
    leave,
    () => userCalendarApi.leaveCalendar(row),
  ],
  [
    "카드 결제 취소",
    () => plain(<CancelPayment />),
    cancelPaid,
    () => assetApi.cancelCardPayment(row),
  ],
  [
    "지운 카드의 결제 취소",
    () => plain(<CancelPayment />),
    cancelPaid,
    () => assetApi.deleteAsset(row + 1),
  ],
  [
    "지운 저축 목표의 첫 납입",
    () => plain(<SavingGoalAddDialog goal={null} onClose={() => {}} />),
    [typed(0, "목돈"), typed(1, "5000"), typed(2, "100"), button("add")],
    () => savingGoalApi.deleteSavingGoal(row),
  ],
  [
    "지운 알림의 읽음",
    () => plain(<ReadButton />),
    [button("읽음")],
    () => notificationApi.deleteNotification(row),
  ],
  [
    "자산(목록)",
    () => plain(<AccountManager mobile />),
    swipe,
    () => assetApi.deleteAsset(row),
  ],
  [
    "자산(상세)",
    () => at(`/desk/asset/${row}`, "/desk/asset/:assetId", <AssetDetailPage />),
    [button("assetDetail.moreOf"), button("delete"), confirm],
    () => assetApi.deleteAsset(row),
  ],
  [
    "저축 목표",
    () => plain(<SavingGoalManager mobile />),
    swipe,
    () => savingGoalApi.deleteSavingGoal(row),
  ],
  [
    "매매 취소",
    () => plain(<TradeHistory asset={{ ...asset(), rowId: row + 1 }} />),
    [button("trade.openRow"), button("trade.deleteAction"), confirm],
    () => assetApi.deleteTrade(row),
  ],
  [
    "지운 자산의 매매 취소",
    () => plain(<TradeHistory asset={{ ...asset(), rowId: row + 1 }} />),
    [button("trade.openRow"), button("trade.deleteAction"), confirm],
    () => assetApi.deleteAsset(row + 1),
  ],
  [
    "반복",
    () => plain(<RecurringManager mobile />),
    swipe,
    () => recurringTransactionApi.deleteRecurring(row),
  ],
  [
    "예산",
    () => plain(<BudgetManager mobile />),
    swipe,
    () => expenseBudgetApi.deleteBudget(row),
  ],
  [
    "카테고리",
    () => plain(<CategoryManager mobile />),
    [starts("식비"), button("moreOf"), button("delete"), confirm],
    () => expenseCategoryApi.deleteCategory(row + 2),
  ],
  [
    "프리셋",
    () => plain(<PresetManager mobile />),
    swipe,
    () => expenseTemplateApi.deleteTemplate(row),
  ],
  [
    "더치페이",
    () => plain(<DutchPayPage />),
    [starts("저녁"), button("delete"), confirm],
    () => dutchPayApi.deleteDutchPay(row),
  ],
  [
    "지운 더치페이의 모두 받음",
    () => plain(<DutchPayPage />),
    [starts("저녁"), button("receiveAll")],
    () => dutchPayApi.deleteDutchPay(row),
  ],
  [
    "지운 반복의 멈추기",
    () => plain(<RecurringManager mobile />),
    [starts("구독"), button("pause")],
    () => recurringTransactionApi.deleteRecurring(row),
  ],
  [
    "알림",
    () =>
      plain(
        <NotificationMoreMenu
          notification={{ rowId: row, title: "알림" } as Notification}
        />,
      ),
    [() => container.querySelector("button"), button("delete"), confirm],
    () => notificationApi.deleteNotification(row),
  ],
  [
    "관심 그룹",
    () =>
      plain(
        <WatchGroupDeleteConfirm
          group={{ rowId: row, groupName: "그룹", sortOrder: 0, items: [] }}
          onClose={() => {}}
          onAskAgain={() => false}
        />,
      ),
    [confirm],
    () => stockApi.deleteWatchGroup(row),
  ],
];

const run = async ([, node, steps]: Case) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <SnackbarProvider>{node()}</SnackbarProvider>
      </QueryClientProvider>,
    ),
  );
  await settle();
  for (const step of steps) await press(step);
  await vi.waitFor(() => expect(strip()).not.toBeNull());
  expect(writes).toHaveLength(1);
  failing = false;
};

it.each(cases)("%s — 이미 지웠으면 요청도 띠도 없다", async (...c) => {
  await run(c);
  await act(async () => void (await c[3]()));
  writes = [];
  await press(strip);
  await settle();
  expect({ writes, again: strip() !== null }).toEqual({
    writes: [],
    again: false,
  });
});

it.each(cases)("%s — 지우지 않았으면 다시 요청한다", async (...c) => {
  await run(c);
  const first = writes;
  writes = [];
  await press(strip);
  await vi.waitFor(() => expect(writes).toEqual(first));
});

it("나갔다가 다시 참여한 캘린더의 나가기는 다시 보낸다", async () => {
  await run(["", calendarOf("member"), leave, async () => {}]);
  await act(async () => {
    await userCalendarApi.leaveCalendar(row);
    await userCalendarApi.joinByCode("CODE");
  });
  writes = [];
  await press(strip);
  await vi.waitFor(() => expect(writes).toHaveLength(1));
});
