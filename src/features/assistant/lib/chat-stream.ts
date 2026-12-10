import { isDeviceOffline } from "@/shared/api";
import { parseSources, type AssistantSource } from "./sources";

/*
 * 흘려보내기 읽기 — 백엔드 약속 `docs/assistant-api.md` §4.
 *
 * `POST /assistant/chat/stream` 을 fetch 로 읽는다(axios 는 흐름을 조각으로 넘기지 않는다). 쿠키로 부르고(`credentials: "include"`),
 * **`Accept-Language` 를 화면 언어로 직접 붙인다**(붙이지 않으면 브라우저 언어가 가 답의 언어가 바뀐다).
 * **`X-Client-Layout` 에 묻는 순간의 셸(`desktop` · `mobile`)을 싣는다** — 챗봇이 화면마다 다른 길 · 버튼 이름을 맞게 안내한다.
 * 이벤트는 넷 — progress {step} → answer {answer, outcome, conversation, sources}(한 번, 판정 뒤) → done {}. 시작 뒤 실패는
 * error {error, message} 하나로 끝난다. 조용하면 10초마다 주석 줄 `: keep-alive` — 이벤트가 아니고 멈춤 시계만 되감는다.
 * 200 이 아니면 담다 공통 JSON 봉투의 `code` 로 실패한다. 서버 `message` 는 쓰지 않는다(화면은 code 로 문장을 고른다).
 *
 * **다시 묻지 않는다** — 실패하면 던질 뿐이다. 같은 질문에 요금이 두 번 들 수 있어 다시 묻기는 사람이 누를 때만이다(약속 §3).
 * 질문 · 답 · 대화 표시는 어디에도 남기지 않는다(로그 · 저장소 · 주소).
 */

/** 진행 단계 — 닫힌 일곱. 모르는 단계는 think 로 읽는다(디자인 "모르는 단계는 생각하는 중") */
export const ASSISTANT_STEPS = [
  "check",
  "think",
  "docs",
  "my_data",
  "tool",
  "write",
  "review",
] as const;
export type AssistantStep = (typeof ASSISTANT_STEPS)[number];

export function stepOf(raw: unknown): AssistantStep {
  return (ASSISTANT_STEPS as readonly unknown[]).includes(raw)
    ? (raw as AssistantStep)
    : "think";
}

/** 답 — 판정 뒤의 글 그대로 */
export interface AssistantAnswer {
  answer: string;
  /** answered · blocked · refused · empty · limit · error · cancelled */
  outcome: string;
  /** 다음 턴에 그대로 보낼 대화 표시(불투명). 없으면 null — 다음 턴은 새 대화 */
  conversation: string | null;
  sources: AssistantSource[];
}

export function answerOf(raw: unknown): AssistantAnswer {
  const j = (raw ?? {}) as Record<string, unknown>;
  return {
    answer: typeof j.answer === "string" ? j.answer : "",
    outcome: typeof j.outcome === "string" ? j.outcome : "answered",
    conversation:
      typeof j.conversation === "string" && j.conversation !== ""
        ? j.conversation
        : null,
    sources: parseSources(j.sources),
  };
}

export type ChatStreamEvent =
  | { type: "progress"; step: AssistantStep }
  | { type: "answer"; answer: AssistantAnswer }
  | { type: "done" }
  | { type: "error"; code: string };

/** 끊김(멈춤 25초 · 답 없이 끝남 · 흐름이 깨짐) — 문장은 "답을 받지 못했어요" + [다시 묻기] */
export const CUT_CODE = "cut";
/** 보내지 못함 — 온라인인데 서버에 연결하지 못했다 */
export const NETWORK_CODE = "network";
/** 보내지 못함 — 기기가 오프라인이다 */
export const OFFLINE_CODE = "offline";
/** 멈춤 시계 — 이 시간 동안 한 바이트도 오지 않으면 끊는다(약속 §4). keep-alive 는 10초마다 온다 */
export const STALL_MS = 25_000;

/** 답이 오지 않은 실패 — 코드만 든다(요청 · 질문은 들지 않는다) */
export class AssistantAskError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.name = "AssistantAskError";
    this.code = code;
  }
}

/** 부른 쪽이 끊었다(화면을 떠남 · 새 대화) — 실패가 아니다 */
export class AssistantAskCancelled extends Error {
  constructor() {
    super("cancelled");
    this.name = "AssistantAskCancelled";
  }
}

/**
 * SSE 읽개 — 조각난 청크를 이어 붙여 빈 줄로 이벤트를 가른다. `\r\n` · `\r` 도 줄 끝이다. `:` 로 시작하는 줄은 주석(keep-alive).
 * 한 이벤트의 data 줄이 여럿이면 줄바꿈으로 잇는다(SSE 규칙).
 */
export function createSseReader(
  onMessage: (event: string, data: string) => void,
) {
  let buffer = "";
  let event = "";
  let data: string[] = [];
  const dispatch = () => {
    if (data.length > 0) onMessage(event || "message", data.join("\n"));
    event = "";
    data = [];
  };
  const line = (raw: string) => {
    if (raw === "") {
      dispatch();
      return;
    }
    if (raw.startsWith(":")) return;
    const at = raw.indexOf(":");
    const field = at < 0 ? raw : raw.slice(0, at);
    let value = at < 0 ? "" : raw.slice(at + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "event") event = value;
    else if (field === "data") data.push(value);
  };
  return {
    push(chunk: string) {
      buffer += chunk;
      // 마지막 \r 은 다음 조각의 \n 과 짝일 수 있어 남겨 둔다
      for (;;) {
        const m = /\r\n|\n|\r(?=[^\n])/.exec(buffer);
        if (!m) break;
        line(buffer.slice(0, m.index));
        buffer = buffer.slice(m.index + m[0].length);
      }
    },
    end() {
      if (buffer !== "") line(buffer.replace(/\r$/, ""));
      buffer = "";
      dispatch();
    },
  };
}

/** SSE 메시지 하나 → 이벤트. 모르는 이벤트 · 못 읽는 data 는 버린다(null) */
export function toChatEvent(
  name: string,
  data: string,
): ChatStreamEvent | null {
  let json: unknown;
  try {
    json = JSON.parse(data);
  } catch {
    return name === "done" ? { type: "done" } : null;
  }
  const j = (json ?? {}) as Record<string, unknown>;
  switch (name) {
    case "progress":
      return { type: "progress", step: stepOf(j.step) };
    case "answer":
      return { type: "answer", answer: answerOf(j) };
    case "done":
      return { type: "done" };
    case "error":
      return {
        type: "error",
        code: typeof j.error === "string" ? j.error : CUT_CODE,
      };
    default:
      return null;
  }
}

/** 200 이 아닌 응답 → 코드. 담다 공통 봉투의 `code`, 없으면 `HTTP_<상태>` */
async function codeOfResponse(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { code?: unknown } | null;
    if (body && typeof body.code === "string" && body.code !== "")
      return body.code;
  } catch {
    // 봉투가 아니다
  }
  return `HTTP_${res.status}`;
}

/**
 * 손님이 지금 보는 셸 — 백엔드 머리말 `X-Client-Layout` 의 값 둘(소문자). 모바일 셸(768 미만)이면 mobile,
 * 태블릿 · 데스크톱(사이드바 셸)이면 desktop. 그 밖의 값은 백엔드가 "폭 모름"으로 본다.
 */
export type ClientLayout = "desktop" | "mobile";

export interface StreamAskOptions {
  url: string;
  question: string;
  /** 이어 물을 대화 표시 — 없으면 새 대화 */
  conversation?: string | null;
  /** 화면 언어 — 답의 언어(ko · en) */
  language: string;
  /** 묻는 순간의 셸 — `X-Client-Layout` */
  layout: ClientLayout;
  /** 떠날 때 끊는다 */
  signal?: AbortSignal;
  onEvent: (event: ChatStreamEvent) => void;
  stallMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * 한 번 묻는다. 답이 오면 이벤트로 넘기고 흐름이 끝날 때 풀린다. 답 전에 실패하면 [AssistantAskError](코드)로,
 * 부른 쪽이 끊으면 [AssistantAskCancelled] 로 던진다. 다시 시도하지 않는다.
 */
export async function streamAsk({
  url,
  question,
  conversation,
  language,
  layout,
  signal,
  onEvent,
  stallMs = STALL_MS,
  fetchImpl = fetch,
}: StreamAskOptions): Promise<void> {
  const controller = new AbortController();
  let stalled = false;
  // 읽던 흐름 — 끊을 때 읽기도 바로 풀어 준다(abort 가 흐름까지 닫지 않는 환경이 있다)
  let active: ReadableStreamDefaultReader<Uint8Array> | null = null;
  const stop = () => {
    controller.abort();
    void active?.cancel().catch(() => {});
  };
  const cancelled = () => signal?.aborted === true;
  const onAbort = () => stop();
  if (cancelled()) throw new AssistantAskCancelled();
  signal?.addEventListener("abort", onAbort);

  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      stalled = true;
      stop();
    }, stallMs);
  };
  const lost = () => {
    if (cancelled()) return new AssistantAskCancelled();
    if (stalled) return new AssistantAskError(CUT_CODE);
    return new AssistantAskError(
      isDeviceOffline() ? OFFLINE_CODE : NETWORK_CODE,
    );
  };

  try {
    arm();
    let res: Response;
    try {
      res = await fetchImpl(url, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          // 시작 전 거절은 JSON 봉투로 온다 — 받을 수 있는 두 형식을 다 알린다(SSE 만 적으면 봉투 대신 다른 오류가 온다)
          Accept: "text/event-stream, application/json",
          "Accept-Language": language,
          "X-Client-Layout": layout,
        },
        // 두 칸만 — 대화 표시가 없으면 새 대화
        body: JSON.stringify(
          conversation ? { question, conversation } : { question },
        ),
        signal: controller.signal,
      });
    } catch {
      throw lost();
    }
    if (!res.ok) throw new AssistantAskError(await codeOfResponse(res));
    if (!res.body) throw new AssistantAskError(CUT_CODE);

    let answered = false;
    let failure: string | null = null;
    let finished = false;
    const reader = createSseReader((name, data) => {
      if (finished) return;
      const event = toChatEvent(name, data);
      if (!event) return;
      if (event.type === "answer") {
        if (answered) return;
        answered = true;
      } else if (event.type === "error") {
        finished = true;
        if (!answered) failure = event.code;
        return;
      } else if (event.type === "done") {
        finished = true;
      } else if (answered) {
        return; // 답 뒤의 진행은 그리지 않는다
      }
      onEvent(event);
    });
    const stream = res.body.getReader();
    active = stream;
    const decoder = new TextDecoder();
    try {
      for (;;) {
        const { done, value } = await stream.read();
        if (done) break;
        arm();
        reader.push(decoder.decode(value, { stream: true }));
        if (finished) break;
      }
      reader.push(decoder.decode());
      reader.end();
    } catch {
      // 흐름이 시작된 뒤 끊겼다 — 보낸 뒤라 "답을 받지 못했어요"(끊김)
      if (!answered)
        throw cancelled()
          ? new AssistantAskCancelled()
          : new AssistantAskError(CUT_CODE);
    } finally {
      // 끝났으면 남은 흐름을 닫는다(답 뒤 done 을 받고 나오는 경우 등)
      void stream.cancel().catch(() => {});
    }
    if (failure != null) throw new AssistantAskError(failure);
    // 답도 오류도 없이 끝난 흐름은 끊김이다
    if (!answered)
      throw cancelled()
        ? new AssistantAskCancelled()
        : new AssistantAskError(CUT_CODE);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}
