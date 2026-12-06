// 코드 → 문장 · 톤 · 동작 — 약속 §6 의 코드 전부. 앱 assistant_chat_failure.dart 와 같은 짝인지 본다.
import { describe, expect, it } from "vitest";
import ko from "@/locales/ko/assistant.json";
import en from "@/locales/en/assistant.json";
import {
  CLOSED_CODES,
  REQUEUE_CODES,
  closedKey,
  failureView,
  resetTimeText,
} from "./chat-failure";

const opts = { dailyLimit: "0.3", resetTime: "오전 9:00" };

// 약속 §6 코드 표 전부 + 화면이 만드는 코드(cut · network · offline · HTTP_5xx)
const TABLE: [string, string, string, string][] = [
  ["ASSIST_001", "error.ASSIST_001", "critical", "none"],
  ["ASSIST_002", "error.ASSIST_002", "critical", "none"],
  ["ASSIST_003", "error.ASSIST_003", "warning", "none"],
  ["ASSIST_004", "chat.error.request", "critical", "none"],
  ["ASSIST_009", "chat.error.ASSIST_009", "critical", "retry"],
  ["ASSIST_010", "chat.error.cut", "critical", "retry"],
  ["ASSIST_011", "chat.error.ASSIST_011", "warning", "none"],
  ["ASSIST_012", "error.ASSIST_012", "warning", "none"],
  ["ASSIST_013", "chat.closed.other", "informative", "none"],
  ["conversation_full", "chat.closed.other", "informative", "none"],
  ["bad_json", "chat.error.request", "critical", "none"],
  ["unknown_field", "chat.error.request", "critical", "none"],
  ["bad_question", "chat.error.request", "critical", "none"],
  ["bad_conversation", "chat.error.request", "critical", "none"],
  ["not_json", "chat.error.request", "critical", "none"],
  ["too_large", "chat.error.request", "critical", "none"],
  ["key_missing", "chat.noKey.title", "warning", "reKey"],
  ["key_invalid", "chat.error.key_invalid", "critical", "reKey"],
  ["key_limited", "chat.error.key_limited", "critical", "none"],
  ["model_busy", "chat.error.cut", "critical", "retry"],
  ["server_error", "chat.error.cut", "critical", "retry"],
  ["timeout", "chat.error.cut", "critical", "retry"],
  ["daily_cost", "chat.error.daily_cost", "warning", "settings"],
  ["daily_calls", "chat.error.daily_calls", "warning", "settings"],
  ["too_many", "chat.error.too_many", "warning", "none"],
  ["busy", "chat.error.busy", "warning", "none"],
  ["conversation_busy", "chat.error.conversation_busy", "warning", "none"],
  [
    "unknown_conversation",
    "chat.error.unknown_conversation",
    "informative",
    "newChat",
  ],
  ["cut", "chat.error.cut", "critical", "retry"],
  ["network", "error.network", "critical", "retry"],
  ["offline", "error.offline", "critical", "retry"],
  ["HTTP_502", "chat.error.cut", "critical", "retry"],
  ["뭔가_새것", "error.unknown", "critical", "none"],
];

describe("failureView — 코드마다 문장 · 톤 · 동작", () => {
  for (const [code, key, tone, action] of TABLE) {
    it(`${code} → ${key} · ${tone} · ${action}`, () => {
      const v = failureView(code, opts);
      expect([v.key, v.tone, v.action]).toEqual([key, tone, action]);
      // 문장이 ko · en 에 다 있다(키 이름이 화면에 보이지 않게)
      expect((ko as Record<string, string>)[v.key]).toBeTruthy();
      expect((en as Record<string, string>)[v.key]).toBeTruthy();
    });
  }

  it("다시 묻기는 요금 안내가 든 문장과만 짝이다", () => {
    for (const [code] of TABLE) {
      const v = failureView(code, opts);
      if (v.action !== "retry") continue;
      const text = (ko as Record<string, string>)[v.key]!;
      // 보내지 못했다(연결 실패 · 오프라인) — 요금이 들지 않았다
      if (v.key === "error.network" || v.key === "error.offline") continue;
      expect(text).toContain("요금");
    }
  });

  it("하루 상한 문장은 $ 금액과 풀리는 시각을 넣는다", () => {
    expect(failureView("daily_cost", opts).values).toEqual({
      amount: "$0.30",
      time: "오전 9:00",
    });
  });

  it("묻기 전 거절은 셋 · 닫힌 대화는 ASSIST_013 · conversation_full", () => {
    expect([...REQUEUE_CODES].sort()).toEqual(
      ["ASSIST_003", "ASSIST_012", "key_missing"].sort(),
    );
    expect(CLOSED_CODES.has("ASSIST_013")).toBe(true);
    expect(CLOSED_CODES.has("conversation_full")).toBe(true);
  });

  it("닫힌 대화 문구 — 20턴 이상이면 turns, 아니면 other", () => {
    expect(closedKey(20)).toBe("chat.closed.turns");
    expect(closedKey(25)).toBe("chat.closed.turns");
    expect(closedKey(19)).toBe("chat.closed.other");
  });

  it("풀리는 시각은 다음 UTC 자정을 이 기기 시각으로", () => {
    const now = new Date("2026-12-01T05:00:00Z");
    const text = resetTimeText("en", now);
    const local = new Date("2026-12-02T00:00:00Z");
    expect(text).toContain(String(local.getMinutes()).padStart(2, "0"));
  });
});
