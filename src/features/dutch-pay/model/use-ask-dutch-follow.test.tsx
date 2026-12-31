// 거래 저장 뒤 묻기 — 금액이 그대로면 묻지 않고, 바뀌었으면 총액이 다른 더치페이만 담아 연다.
// 목록을 못 받으면 저장 전에 받아 둔 목록으로 세 경우를 나눈다(디자인시스템 판정) — 바꿀 것이 있으면 바꾸기 실패 글,
// 없으면 조용히, 받아 둔 목록이 없으면 불러오기 실패 글(둘 다 + [다시 시도]). 다시 시도는 목록 받고 묻기부터, 거래의
// 지금 값으로 — 그 사이 다시 저장했으면 그 금액, 지웠으면 묻지 않는다(QA 승인 9 후속)
import { act, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DutchPay } from "@/entities/dutch-pay";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const getDutchPays = vi.fn<() => Promise<DutchPay[]>>();
vi.mock("../api/dutchPayApi", () => ({
  dutchPayApi: { getDutchPays: () => getDutchPays() },
}));

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({ t: (k: string) => k }),
}));
const confirmFail = vi.hoisted(() => vi.fn());
vi.mock("@/shared/lib/confirm-fail", () => ({
  useConfirmFail: () => confirmFail,
}));

const { useAskDutchFollow } = await import("./use-ask-dutch-follow");
const { noteExpenseSaved, noteExpensesDeleted } =
  await import("@/entities/expense");
const { dutchPayKeys } = await import("@/shared/config");
const { SnackbarProvider } = await import("@/shared/ds/snackbar");
const { closeDutchFollow, useDutchFollowAsk } = await import("./dutch-follow");

// 지어낸 값
const dutch = (rowId: number, totalAmount: number): DutchPay => ({
  rowId,
  userRowId: 1,
  sourceExpenseRowId: 50,
  title: "저녁",
  description: null,
  totalAmount,
  currency: "KRW",
  splitMethod: "EQUAL",
  dutchPayDate: "2026-12-01",
  isSettled: false,
  participants: [],
  createAt: "",
  modifyAt: "",
});

async function mount(held?: DutchPay[]) {
  const seen: {
    ask?: ReturnType<typeof useAskDutchFollow>["ask"];
    open: ReturnType<typeof useDutchFollowAsk>;
  } = { open: null };
  function Probe() {
    const { ask } = useAskDutchFollow();
    const open = useDutchFollowAsk();
    useEffect(() => {
      seen.ask = ask;
      seen.open = open;
    });
    return null;
  }
  const el = document.createElement("div");
  const root = createRoot(el);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // 저장 전에 거래 상세가 받아 둔 더치페이 목록
  if (held) qc.setQueryData(dutchPayKeys.list(), held);
  await act(async () => {
    root.render(
      <QueryClientProvider client={qc}>
        <SnackbarProvider>
          <Probe />
        </SnackbarProvider>
      </QueryClientProvider>,
    );
  });
  return {
    ask: () => seen.ask!,
    open: () => seen.open,
    unmount: () => root.unmount(),
  };
}

afterEach(() => {
  act(() => closeDutchFollow());
  getDutchPays.mockReset();
  confirmFail.mockReset();
});

const tx = { rowId: 50, expenseType: "EXPENSE" };
const was = { rowId: 50, amount: 30000 };

describe("useAskDutchFollow", () => {
  it("금액이 그대로면 목록도 받지 않고 묻지 않는다", async () => {
    const m = await mount();
    await act(() => m.ask()(was, { ...tx, amount: 30000 }));
    expect(getDutchPays).not.toHaveBeenCalled();
    expect(m.open()).toBeNull();
    m.unmount();
  });

  it("금액이 바뀌면 총액이 새 금액과 다른 더치페이만 담아 연다(새 총액은 절댓값)", async () => {
    getDutchPays.mockResolvedValue([dutch(1, 30000), dutch(2, 45000)]);
    const m = await mount();
    await act(() => m.ask()(was, { ...tx, amount: -45000 }));
    expect(m.open()?.to).toBe(45000);
    expect(m.open()?.targets.map((d) => d.rowId)).toEqual([1]);
    m.unmount();
  });

  it("정산이 끝난 것뿐이면 확인창을 띄우지 않고, 섞였으면 안 끝난 것만 담는다", async () => {
    const settled = { ...dutch(1, 30000), isSettled: true };
    getDutchPays.mockResolvedValueOnce([settled]);
    const m = await mount();
    await act(() => m.ask()(was, { ...tx, amount: 45000 }));
    expect(m.open()).toBeNull();
    getDutchPays.mockResolvedValueOnce([settled, dutch(2, 30000)]);
    await act(() => m.ask()(was, { ...tx, amount: 45000 }));
    expect(m.open()?.targets.map((d) => d.rowId)).toEqual([2]);
    m.unmount();
  });

  it("모두 이미 새 금액이면 묻지 않는다", async () => {
    getDutchPays.mockResolvedValueOnce([dutch(2, 45000)]);
    const m = await mount();
    await act(() => m.ask()(was, { ...tx, amount: 45000 }));
    expect(m.open()).toBeNull();
    expect(confirmFail).not.toHaveBeenCalled();
    m.unmount();
  });

  it("목록을 못 받고 받아 둔 목록에 바꿀 것이 있으면 — 바꾸기 실패 글 + [다시 시도], 다시 시도는 목록 받고 묻기부터", async () => {
    const offline = new Error("offline");
    getDutchPays.mockRejectedValueOnce(offline);
    const m = await mount([dutch(2, 30000)]);
    await act(() => m.ask()(was, { ...tx, amount: 45000 }));
    expect(m.open()).toBeNull();
    expect(confirmFail).toHaveBeenCalledTimes(1);
    const arg = confirmFail.mock.calls[0]![0];
    expect(arg.message).toBe("follow.failed");
    expect(arg.error).toBe(offline);

    // 다시 시도도 못 받으면 던진다 — 같은 스낵바가 다시 뜬다(showConfirmFail)
    getDutchPays.mockRejectedValueOnce(offline);
    await act(async () => {
      await expect(arg.retry()).rejects.toBe(offline);
    });
    expect(m.open()).toBeNull();

    // 받으면 정산 끝난 건은 빼고 묻는다
    getDutchPays.mockResolvedValueOnce([
      { ...dutch(1, 30000), isSettled: true },
      dutch(2, 30000),
    ]);
    await act(() => arg.retry());
    expect(m.open()?.to).toBe(45000);
    expect(m.open()?.targets.map((d) => d.rowId)).toEqual([2]);
    m.unmount();
  });

  it("목록을 못 받았는데 받아 둔 목록에 바꿀 것이 없으면(없음 · 모두 냄) 아무것도 띄우지 않는다", async () => {
    getDutchPays.mockRejectedValue(new Error("offline"));
    const m = await mount([{ ...dutch(1, 30000), isSettled: true }]);
    await act(() => m.ask()(was, { ...tx, amount: 45000 }));
    const none = await mount([]);
    await act(() => none.ask()(was, { ...tx, amount: 45000 }));
    expect(confirmFail).not.toHaveBeenCalled();
    expect(m.open()).toBeNull();
    m.unmount();
    none.unmount();
  });

  it("목록을 못 받았고 받아 둔 목록도 없으면 — 불러오기 실패 글 + [다시 시도]", async () => {
    getDutchPays.mockRejectedValueOnce(new Error("offline"));
    const m = await mount();
    await act(() => m.ask()(was, { ...tx, amount: 45000 }));
    expect(confirmFail).toHaveBeenCalledTimes(1);
    expect(confirmFail.mock.calls[0]![0].message).toBe("follow.loadFailed");
    m.unmount();
  });

  it("고쳐 쓰기(번호가 바뀜)는 받아 둔 목록에서 고치기 전 번호로 찾는다", async () => {
    getDutchPays.mockRejectedValueOnce(new Error("offline"));
    const m = await mount([{ ...dutch(2, 30000), sourceExpenseRowId: 49 }]);
    await act(() =>
      m.ask()({ rowId: 49, amount: 30000 }, { ...tx, amount: 45000 }),
    );
    expect(confirmFail.mock.calls[0]![0].message).toBe("follow.failed");
    m.unmount();
  });

  it("안내가 떠 있는 사이 거래를 다시 저장했으면 옛 [다시 시도]는 지금 금액으로 묻는다", async () => {
    getDutchPays.mockRejectedValueOnce(new Error("offline"));
    const m = await mount([dutch(2, 30000)]);
    noteExpenseSaved(50, 45000);
    await act(() => m.ask()(was, { ...tx, amount: 45000 }));
    const retry = confirmFail.mock.calls[0]![0].retry;
    // 6초 안에 60,000 으로 다시 저장 — 새 물음은 [그대로 두기]
    noteExpenseSaved(50, 60000);
    getDutchPays.mockResolvedValueOnce([dutch(2, 30000)]);
    await act(() => retry());
    expect(m.open()?.to).toBe(60000);
    m.unmount();
  });

  it("안내가 떠 있는 사이 거래를 지웠으면 옛 [다시 시도]는 묻지 않는다", async () => {
    getDutchPays.mockRejectedValueOnce(new Error("offline"));
    const m = await mount([dutch(2, 30000)]);
    noteExpenseSaved(50, 45000);
    await act(() => m.ask()(was, { ...tx, amount: 45000 }));
    const retry = confirmFail.mock.calls[0]![0].retry;
    noteExpensesDeleted([50]);
    getDutchPays.mockResolvedValue([dutch(2, 30000)]);
    await act(() => retry());
    expect(m.open()).toBeNull();
    m.unmount();
  });
});
