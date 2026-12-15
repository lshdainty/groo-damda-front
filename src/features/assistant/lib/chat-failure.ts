import { COST_DEFAULT, dollars } from "./cost-limit";
import { joinDayPeriod } from "@/shared/ds/i18n";
import { CUT_CODE, NETWORK_CODE, OFFLINE_CODE } from "./chat-stream";

/*
 * 답이 오지 않은 턴의 코드 → 문장 · 톤 · 동작(약속 §6 "화면이 할 일"). 앱 `assistant_chat_failure.dart` 와 같은 짝이다.
 * 서버 `message` 는 쓰지 않는다 — 화면 문장은 i18n 몫이다.
 */

export type FailureTone = "critical" | "warning" | "informative";

/** none — 잠시 뒤 · 화면 버그. retry — [다시 묻기](요금 안내 문장과 같이만). reKey — [키 다시 넣기]. settings — [설정으로]. newChat — [새 대화] */
export type FailureAction = "none" | "retry" | "reKey" | "settings" | "newChat";

export interface FailureView {
  /** `assistant` 묶음의 키 */
  key: string;
  /** 문장에 넣을 값 */
  values?: Record<string, string>;
  tone: FailureTone;
  action: FailureAction;
}

/** 모델을 부르기 전 거절(요금 없음) — 질문을 입력 칸으로 되돌리고 알맞은 길(켜기 · 동의 · 키 넣기)로 보낸다 */
export const REQUEUE_CODES: ReadonlySet<string> = new Set([
  "ASSIST_003",
  "ASSIST_012",
  "key_missing",
]);

/**
 * 하루 상한 거절 — 거절은 거절로 남기고(다시 묻지 않는다) 챗봇 상태만 다시 받는다. 안내 문장의 상한 금액이 캐시가 아니라
 * 서버 값이 되게(설정을 다른 기기 · 탭에서 바꿨을 수 있다). 앱 `assistant_chat` 과 같은 방식이다
 */
export const STATUS_STALE_CODES: ReadonlySet<string> = new Set([
  "daily_cost",
  "daily_calls",
]);

/** 닫힌 대화 — `conversation_full` 은 지금 길로는 오지 않지만(백엔드가 ASSIST_013 으로 바꾼다) 오면 같게 다룬다 */
export const CLOSED_CODES: ReadonlySet<string> = new Set([
  "ASSIST_013",
  "conversation_full",
]);

const BODY_CODES = new Set([
  "bad_json",
  "unknown_field",
  "bad_question",
  "bad_conversation",
  "not_json",
  "too_large",
  "ASSIST_004",
]);

const CUT_CODES = new Set([
  "ASSIST_010",
  "model_busy",
  "server_error",
  "timeout",
  CUT_CODE,
]);

/**
 * 하루 상한이 풀리는 시각 — UTC 자정을 이 기기 시각으로(한국이면 오전 9:00). 앱 `assistantResetTime` 과 같다.
 */
export function resetTimeText(locale: string, now: Date = new Date()): string {
  const next = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1),
  );
  // 영어는 시각과 AM/PM 사이를 U+00A0 으로 묶는다("9:00 AM")
  return joinDayPeriod(
    new Intl.DateTimeFormat(locale.startsWith("en") ? "en-US" : "ko-KR", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(next),
  );
}

export function failureView(
  code: string,
  {
    dailyLimit = COST_DEFAULT,
    resetTime,
  }: { dailyLimit?: string; resetTime: string },
): FailureView {
  if (code === "ASSIST_001" || code === "ASSIST_002")
    return { key: `error.${code}`, tone: "critical", action: "none" };
  if (code === "ASSIST_003" || code === "ASSIST_012")
    return { key: `error.${code}`, tone: "warning", action: "none" };
  if (code === "key_missing")
    return { key: "chat.noKey.title", tone: "warning", action: "reKey" };
  if (code === "key_invalid")
    return { key: "chat.error.key_invalid", tone: "critical", action: "reKey" };
  if (code === "key_limited")
    return { key: "chat.error.key_limited", tone: "critical", action: "none" };
  if (code === "daily_cost")
    return {
      key: "chat.error.daily_cost",
      values: { amount: dollars(dailyLimit), time: resetTime },
      tone: "warning",
      action: "settings",
    };
  if (code === "daily_calls")
    return {
      key: "chat.error.daily_calls",
      values: { time: resetTime },
      tone: "warning",
      action: "settings",
    };
  if (code === "ASSIST_009")
    return { key: "chat.error.ASSIST_009", tone: "critical", action: "retry" };
  if (CUT_CODES.has(code) || /^HTTP_5\d\d$/.test(code))
    return { key: "chat.error.cut", tone: "critical", action: "retry" };
  if (code === OFFLINE_CODE)
    return { key: "error.offline", tone: "critical", action: "retry" };
  if (code === NETWORK_CODE)
    return { key: "error.network", tone: "critical", action: "retry" };
  if (code === "ASSIST_011")
    return { key: "chat.error.ASSIST_011", tone: "warning", action: "none" };
  if (code === "too_many" || code === "busy" || code === "conversation_busy")
    return { key: `chat.error.${code}`, tone: "warning", action: "none" };
  if (code === "unknown_conversation")
    return {
      key: "chat.error.unknown_conversation",
      tone: "informative",
      action: "newChat",
    };
  if (CLOSED_CODES.has(code))
    return { key: "chat.closed.other", tone: "informative", action: "none" };
  if (BODY_CODES.has(code))
    return { key: "chat.error.request", tone: "critical", action: "none" };
  return { key: "error.unknown", tone: "critical", action: "none" };
}

/** 닫힌 대화의 안내 — 20턴에 닿았으면 그 까닭, 아니면 일반(30분 · 재시작은 구별할 수 없다) */
export function closedKey(turnCount: number): string {
  return turnCount >= 20 ? "chat.closed.turns" : "chat.closed.other";
}
