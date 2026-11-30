// 동의 · 키 등록 시각은 오프셋 없는 [UTC] — 로컬(KST)로 옮겨 그린다
import { describe, expect, it } from "vitest";
import { formatAssistantStamp } from "./stamp";

describe("formatAssistantStamp", () => {
  it("올해는 날짜 + 시각, 못 읽으면 빈 글", () => {
    const now = new Date("2026-12-01T00:00:00Z");
    const s = formatAssistantStamp("2026-11-30T05:02:00", now);
    // 시험 환경의 시간대와 무관하게 — UTC 로 읽었는지만 본다(같은 순간의 로컬 시각이 들어 있다)
    const local = new Date("2026-11-30T05:02:00Z");
    expect(s).toContain(String(local.getDate()));
    expect(s).toContain(String(local.getMinutes()).padStart(2, "0"));
    expect(formatAssistantStamp(null, now)).toBe("");
    expect(formatAssistantStamp("2026-11-30", now)).toBe("");
  });
  it("다른 해는 표준 날짜(시각 없음)", () => {
    const now = new Date("2027-03-01T00:00:00Z");
    const s = formatAssistantStamp("2026-06-15T05:02:00", now);
    expect(s).toContain("2026");
  });
});
