// 대화 하나의 흐름 — 이어 묻기의 대화 표시 · 닫힌 대화의 새 대화 · 묻기 전 거절의 되돌림 · 자동 재시도 없음 · Accept-Language ·
// 답이 오면 목록 무효화 · 하루 상한 거절이면 상태를 다시 받아 안내 금액이 서버 값. 가짜 fetch 로만 돈다(모델을 부르지 않는다).
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assistantKeys } from "@/shared/config/queryKeys";
import { i18n } from "@/shared/i18n/config";
import { assistantApi, type AssistantStatus } from "../api/assistantApi";
import { assistantChatApi } from "../api/assistantChatApi";
import { failureView } from "../lib/chat-failure";
import { useAssistantStatus } from "./useAssistant";
import { useAssistantChat } from "./useAssistantChat";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const enc = new TextEncoder();
const sse = (...events: [string, unknown][]) =>
  new Response(
    new ReadableStream<Uint8Array>({
      start(c) {
        for (const [name, data] of events)
          c.enqueue(
            enc.encode(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`),
          );
        c.close();
      },
    }),
    { status: 200 },
  );
const envelope = (status: number, code: string) =>
  new Response(JSON.stringify({ success: false, code, message: "서버 글" }), {
    status,
  });
const answer = (text: string, conversation = "conv-1", outcome = "answered") =>
  sse(
    ["answer", { answer: text, outcome, conversation, sources: [] }],
    ["done", {}],
  );

let container: HTMLDivElement;
let root: Root;
let client: QueryClient;
let chat!: ReturnType<typeof useAssistantChat>;
const onRequeue = vi.fn();
const expose = (c: ReturnType<typeof useAssistantChat>) => {
  chat = c;
};

function Harness({ fetchImpl }: { fetchImpl: typeof fetch }) {
  const c = useAssistantChat({ fetchImpl, onRequeue });
  useEffect(() => {
    expose(c);
  });
  return null;
}

function mount(responses: Response[]) {
  const queue = [...responses];
  const spy = vi.fn((_url: RequestInfo | URL, _init?: RequestInit) =>
    Promise.resolve(queue.shift() ?? envelope(500, "server_error")),
  );
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <I18nextProvider i18n={i18n}>
          <Harness fetchImpl={spy as unknown as typeof fetch} />
        </I18nextProvider>
      </QueryClientProvider>,
    ),
  );
  return spy;
}
const body = (spy: ReturnType<typeof mount>, i: number) =>
  JSON.parse(String(spy.mock.calls[i]![1]!.body)) as Record<string, unknown>;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  client = new QueryClient();
  onRequeue.mockReset();
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("useAssistantChat", () => {
  it("처음은 대화 표시 없이, 이어 묻기는 받은 표시 그대로 · 답이 오면 목록을 비운다", async () => {
    const spy = mount([answer("첫 답"), answer("둘째 답", "conv-1")]);
    const invalidate = vi.spyOn(client, "invalidateQueries");
    await act(() => chat.ask("첫 질문"));
    expect(body(spy, 0)).toEqual({ question: "첫 질문" });
    expect(chat.state.turns.map((t) => t.answer)).toEqual(["첫 답"]);
    expect(invalidate).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ["assistant", "conversations"] }),
    );
    await act(() => chat.ask("둘째 질문"));
    expect(body(spy, 1)).toEqual({
      question: "둘째 질문",
      conversation: "conv-1",
    });
  });

  it("Accept-Language 는 화면 언어 — 영어면 en", async () => {
    await act(() => i18n.changeLanguage("en"));
    const spy = mount([answer("a")]);
    await act(() => chat.ask("q"));
    const headers = spy.mock.calls[0]![1]!.headers as Record<string, string>;
    expect(headers["Accept-Language"]).toBe("en");
    await act(() => i18n.changeLanguage("ko"));
  });

  it("X-Client-Layout 은 묻는 순간의 셸 — 768 미만 mobile, 태블릿 · 데스크톱 desktop", async () => {
    // 셸 판정(detect)이 읽는 두 질의 — (min-width: 768px) · (min-width: 1280px)
    let width = 375;
    vi.stubGlobal(
      "matchMedia",
      vi.fn((q: string) => ({
        matches: width >= Number(/min-width:\s*(\d+)px/.exec(q)?.[1] ?? 0),
        addEventListener: () => {},
        removeEventListener: () => {},
      })),
    );
    try {
      const spy = mount([answer("a"), answer("b"), answer("c")]);
      const layoutOf = (i: number) =>
        (spy.mock.calls[i]![1]!.headers as Record<string, string>)[
          "X-Client-Layout"
        ];
      await act(() => chat.ask("폰"));
      expect(layoutOf(0)).toBe("mobile");
      // 같은 대화 중에 창을 넓혔다 — 다시 그리지 않아도 보내는 순간의 폭
      width = 1000;
      await act(() => chat.ask("태블릿"));
      expect(layoutOf(1)).toBe("desktop");
      width = 1440;
      await act(() => chat.ask("데스크톱"));
      expect(layoutOf(2)).toBe("desktop");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("실패해도 저절로 다시 묻지 않는다 — [다시 묻기]를 눌러야 같은 질문을 같은 대화로", async () => {
    const spy = mount([answer("a"), envelope(503, "model_busy"), answer("b")]);
    await act(() => chat.ask("첫"));
    await act(() => chat.ask("둘째"));
    expect(spy).toHaveBeenCalledTimes(2);
    expect(chat.state.failure).toEqual({
      question: "둘째",
      code: "model_busy",
    });
    // 부정 대기 — "스스로 다시 묻지 않는다" 는 설 조건이 없어 잠깐 자고 본다
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(spy).toHaveBeenCalledTimes(2);
    await act(async () => {
      chat.retry();
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(spy).toHaveBeenCalledTimes(3);
    expect(body(spy, 2)).toEqual({ question: "둘째", conversation: "conv-1" });
  });

  it("닫힌 대화(ASSIST_013) — 닫힘 표시, [이 주제로 새 대화]는 그 질문을 대화 표시 없이 보낸다", async () => {
    const spy = mount([
      answer("a"),
      envelope(409, "ASSIST_013"),
      answer("새 답", "conv-2"),
    ]);
    await act(() => chat.ask("첫"));
    await act(() => chat.ask("이어서"));
    expect(chat.state.closed).toBe(true);
    await act(async () => {
      chat.continueInNew();
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(body(spy, 2)).toEqual({ question: "이어서" });
    expect(chat.state.closed).toBe(false);
    expect(chat.state.turns.map((t) => t.answer)).toEqual(["새 답"]);
  });

  it("conversation_full 도 닫힌 대화로 다룬다", async () => {
    mount([envelope(409, "conversation_full")]);
    await act(() => chat.ask("q"));
    expect(chat.state.closed).toBe(true);
  });

  it("못 받은 대화를 다시 받는 동안 — 실패를 그대로 두고 reloading, 진행 원(loading)으로 바꾸지 않는다", async () => {
    let resolveSecond!: (v: unknown) => void;
    const get = vi
      .spyOn(assistantChatApi, "getConversation")
      .mockRejectedValueOnce(new Error("down"))
      .mockImplementationOnce(
        () => new Promise((r) => (resolveSecond = r)) as never,
      );
    try {
      mount([]);
      // 처음 열기 — 진행 원(loading) 뒤 실패
      await act(async () => {
        await chat.open("conv-9");
      });
      expect(chat.state.loadError).toBe("conv-9");
      expect(chat.state.reloading).toBe(false);

      // [대화 다시 불러오기] — 실패 자리 그대로 + 버튼 로딩
      let pending!: Promise<void>;
      act(() => {
        pending = chat.open("conv-9");
      });
      expect(chat.state.loadError).toBe("conv-9");
      expect(chat.state.reloading).toBe(true);
      expect(chat.state.loading).toBe(false);

      // 받으면 결과
      await act(async () => {
        resolveSecond({
          id: "conv-9",
          closed: false,
          canContinue: true,
          turns: [],
        });
        await pending;
      });
      expect(chat.state.loadError).toBeNull();
      expect(chat.state.reloading).toBe(false);
      expect(chat.state.conversation).toBe("conv-9");

      // 다른 대화를 열면 실패가 아니라 처음 받기다 — 진행 원
      get.mockImplementationOnce(() => new Promise(() => {}) as never);
      act(() => {
        void chat.open("conv-10");
      });
      expect(chat.state.loading).toBe(true);
      expect(chat.state.reloading).toBe(false);
    } finally {
      get.mockRestore();
    }
  });

  it("목록에서 연 닫힌 대화의 [이 주제로 새 대화]는 빈 새 대화", async () => {
    const spy = mount([]);
    await act(async () => {
      chat.continueInNew();
    });
    expect(spy).not.toHaveBeenCalled();
    expect(chat.state.turns).toEqual([]);
  });

  it("묻기 전 거절(ASSIST_003 · ASSIST_012 · key_missing)은 질문을 되돌리고 실패로 남기지 않는다", async () => {
    mount([envelope(403, "ASSIST_012"), envelope(400, "key_missing")]);
    await act(() => chat.ask("동의 먼저"));
    expect(onRequeue).toHaveBeenLastCalledWith("동의 먼저", "ASSIST_012");
    expect(chat.state.failure).toBeNull();
    await act(() => chat.ask("키 먼저"));
    expect(onRequeue).toHaveBeenLastCalledWith("키 먼저", "key_missing");
  });

  it("같은 순간 두 번 보내도 한 번만", async () => {
    const spy = mount([answer("a"), answer("b")]);
    await act(async () => {
      void chat.ask("하나");
      void chat.ask("하나");
    });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("떠나면(언마운트) 흐르던 묻기를 끊는다", async () => {
    let signal: AbortSignal | undefined;
    const spy = vi.fn((_u: RequestInfo | URL, init?: RequestInit) => {
      signal = init?.signal ?? undefined;
      return new Promise<Response>(() => {});
    });
    act(() =>
      root.render(
        <QueryClientProvider client={client}>
          <Harness fetchImpl={spy as unknown as typeof fetch} />
        </QueryClientProvider>,
      ),
    );
    act(() => {
      void chat.ask("q");
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(signal?.aborted).toBe(false);
    act(() => root.unmount());
    expect(signal?.aborted).toBe(true);
    root = createRoot(container);
  });

  it.each(["daily_cost", "daily_calls"])(
    "하루 상한 거절(%s) — 다시 묻지 않고 상태만 다시 받는다 · daily_cost 안내 금액은 새 상한",
    async (code) => {
      const status = (limit: string): AssistantStatus => ({
        available: true,
        enabled: true,
        consentAt: null,
        consentRequired: false,
        dailyCostLimit: limit,
        dailyCostCustom: true,
        dailyCostMax: "5.00",
        keyRegistered: true,
        keyRegisteredAt: null,
      });
      // 캐시에는 옛 상한 $0.30, 서버는 그 사이 $0.01 로 바뀌었다
      client.setQueryData(assistantKeys.status(), status("0.30"));
      const getStatus = vi
        .spyOn(assistantApi, "getStatus")
        .mockResolvedValue(status("0.01"));
      const invalidate = vi.spyOn(client, "invalidateQueries");
      const fetchSpy = vi.fn(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({ success: false, code, message: "서버 글" }),
            { status: 429, headers: { "Content-Type": "application/json" } },
          ),
        ),
      );
      // 화면과 같은 짝 — 상태의 상한을 실패 분류에 넘겨 문장을 만든다
      function Screen() {
        const c = useAssistantChat({
          fetchImpl: fetchSpy as unknown as typeof fetch,
          onRequeue,
        });
        const s = useAssistantStatus();
        useEffect(() => {
          expose(c);
        });
        if (!c.state.failure) return null;
        const view = failureView(c.state.failure.code, {
          dailyLimit: s.data?.dailyCostLimit,
          resetTime: "09:00",
        });
        return <p>{i18n.t(view.key, { ns: "assistant", ...view.values })}</p>;
      }
      try {
        act(() =>
          root.render(
            <QueryClientProvider client={client}>
              <I18nextProvider i18n={i18n}>
                <Screen />
              </I18nextProvider>
            </QueryClientProvider>,
          ),
        );
        await act(() => chat.ask("식비?"));
        await act(async () => {
          await new Promise((r) => setTimeout(r, 0));
        });
        expect(invalidate).toHaveBeenCalledWith({
          queryKey: assistantKeys.all,
        });
        expect(getStatus).toHaveBeenCalled();
        const sentence = container.textContent ?? "";
        if (code === "daily_cost") {
          // 금액이 든 문장은 daily_cost 뿐이다 — daily_calls 는 횟수 · 시각만
          expect(sentence).toContain("$0.01");
          expect(sentence).not.toContain("$0.30");
        } else expect(sentence).toContain("횟수");
        // 거절은 거절로 남는다 — 다시 보내지도, 입력 칸으로 되돌리지도 않는다
        expect(chat.state.failure).toEqual({ question: "식비?", code });
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        expect(onRequeue).not.toHaveBeenCalled();
      } finally {
        getStatus.mockRestore();
      }
    },
  );
});
