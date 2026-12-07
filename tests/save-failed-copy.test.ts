import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * 같은 뜻의 실패 글은 화면마다 같은 글이다(QA 2026-12-06 — 거래 "Couldn't save." · 메모 "Could not save.").
 *
 * - 폼 저장 실패 Callout 의 표준은 거래 추가(expense:addTx.saveFailed)다 — ko · en 둘 다 그 글 그대로.
 * - 저장 · 삭제 실패 en 은 "Couldn't …" 꼴이다("Could not" 은 쓰지 않는다). 꼬리는 "Please try again in a moment."
 *   ("… later." 꼬리와 섞지 않는다), ko 꼬리는 "잠시 뒤 다시 시도해주세요."(레포에서 더 많이 쓰는 쪽 — "잠시 뒤에" 아님).
 *   대상(the event · the notification settings …)을 밝히는 글은 대상을 남기고 꼴만 맞춘다(사용자 결정 2026-12-07).
 * - 망 오류는 두 갈래 — 기기가 오프라인이면 "인터넷에 연결돼 있지 않아요. 연결을 확인하고 다시 시도해주세요.", 온라인인데 연결만 못 했으면
 *   "서버에 연결하지 못했어요. 잠시 뒤 다시 시도해주세요."(사용자 결정 2026-12-07). 가져오기 분석과 담다 챗봇이 같은 글이다.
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

/** 이 시험이 보는 글에는 쉼표가 없다 — 쉼표 · 따옴표가 든 줄은 단순 분리가 어긋나 건너뛴다 */
const SAVE_DELETE = /(저장|삭제)하지 못했어요/;
const plainRows = [...rows.entries()].filter(
  ([, r]) => !r.ko.includes('"') && !r.en.includes('"'),
);

describe("저장 · 삭제 실패 글 — 꼴 하나(사용자 결정 2026-12-07)", () => {
  const standard = row("expense:addTx.saveFailed");

  it.each([
    "calendar:shareSection.saveFailed",
    "calendar:shareSection.createFailed",
    "calendar:labelsSection.saveFailed",
    "memo:tags.saveFailed",
    "todo:tags.saveFailed",
    "recurring:saveFailed",
    "expense:preset.saveFailed",
  ])("%s — 대상 없는 저장 실패는 표준 글 그대로", (id) => {
    expect(row(id)).toEqual(standard);
  });

  it("저장 · 삭제 실패 en 에 'Could not' 이 없다 — 'Couldn't …' 꼴", () => {
    const bad = plainRows
      .filter(([, r]) => SAVE_DELETE.test(r.ko))
      .filter(([, r]) => /Could not/.test(r.en))
      .map(([id]) => id);
    expect(bad).toEqual([]);
  });

  it("꼬리가 붙은 저장 · 삭제 실패는 ko '잠시 뒤 다시 시도해주세요.' · en 'Please try again in a moment.'", () => {
    const bad = plainRows
      .filter(([, r]) => SAVE_DELETE.test(r.ko) && r.ko.includes("다시 시도"))
      .filter(
        ([, r]) =>
          !r.ko.endsWith(" 잠시 뒤 다시 시도해주세요.") ||
          !r.en.endsWith(" Please try again in a moment."),
      )
      .map(([id]) => id);
    expect(bad).toEqual([]);
  });

  it("대상을 밝히는 글은 대상을 남기고 꼴만 맞춘다", () => {
    expect(row("calendar:form.saveFailed")).toEqual({
      ko: "일정을 저장하지 못했어요. 잠시 뒤 다시 시도해주세요.",
      en: "Couldn't save the event. Please try again in a moment.",
    });
    expect(row("calendar:deleteConfirm.failed").en).toBe(
      "Couldn't delete the event. Please try again in a moment.",
    );
    expect(row("notification:settingsSaveFailed").en).toBe(
      "Couldn't save the notification settings. Please try again in a moment.",
    );
    expect(row("notification:deleteFailed").en).toBe(
      "Couldn't delete the notification.",
    );
  });
});

describe("망 오류 글 — 오프라인 · 연결 실패 두 갈래(사용자 결정 2026-12-07)", () => {
  // 할 일을 붙인다 — "연결을 확인하고 다시 시도"(디자인시스템 요청 2026-12-07)
  const OFFLINE = {
    ko: "인터넷에 연결돼 있지 않아요. 연결을 확인하고 다시 시도해주세요.",
    en: "You're offline. Check your connection and try again.",
  };
  const CONNECT = {
    ko: "서버에 연결하지 못했어요. 잠시 뒤 다시 시도해주세요.",
    en: "Couldn't connect to the server. Please try again in a moment.",
  };

  it("기기가 오프라인 — 가져오기 분석 · 담다 챗봇이 같은 글", () => {
    expect(row("export:import.analyzeOffline")).toEqual(OFFLINE);
    expect(row("assistant:error.offline")).toEqual(OFFLINE);
  });

  it("온라인인데 연결 실패 — 가져오기 분석 · 담다 챗봇이 같은 글", () => {
    expect(row("export:import.analyzeNetwork")).toEqual(CONNECT);
    expect(row("assistant:error.network")).toEqual(CONNECT);
  });
});

describe("불러오기 실패 글 — 'Couldn't load …' 꼴(QA 2026-12-07 — 더치페이 'Could not load Dutch Pay')", () => {
  it("불러오기 실패 en 에 'Could not' 이 없다", () => {
    const loads = plainRows.filter(([, r]) =>
      r.ko.includes("불러오지 못했어요"),
    );
    expect(loads.length).toBeGreaterThan(50);
    const bad = loads
      .filter(([, r]) => /Could not/.test(r.en))
      .map(([id]) => id);
    expect(bad).toEqual([]);
  });

  it("더치페이 불러오기 실패 제목은 가계부와 같은 꼴", () => {
    expect(row("dutchPay:loadFailed").en).toBe("Couldn't load Dutch Pay");
    expect(row("expense:txm.loadFailed").en).toMatch(/^Couldn't load /);
  });
});

describe("가져오기 분석 실패 글", () => {
  it("파일 형식 오류는 지금 글 그대로", () => {
    expect(row("export:import.analyzeFailed")).toEqual({
      ko: "파일을 읽지 못했어요.",
      en: "Couldn't read the file.",
    });
  });
});
