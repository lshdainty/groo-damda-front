// 오프라인에서 쓰기(저장 · 삭제) — 연결 자체가 안 되면 기다리지 않고 바로 실패(callout.md "연결 자체가 안 됨", skeleton.md
// "기다리는 동안"). 실제 apiClient · 앱 QueryClient 설정 · 실제 메모 화면 훅과 폼으로 돌린다.
//
// 예전: react-query 쓰기 기본 networkMode "online" 이 오프라인 동안 저장을 멈춰(paused) 두었다 — 폼은 저장 중인 채 아무 말이
// 없다가, 망이 돌아오면 사용자 모르게 저장이 나갔다.
// 지금: mutations 도 networkMode "always" — 보낼 때 이미 오프라인이면 확인 못 함이 아니라 실패다. 폼은 맨 위 Callout, 삭제는
// 스낵바 + [다시 시도]. 쓰기는 저절로 다시 보내지 않는다.
//
// 그다음(QA 2026-12-06, 6번 중 2번): 오프라인 거래 추가가 보내진 채 8.8초 매달렸다가 +8.9초에야 Callout 이 떴다 — 그동안 [추가]
// 단추는 진행 원. 쓰기는 오프라인 기다림 밖이라 navigator.onLine === false 여도 그대로 보냈고, 크롬이 살아 있던 연결을 붙잡으면 늦게
// 떨어졌다. 지금은 오프라인이면 쓰기(· 파일 올리기 · 내보내기)를 보내지 않고 바로 실패다(shared/api/request-budget.ts beginAttempt) —
// 아래 브라우저 흉내는 보내면 매달리게 둬서, 보냈다면 실패가 오지 않는다.
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  QueryClientProvider,
  onlineManager,
  type QueryClient,
} from "@tanstack/react-query";
import { AxiosError } from "axios";
import type { AxiosResponse, InternalAxiosRequestConfig } from "axios";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

// 글은 "이름공간:키" 로 — 어느 글을 골랐는지 본다
vi.mock("react-i18next", () => ({
  useTranslation: (ns?: string) => ({
    t: (k: string) => `${ns ?? "common"}:${k}`,
    i18n: { language: "ko" },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

const { apiClient, isWriteUnconfirmed } = await import("@/shared/api");
const { resetBudget } = await import("@/shared/api/request-budget");
const { createAppQueryClient } = await import("./query-client");
const { useCreateExpense } =
  await import("@/features/expense/model/useExpenses");
const { useMemoScreen } = await import("@/pages/memo/model/use-memo-screen");
const { MemoFormDialog } = await import("@/pages/memo/ui/MemoFormDialog");
const { SnackbarProvider } = await import("@/shared/ds/snackbar");
const { analyzeImport } = await import("@/features/import/api/importApi");
const { downloadExport, ExportStalledError } =
  await import("@/features/export/api/exportApi");

let online = true;
const sent: string[] = [];
const MEMO = {
  rowId: 7,
  title: "여행 계획",
  content: "",
  tag: null,
  color: "#b36418",
  isPinned: false,
  createAt: "2026-12-01T00:00:00",
  modifyAt: "2026-12-01T00:00:00",
};

function goOffline() {
  online = false;
  window.dispatchEvent(new Event("offline"));
  onlineManager.setOnline(false);
}
function goOnline() {
  online = true;
  window.dispatchEvent(new Event("online"));
  onlineManager.setOnline(true);
}

const originalAdapter = apiClient.defaults.adapter;
let container: HTMLDivElement;
let root: Root;
let client: QueryClient;

beforeEach(() => {
  vi.useFakeTimers();
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  resetBudget();
  onlineManager.setOnline(true);
  online = true;
  sent.length = 0;
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    get: () => online,
  });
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
  // 브라우저 흉내 — 오프라인에서 보내면 크롬이 살아 있던 연결을 붙잡아 매달린다(QA 8.8초). 오프라인 쓰기는 여기까지 오지 않아야 한다
  apiClient.defaults.adapter = (config) => {
    const cfg = config as InternalAxiosRequestConfig;
    const method = (cfg.method ?? "get").toUpperCase();
    if (method !== "GET") sent.push(`${method} ${cfg.url}`);
    if (!online) return new Promise<AxiosResponse>(() => {});
    const data = cfg.url?.startsWith("/v1/memos")
      ? { memos: [MEMO] }
      : cfg.url?.includes("tag")
        ? []
        : MEMO;
    return Promise.resolve({
      data: { success: true, data },
      status: 200,
      statusText: "OK",
      headers: {},
      config: cfg,
    } as AxiosResponse);
  };
  client = createAppQueryClient();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  client.clear();
  apiClient.defaults.adapter = originalAdapter;
  delete (navigator as { onLine?: boolean }).onLine;
  onlineManager.setOnline(true);
  vi.useRealTimers();
});

const at = async (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

describe("오프라인에서 저장 — 멈춰 두지 않고 바로 실패", () => {
  it("거래 추가(useCreateExpense): 바로 실패 · 확인 못 함이 아니다 · 다시 보내지 않고, 망이 돌아와도 저절로 나가지 않는다", async () => {
    const box: { mut?: ReturnType<typeof useCreateExpense> } = {};
    function Probe() {
      const m = useCreateExpense({ silent: true });
      useEffect(() => {
        box.mut = m;
      });
      return null;
    }
    act(() =>
      root.render(
        <QueryClientProvider client={client}>
          <Probe />
        </QueryClientProvider>,
      ),
    );
    goOffline();
    let result: { error: unknown } | undefined;
    await act(async () => {
      box
        .mut!.mutateAsync({
          expenseType: "EXPENSE",
          amount: 12_000,
          expenseDate: "2026-12-06",
        } as never)
        .then(
          () => (result = { error: null }),
          (error: unknown) => (result = { error }),
        );
      await vi.advanceTimersByTimeAsync(0);
    });
    // 기다리지 않는다 — 시계를 돌리지 않아도 이미 실패
    expect(result, "오프라인 저장이 멈춰 있다(paused)").toBeDefined();
    expect(result!.error).toBeInstanceOf(AxiosError);
    expect(isWriteUnconfirmed(result!.error)).toBe(false);
    expect(box.mut!.isError).toBe(true);
    // 보내지 않았다 — 요청 0건
    expect(sent).toHaveLength(0);

    await at(10_000);
    goOnline();
    await at(10_000);
    // 다시 보내지 않는다 — 망이 돌아와도
    expect(sent).toHaveLength(0);
  });
});

// ── 메모 화면 — 저장 실패는 폼 맨 위 Callout, 삭제 실패는 스낵바 + [다시 시도] ──

type Screen = ReturnType<typeof useMemoScreen>;

function renderMemo() {
  const box: { screen?: Screen } = {};
  function Page() {
    const screen = useMemoScreen();
    useEffect(() => {
      box.screen = screen;
    });
    const { editing } = screen;
    return editing != null ? (
      <MemoFormDialog
        memo={"_new" in editing ? null : editing}
        tags={screen.tagNames}
        saveError={screen.saveError}
        saveErrorDetail={screen.saveErrorDetail}
        saveErrorSeq={screen.saveErrorSeq}
        tagsReady={screen.tagsReady}
        submitting={screen.saving}
        onClose={screen.closeEditor}
        onSave={screen.save}
      />
    ) : null;
  }
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <SnackbarProvider>
          <Page />
        </SnackbarProvider>
      </QueryClientProvider>,
    ),
  );
  return box;
}

const alertText = () =>
  Array.from(document.body.querySelectorAll("[role=alert]"))
    .map((e) => e.textContent)
    .join(" | ");

describe("메모 화면 — 오프라인에서 쓰기 실패를 보이는 자리는 그대로", () => {
  it("새 메모 저장: 바로 폼 맨 위 Callout '저장하지 못했어요' — 폼은 열린 채, 확인 못 함 글이 아니다", async () => {
    const box = renderMemo();
    await at(0);
    act(() => box.screen!.openEditor({ _new: true } as never));
    goOffline();
    await act(async () => {
      void box.screen!.save(
        { title: "장보기", content: "", tag: null, color: "#b36418" },
        undefined,
        false,
        false,
      );
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(box.screen!.saveError).toBe(true);
    expect(box.screen!.editing).not.toBeNull();
    expect(alertText()).toContain("memo:saveFailed");
    expect(alertText()).not.toContain("common:query.saveUnconfirmed");
    expect(sent, "보내지 않았다").toEqual([]);
  });

  it("메모 삭제: 바로 스낵바 '지우지 못했어요' + [다시 시도]", async () => {
    const box = renderMemo();
    await at(0);
    goOffline();
    let removed: boolean | undefined;
    await act(async () => {
      void box.screen!.remove(MEMO as never).then((ok) => (removed = ok));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(removed).toBe(false);
    expect(document.body.textContent).toContain("memo:deleteFailed");
    expect(document.body.textContent).toContain("common:retry");
    expect(sent, "보내지 않았다").toEqual([]);
  });
});

// ── 예외 경로 — 파일 올리기 · 내보내기(받기) · 읽기 ──

/** 약속이 시계를 돌리지 않고 이미 끝났나 — 끝났으면 그 결과 */
async function settledNow<T>(p: Promise<T>) {
  let out: { ok: boolean; value: unknown } | undefined;
  await act(async () => {
    p.then(
      (value) => (out = { ok: true, value }),
      (value: unknown) => (out = { ok: false, value }),
    );
    await vi.advanceTimersByTimeAsync(0);
  });
  return out;
}

describe("오프라인 — 기다리지 않는 요청은 보내지 않고 바로 실패", () => {
  it("파일 올리기(가져오기 분석 POST · FormData): 요청 0건 · 바로 망 오류", async () => {
    goOffline();
    const out = await settledNow(
      analyzeImport(new File(["a,b"], "a.csv"), "BANKSALAD" as never),
    );
    expect(out, "매달려 있다").toBeDefined();
    expect(out!.ok).toBe(false);
    expect((out!.value as AxiosError).code).toBe(AxiosError.ERR_NETWORK);
    expect(sent).toEqual([]);
  });

  it("내보내기(파일 받기 POST · blob): 10초 멈춤을 기다리지 않고 바로 실패 — 멈춤 오류가 아니다", async () => {
    goOffline();
    const out = await settledNow(
      downloadExport({ dataTypes: [], format: "CSV" } as never),
    );
    expect(out, "매달려 있다").toBeDefined();
    expect(out!.ok).toBe(false);
    expect(out!.value).not.toBeInstanceOf(ExportStalledError);
    expect((out!.value as AxiosError).code).toBe(AxiosError.ERR_NETWORK);
    expect(sent).toEqual([]);
  });

  it("읽기(GET)는 그대로 — 바로 실패하지 않고 약 3초 망을 기다린다(skeleton.md 시간표)", async () => {
    goOffline();
    const out = await settledNow(apiClient.get("/v1/memos"));
    expect(out, "읽기는 기다린다").toBeUndefined();
  });
});
