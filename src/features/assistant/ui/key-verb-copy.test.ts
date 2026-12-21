// 키 화면의 제목 · 제출 단추 · 저장 알림은 늘 같은 동사다(button.md 206 "라벨은 사용자가 할 행동").
// 키 없음은 넣기 · 키 있음은 바꾸기 — 두 경우 × ko · en 의 세 자리를 글 그대로 고정한다(앱 assistant_settings_section_test 와 같은 표).
// 어느 경우에 어느 키를 쓰는지는 AssistantSection.test.tsx 가 본다.
import { describe, expect, it } from "vitest";
import ko from "@/locales/ko/assistant.json";
import en from "@/locales/en/assistant.json";

// 생성된 사전은 "key.submitAdd" 처럼 점이 든 평평한 키다
const pick = (dict: Record<string, string>, key: string) => dict[key];

describe("키 화면 동사 — 제목 · 단추 · 알림", () => {
  it.each([
    ["ko", ko, "add", "Anthropic 키 넣기", "넣기", "키를 넣었어요."],
    ["en", en, "add", "Add Anthropic key", "Add", "Key added."],
    ["ko", ko, "replace", "Anthropic 키 바꾸기", "바꾸기", "키를 바꿨어요."],
    ["en", en, "replace", "Replace Anthropic key", "Replace", "Key replaced."],
  ] as const)(
    "%s · %s — 제목 %s",
    (_lang, dict, mode, title, submit, snack) => {
      const add = mode === "add";
      expect(pick(dict, add ? "key.dialogTitle" : "key.replaceTitle")).toBe(
        title,
      );
      expect(pick(dict, add ? "key.submitAdd" : "key.submitReplace")).toBe(
        submit,
      );
      expect(pick(dict, add ? "key.added" : "key.replaced")).toBe(snack);
    },
  );
});
