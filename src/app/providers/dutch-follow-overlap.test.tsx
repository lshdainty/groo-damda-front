// 저장 · [다시 시도] · 바꾸기 · 지우기가 겹칠 때 — 물음이 뜨는 대로 모두 [바꾸기] 하면 **서버에 남는 거래 금액과 더치페이
// 총액이 늘 같다**. QA: 30,000 → 3,000 저장(목록 실패) → 300 저장이 도는 중 [다시 시도] → 옛 3,000 으로 묻고, 바꾸면
// 거래 300 · 더치 3,000 이 남았다. 저장 하나에 한 번만, 도는 쓰기가 끝난 뒤의 금액으로 묻는다. 실제 요청 · 스낵바 · 확인창으로 본다
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
}));

const { apiClient } = await import("@/shared/api");
const { expenseApi } = await import("@/features/expense");
const { useDutchPays, useAskDutchFollow, DutchFollowHost } =
  await import("@/features/dutch-pay");
const { closeDutchFollow, useDutchFollowAsk } =
  await import("@/features/dutch-pay/model/dutch-follow");
const { SnackbarProvider } = await import("@/shared/ds/snackbar");
const { createAppQueryClient } = await import("./query-client");

/** 거래(번호 → 금액)와 그 거래로 만든 더치페이 총액을 가진 가짜 서버 */
let server: {
  expense: Map<number, number>;
  dutch: Map<number, number>;
  /** 요청이 걸리는 시간 */
  saveTakes: number;
  listTakes: number;
  changeTakes: number;
  deleteTakes: number;
  /** 앞으로 목록이 몇 번 실패하나 */
  listFails: number;
  saveFails: boolean;
  /** 서버는 저장했는데 응답을 읽지 못한다 */
  saveUnreadable: boolean;
  changeFails: boolean;
  changes: number;
};
let nextRow = 1000;
let row: number;
let other: number;
const originalAdapter = apiClient.defaults.adapter;
let container: HTMLDivElement;
let root: Root;
let client: QueryClient;
let save: (amount: number, id?: number) => void;
/** 떴던 물음의 새 총액 — 뜬 차례대로 */
let asked: number[];

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const respond = (config: InternalAxiosRequestConfig, data: unknown) =>
  ({
    data: { success: true, code: "OK", message: "OK", data },
    status: 200,
    statusText: "OK",
    headers: { "content-type": "application/json" },
    config,
  }) as AxiosResponse;
const refuse = (config: InternalAxiosRequestConfig) =>
  new AxiosError("400", "ERR", config, null, {
    ...respond(config, null),
    status: 400,
  });

async function answer(config: InternalAxiosRequestConfig) {
  const url = config.url ?? "";
  const body = config.data
    ? (JSON.parse(config.data as string) as Record<string, number>)
    : {};
  if (config.method === "put") {
    const { saveFails, saveUnreadable } = server;
    const id = Number(url.split("/").pop());
    await wait(server.saveTakes);
    if (saveFails) throw refuse(config);
    server.expense.set(id, body.amount!);
    if (saveUnreadable)
      return {
        ...respond(config, null),
        data: "<html>",
        headers: { "content-type": "text/html" },
      } as AxiosResponse;
    return respond(config, {
      rowId: id,
      amount: body.amount,
      expenseType: "EXPENSE",
    });
  }
  if (config.method === "delete") {
    await wait(server.deleteTakes);
    const id = Number(url.split("/").pop());
    server.expense.delete(id);
    server.dutch.delete(id);
    return respond(config, null);
  }
  if (config.method === "patch") {
    server.changes++;
    const fails = server.changeFails;
    await wait(server.changeTakes);
    if (fails) throw refuse(config);
    server.dutch.set(body.sourceExpenseRowId!, body.totalAmount!);
    return respond(config, { dutchPays: [] });
  }
  const fails = server.listFails > 0;
  if (fails) server.listFails--;
  // 응답은 요청이 닿은 때의 값이다
  const dutchPays = [...server.dutch].map(([id, totalAmount]) => ({
    rowId: id,
    sourceExpenseRowId: id,
    title: "저녁",
    totalAmount,
    isSettled: false,
    participants: [],
  }));
  await wait(server.listTakes);
  if (fails) throw refuse(config);
  return respond(config, { dutchPays });
}

/** 거래 상세 — 더치페이 목록을 그린다 */
function Detail() {
  useDutchPays({ silent: true });
  return null;
}
/** 수정 시트 — 저장하는 쪽(use-tx-form 과 같은 이음). 저장마다 시트가 새로 열린다 */
function Form({ id }: { id: number }) {
  const { ask, written } = useAskDutchFollow();
  useEffect(() => {
    const prev = save;
    save = (amount, target = row) => {
      if (target !== id) return prev(amount, target);
      const before = { rowId: id, amount: server.expense.get(id)! };
      void expenseApi
        .updateExpense(id, { amount } as never, { silent: true })
        .then(async (updated) => {
          written(before, updated);
          await client.invalidateQueries();
          await ask(before, updated);
        })
        .catch(() => {});
    };
    return () => {
      save = prev;
    };
  }, [id, ask, written]);
  return null;
}
function Watch() {
  const ask = useDutchFollowAsk();
  useEffect(() => {
    if (ask) asked.push(ask.to);
  }, [ask]);
  return null;
}

let clock = Date.now();
beforeEach(async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  clock += 3_600_000;
  vi.useFakeTimers({ now: clock });
  row = nextRow++;
  other = nextRow++;
  asked = [];
  server = {
    expense: new Map([
      [row, 30000],
      [other, 900],
    ]),
    dutch: new Map([
      [row, 30000],
      [other, 900],
    ]),
    saveTakes: 0,
    listTakes: 0,
    changeTakes: 0,
    deleteTakes: 0,
    listFails: 0,
    saveFails: false,
    saveUnreadable: false,
    changeFails: false,
    changes: 0,
  };
  save = () => {};
  apiClient.defaults.adapter = (c) => answer(c as InternalAxiosRequestConfig);
  client = createAppQueryClient();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => closeDutchFollow());
  act(() => root.unmount());
  container.remove();
  client.clear();
  apiClient.defaults.adapter = originalAdapter;
  vi.useRealTimers();
});

const pass = async (ms: number) => {
  for (let i = 0; i < ms; i += 100)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
};
/** [detail] 이 false 면 뒤에 더치페이 목록을 그리는 화면이 없다(폰에서 줄을 밀어 [수정]으로 연 폼) */
const open = async (detail = true) => {
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <SnackbarProvider>
          {detail && <Detail />}
          <Form id={row} />
          <Form id={other} />
          <Watch />
          <DutchFollowHost />
        </SnackbarProvider>
      </QueryClientProvider>,
    ),
  );
  await pass(100);
};
const buttons = (label: string) =>
  [...document.querySelectorAll("button")].filter(
    (b) => b.textContent === label,
  );
const click = async (label: string) => {
  const [button] = buttons(label);
  expect(button, label).toBeDefined();
  act(() => button!.click());
  await pass(100);
};
const dialogs = () =>
  document.body.textContent!.split("follow.title").length - 1;
/** 뜬 물음을 모두 [바꾸기] */
const acceptAll = async (ms = 15_000) => {
  for (let i = 0; i < ms; i += 200) {
    await pass(100);
    expect(dialogs()).toBeLessThanOrEqual(1);
    const [button] = buttons("follow.update");
    if (button && !button.disabled) act(() => button.click());
    await pass(100);
  }
  expect(dialogs()).toBe(0);
};
const expectSame = (amount: number) =>
  expect([server.expense.get(row), server.dutch.get(row)]).toEqual([
    amount,
    amount,
  ]);
/** 3,000 저장 뒤 목록 실패 안내가 떠 있다 */
const openFailed = async (detail = true) => {
  await open(detail);
  server.listFails = 1;
  save(3000);
  await pass(300);
  expect(buttons("retry")).toHaveLength(1);
};

describe.each([
  ["상세가 뒤에 있을 때", true],
  ["뒤에 목록을 그리는 화면이 없을 때", false],
])("저장과 더치페이 물음이 겹칠 때 — %s", (_, detail) => {
  it("저장이 도는 중의 [다시 시도]는 끝난 뒤 새 금액으로 한 번만 묻는다(QA)", async () => {
    await openFailed(detail);
    server.saveTakes = 6000;
    save(300);
    await pass(300);
    await click("retry");
    await pass(3000);
    expect(dialogs()).toBe(0);
    await acceptAll();
    expect(asked).toEqual([300]);
    expectSame(300);
  });

  it("도는 저장이 실패로 끝나면 [다시 시도]는 저장돼 있는 금액으로 한 번 묻는다", async () => {
    await openFailed(detail);
    server.saveTakes = 6000;
    server.saveFails = true;
    save(300);
    await pass(300);
    await click("retry");
    await pass(3000);
    expect(dialogs()).toBe(0);
    await acceptAll();
    expect(asked).toEqual([3000]);
    expectSame(3000);
  });

  it("도는 저장의 응답을 못 읽으면 옛 금액으로 묻지 않는다 — 서버 금액을 모른다", async () => {
    await openFailed(detail);
    server.saveTakes = 6000;
    server.saveUnreadable = true;
    save(300);
    await pass(300);
    await click("retry");
    await acceptAll();
    expect(asked).toEqual([]);
    expect(server.changes).toBe(0);
  });

  it("지우는 중의 [다시 시도]는 묻지 않는다", async () => {
    await openFailed(detail);
    server.deleteTakes = 3000;
    void expenseApi.deleteExpense(row, { silent: true });
    await pass(300);
    await click("retry");
    await acceptAll();
    expect(asked).toEqual([]);
    expect(server.changes).toBe(0);
  });

  it("첫 물음의 목록이 늦는 사이 또 저장하면 옛 금액으로는 묻지 않는다", async () => {
    await open(detail);
    server.listTakes = 4000;
    save(3000);
    await pass(1000);
    server.saveTakes = 6000;
    server.listTakes = 0;
    save(300);
    await pass(4500);
    expect(dialogs()).toBe(0);
    await acceptAll();
    expect(asked).toEqual([300]);
    expectSame(300);
  });

  it("첫 물음의 목록이 늦게 실패해도 그 사이 또 저장했으면 옛 저장의 안내는 띄우지 않는다", async () => {
    await open(detail);
    server.listTakes = 4000;
    server.listFails = 1;
    save(3000);
    await pass(1000);
    server.listTakes = 0;
    server.saveTakes = 6000;
    save(300);
    await pass(4500);
    expect(buttons("retry")).toHaveLength(0);
    await acceptAll();
    expect(asked).toEqual([300]);
    expectSame(300);
  });

  it("확인창이 떠 있는 채 다른 저장이 끝나면 [바꾸기]는 옛 금액을 보내지 않는다", async () => {
    await open(detail);
    save(3000);
    await pass(300);
    server.saveTakes = 2000;
    save(300);
    await pass(200);
    await click("follow.update");
    expect(server.changes).toBe(0);
    await acceptAll();
    expect(asked).toEqual([3000, 300]);
    expect(server.changes).toBe(1);
    expectSame(300);
  });

  it("바꾸기가 실패한 안내의 [다시 시도]는 그 사이 금액을 또 고쳤으면 옛 금액을 보내지 않는다", async () => {
    await open(detail);
    server.changeFails = true;
    save(3000);
    await pass(300);
    await click("follow.update");
    server.changeFails = false;
    server.saveTakes = 2000;
    save(300);
    await pass(200);
    await click("retry");
    await acceptAll();
    expect(asked).toEqual([3000, 300]);
    expectSame(300);
  });

  it("바꾸기 [다시 시도]가 도는 중 금액을 되돌려도 더치페이가 옛 금액으로 남지 않는다", async () => {
    await open(detail);
    server.changeFails = true;
    save(3000);
    await pass(300);
    await click("follow.update");
    server.changeFails = false;
    server.changeTakes = 3000;
    await click("retry");
    save(30000);
    await acceptAll();
    expect(asked).toEqual([3000, 30000]);
    expectSame(30000);
  });

  it("바꾸기가 끝나기 전에 떠난 목록의 옛 총액으로 정하지 않는다", async () => {
    await open(detail);
    server.changeFails = true;
    save(3000);
    await pass(300);
    await click("follow.update");
    server.changeFails = false;
    server.changeTakes = 1000;
    server.listTakes = 2500;
    await click("retry");
    save(30000);
    await acceptAll(20_000);
    expectSame(30000);
  });

  it("한 저장에 이미 물었으면(그대로 두기) 늦은 [다시 시도]가 또 묻지 않는다", async () => {
    await openFailed(detail);
    save(300);
    await pass(300);
    await click("follow.keep");
    if (buttons("retry").length) await click("retry");
    await acceptAll();
    expect(asked).toEqual([300]);
    expect(server.changes).toBe(0);
  });

  it("다른 거래의 물음은 떠 있는 확인창이 닫힌 뒤에 뜬다", async () => {
    await open(detail);
    save(3000);
    await pass(300);
    save(700, other);
    await pass(300);
    expect(asked).toEqual([3000]);
    await acceptAll();
    expect(asked).toEqual([3000, 700]);
    expectSame(3000);
    expect(server.dutch.get(other)).toBe(700);
  });
});
