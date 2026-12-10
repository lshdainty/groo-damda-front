// 흘려보내기 읽기 — 약속 §4. 이벤트 넷 · keep-alive · 조각난 청크 · error 이벤트 · 200 아닌 JSON 봉투 · 25초 멈춤 · abort ·
// Accept-Language · 다시 묻지 않음. 실제 망은 부르지 않는다(가짜 fetch).
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AssistantAskCancelled,
  AssistantAskError,
  CUT_CODE,
  NETWORK_CODE,
  OFFLINE_CODE,
  STALL_MS,
  createSseReader,
  streamAsk,
  type ChatStreamEvent,
} from "./chat-stream";
import { failureView } from "./chat-failure";

const enc = new TextEncoder();

/** 청크를 차례로 흘리는 응답. hold 면 마지막 뒤로 닫지 않고 멈춘다 */
function sseResponse(chunks: (string | Uint8Array)[], { hold = false } = {}) {
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      for (const ch of chunks)
        c.enqueue(typeof ch === "string" ? enc.encode(ch) : ch);
      if (!hold) c.close();
    },
  });
  return new Response(body, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

/** 가짜 fetch — 부른 요청을 들고, abort 되면 거부한다 */
function fakeFetch(make: () => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = vi.fn((url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Promise<Response>((resolve, reject) => {
      const signal = init?.signal;
      if (signal?.aborted)
        return reject(new DOMException("aborted", "AbortError"));
      signal?.addEventListener("abort", () =>
        reject(new DOMException("aborted", "AbortError")),
      );
      Promise.resolve(make()).then(resolve, reject);
    });
  });
  return { fn: fn as unknown as typeof fetch, calls, spy: fn };
}

const ANSWER = {
  answer: "식비는 **342,800원**이에요 [1]",
  outcome: "answered",
  conversation: "Q2xhdWRlQ29kZTEyMzQ1Njc4",
  sources: [{ n: 1, title: "예산 정하기", from: "담다 사용 안내", extra: "x" }],
};

async function run(
  response: () => Response | Promise<Response>,
  opts: Partial<Parameters<typeof streamAsk>[0]> = {},
) {
  const events: ChatStreamEvent[] = [];
  const f = fakeFetch(response);
  let error: unknown = null;
  try {
    await streamAsk({
      url: "/api/v1/assistant/chat/stream",
      question: "이번 달 식비는?",
      language: "ko",
      layout: "desktop",
      onEvent: (e) => events.push(e),
      fetchImpl: f.fn,
      ...opts,
    });
  } catch (e) {
    error = e;
  }
  return { events, error, calls: f.calls, spy: f.spy };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("SSE 읽개", () => {
  it("조각난 청크를 이어 붙이고 빈 줄로 가른다 — \\r\\n · 여러 data 줄 · 주석", () => {
    const got: [string, string][] = [];
    const r = createSseReader((e, d) => got.push([e, d]));
    r.push("event: prog");
    r.push('ress\r\ndata: {"step":');
    r.push('"docs"}\r');
    r.push("\n\r\n: keep-alive\n\nevent: answer\ndata: a\ndata: b\n");
    r.push("\n");
    r.end();
    expect(got).toEqual([
      ["progress", '{"step":"docs"}'],
      ["answer", "a\nb"],
    ]);
  });
});

describe("streamAsk", () => {
  it("이벤트 넷 — progress → answer → done, keep-alive 는 이벤트가 아니다 · 근거는 다시 본다", async () => {
    const { events, error, calls } = await run(() =>
      sseResponse([
        'event: progress\ndata: {"step":"check"}\n\n',
        ": keep-alive\n\n",
        'event: progress\ndata: {"step":"my_data"}\n\n',
        'event: progress\ndata: {"step":"뭔가 새것"}\n\n',
        `event: answer\ndata: ${JSON.stringify(ANSWER)}\n\n`,
        "event: done\ndata: {}\n\n",
      ]),
    );
    expect(error).toBeNull();
    expect(events).toEqual([
      { type: "progress", step: "check" },
      { type: "progress", step: "my_data" },
      // 모르는 단계는 "생각하는 중"
      { type: "progress", step: "think" },
      {
        type: "answer",
        answer: {
          answer: ANSWER.answer,
          outcome: "answered",
          conversation: ANSWER.conversation,
          sources: [{ n: 1, title: "예산 정하기", from: "담다 사용 안내" }],
        },
      },
      { type: "done" },
    ]);
    expect(calls).toHaveLength(1);
  });

  it("한 바이트씩 조각나도(한글 UTF-8 이 쪼개져도) 같은 답", async () => {
    const all = enc.encode(
      `event: answer\ndata: ${JSON.stringify(ANSWER)}\n\nevent: done\ndata: {}\n\n`,
    );
    const bytes = Array.from(all, (b) => new Uint8Array([b]));
    const { events, error } = await run(() => sseResponse(bytes));
    expect(error).toBeNull();
    const answer = events.find((e) => e.type === "answer");
    expect(answer?.type === "answer" && answer.answer.answer).toBe(
      ANSWER.answer,
    );
  });

  it("POST · 쿠키 · Accept-Language 를 화면 언어로 직접 · 본문은 두 칸(대화 표시가 없으면 한 칸)", async () => {
    const first = await run(() => sseResponse([]), { language: "en" });
    const init = first.calls[0]!.init;
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("include");
    expect((init.headers as Record<string, string>)["Accept-Language"]).toBe(
      "en",
    );
    // 시작 전 거절의 JSON 봉투도 받는다고 알린다 — SSE 만 적으면 봉투 대신 다른 오류가 온다
    expect((init.headers as Record<string, string>).Accept).toBe(
      "text/event-stream, application/json",
    );
    expect(JSON.parse(String(init.body))).toEqual({
      question: "이번 달 식비는?",
    });
    expect(first.calls[0]!.url).not.toContain("식비");

    const next = await run(() => sseResponse([]), {
      conversation: "abc",
      language: "ko",
    });
    expect(JSON.parse(String(next.calls[0]!.init.body))).toEqual({
      question: "이번 달 식비는?",
      conversation: "abc",
    });
  });

  it("X-Client-Layout 은 받은 셸 그대로(desktop · mobile)", async () => {
    for (const layout of ["desktop", "mobile"] as const) {
      const { calls } = await run(() => sseResponse([]), { layout });
      expect(
        (calls[0]!.init.headers as Record<string, string>)["X-Client-Layout"],
      ).toBe(layout);
    }
  });

  it("시작 뒤 error 이벤트 — 그 코드로 던진다(서버 message 는 버린다)", async () => {
    const { error, events } = await run(() =>
      sseResponse([
        'event: progress\ndata: {"step":"think"}\n\n',
        'event: error\ndata: {"error":"model_busy","message":"서버 글"}\n\n',
      ]),
    );
    expect(error).toBeInstanceOf(AssistantAskError);
    expect((error as AssistantAskError).code).toBe("model_busy");
    expect((error as AssistantAskError).message).not.toContain("서버 글");
    expect(events).toEqual([{ type: "progress", step: "think" }]);
  });

  it("200 이 아니면 JSON 봉투의 code — 봉투가 아니면 HTTP_상태", async () => {
    const env = await run(
      () =>
        new Response(
          JSON.stringify({ success: false, code: "ASSIST_013", message: "x" }),
          { status: 409, headers: { "Content-Type": "application/json" } },
        ),
    );
    expect((env.error as AssistantAskError).code).toBe("ASSIST_013");
    const bare = await run(() => new Response("oops", { status: 502 }));
    expect((bare.error as AssistantAskError).code).toBe("HTTP_502");
  });

  it.each([
    [404, "unknown_conversation", "chat.error.unknown_conversation", "newChat"],
    [429, "daily_cost", "chat.error.daily_cost", "settings"],
    [429, "daily_calls", "chat.error.daily_calls", "settings"],
  ])(
    "시작 전 거절(%i %s JSON 봉투) — 그 코드로 던지고 실패 분류의 제 문장으로 간다",
    async (status, code, key, action) => {
      const { error, events } = await run(
        () =>
          new Response(
            JSON.stringify({ success: false, code, message: "서버 글" }),
            { status, headers: { "Content-Type": "application/json" } },
          ),
      );
      expect(events).toEqual([]);
      expect(error).toBeInstanceOf(AssistantAskError);
      expect((error as AssistantAskError).code).toBe(code);
      const view = failureView((error as AssistantAskError).code, {
        resetTime: "오전 9:00",
      });
      expect(view.key).toBe(key);
      expect(view.action).toBe(action);
    },
  );

  it("답도 오류도 없이 끝나면 끊김(cut)", async () => {
    const { error } = await run(() =>
      sseResponse(['event: progress\ndata: {"step":"write"}\n\n']),
    );
    expect((error as AssistantAskError).code).toBe(CUT_CODE);
  });

  it("답 뒤에 흐름이 끊겨도 답은 남는다(실패가 아니다)", async () => {
    const { error, events } = await run(() =>
      sseResponse([`event: answer\ndata: ${JSON.stringify(ANSWER)}\n\n`]),
    );
    expect(error).toBeNull();
    expect(events.map((e) => e.type)).toEqual(["answer"]);
  });

  it("온라인인데 보내지 못하면(연결 실패) network", async () => {
    const { error } = await run(() =>
      Promise.reject(new TypeError("Failed to fetch")),
    );
    expect((error as AssistantAskError).code).toBe(NETWORK_CODE);
  });

  it("기기가 오프라인이라 보내지 못하면 offline", async () => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      get: () => false,
    });
    try {
      const { error } = await run(() =>
        Promise.reject(new TypeError("Failed to fetch")),
      );
      expect((error as AssistantAskError).code).toBe(OFFLINE_CODE);
    } finally {
      delete (navigator as { onLine?: boolean }).onLine;
    }
  });

  it("25초 동안 한 바이트도 오지 않으면 끊는다 — keep-alive 가 오면 시계를 되감는다", async () => {
    vi.useFakeTimers();
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        controller = c;
      },
    });
    const events: ChatStreamEvent[] = [];
    const f = fakeFetch(() => new Response(body, { status: 200 }));
    const p = streamAsk({
      url: "/x",
      question: "q",
      language: "ko",
      layout: "desktop",
      onEvent: (e) => events.push(e),
      fetchImpl: f.fn,
    }).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(STALL_MS - 1000);
    controller.enqueue(enc.encode(": keep-alive\n\n"));
    await vi.advanceTimersByTimeAsync(STALL_MS - 1000);
    // 아직 끊지 않았다 — keep-alive 가 되감았다
    controller.enqueue(
      enc.encode('event: progress\ndata: {"step":"docs"}\n\n'),
    );
    await vi.advanceTimersByTimeAsync(STALL_MS + 10);
    const error = await p;
    expect(events).toEqual([{ type: "progress", step: "docs" }]);
    expect(error).toBeInstanceOf(AssistantAskError);
    expect((error as AssistantAskError).code).toBe(CUT_CODE);
  });

  it("떠나면(abort) 끊고 실패가 아니라 취소로 던진다", async () => {
    const outer = new AbortController();
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        controller = c;
      },
      cancel() {},
    });
    const f = fakeFetch(() => new Response(body, { status: 200 }));
    const p = streamAsk({
      url: "/x",
      question: "q",
      language: "ko",
      layout: "desktop",
      onEvent: () => {},
      signal: outer.signal,
      fetchImpl: f.fn,
    }).catch((e: unknown) => e);
    controller.enqueue(
      enc.encode('event: progress\ndata: {"step":"think"}\n\n'),
    );
    await new Promise((r) => setTimeout(r, 0));
    outer.abort();
    controller.error(new DOMException("aborted", "AbortError"));
    expect(await p).toBeInstanceOf(AssistantAskCancelled);
  });

  it("실패해도 다시 묻지 않는다 — fetch 는 한 번", async () => {
    const { spy, error } = await run(
      () =>
        new Response(JSON.stringify({ code: "server_error" }), { status: 500 }),
    );
    expect((error as AssistantAskError).code).toBe("server_error");
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
