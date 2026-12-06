import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * 같은 뜻의 실패 글은 화면마다 같은 글이다(QA 2026-12-06 — 거래 "Couldn't save." · 메모 "Could not save.").
 *
 * - 폼 저장 실패 Callout 의 표준은 거래 추가(expense:addTx.saveFailed)다 — ko · en 둘 다 그 글 그대로.
 * - 가져오기 분석의 망 오류 글은 새로 짓지 않고 레포의 망 오류 글(assistant:error.network)을 그대로 쓴다.
 */
const rows = new Map<string, { ko: string; en: string }>();
for (const line of readFileSync("i18n/translations.csv", "utf-8").split("\n")) {
  // 이 시험이 보는 글에는 쉼표 · 따옴표가 없다 — 단순 분리로 충분하다
  const [ns, key, ko, en] = line.split(",");
  if (ns && key) rows.set(`${ns}:${key}`, { ko: ko ?? "", en: en ?? "" });
}
const row = (id: string) => {
  const r = rows.get(id);
  if (!r) throw new Error(`CSV 에 ${id} 가 없다`);
  return r;
};

describe("저장 실패 글 — 웹 Callout 표준", () => {
  const standard = row("expense:addTx.saveFailed");

  it("표준은 거래 저장 실패 글이다", () => {
    expect(standard).toEqual({
      ko: "저장하지 못했어요. 잠시 뒤 다시 시도해주세요.",
      en: "Couldn't save. Please try again in a moment.",
    });
  });

  it("메모 저장 실패도 같은 글 — ko · en", () => {
    expect(row("memo:saveFailed")).toEqual(standard);
  });
});

describe("가져오기 분석 실패 글", () => {
  it("망 오류는 레포의 망 오류 글 그대로 — 파일 탓으로 읽히지 않는다", () => {
    expect(row("export:import.analyzeNetwork")).toEqual(
      row("assistant:error.network"),
    );
  });

  it("파일 형식 오류는 지금 글 그대로", () => {
    expect(row("export:import.analyzeFailed")).toEqual({
      ko: "파일을 읽지 못했어요.",
      en: "Couldn't read the file.",
    });
  });
});
