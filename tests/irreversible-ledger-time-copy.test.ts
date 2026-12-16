// 디자인시스템 판정(2026-12-16) 가드 — 앱(groo-damda-app test/l10n · test/shared/i29_tx_time_test.dart)도 같은 값을 지킨다.
// ③ 달력 칸 낭독 — ko 0건은 "일정 없음"(en "No events" 와 같은 뜻). 1건 이상은 그대로.
// ④ 삭제 확인창 — ko 가 "되돌릴 수 없어요" 를 말하면 en 도 같은 뜻의 문장을 말한다(규칙 ① — en 만 문장이 빠지지 않는다).
// ⑤ 가계부 목록 시각 — ko "18:05" 그대로, en 은 다른 en 시각처럼 "6:05 PM"(숫자와 PM 사이 U+00A0).
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { i18n } from "@/shared/i18n/config";
import { txTimeLabel } from "@/shared/lib/groo/ledger-format";

// namespace,key,ko,en — 쉼표가 든 값은 큰따옴표로 감싼다
const parse = (line: string): string[] => {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (c === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === "," && !quoted) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out;
};

const rows = readFileSync(
  path.join(__dirname, "../i18n/translations.csv"),
  "utf8",
)
  .split("\n")
  .slice(1)
  .filter((l) => l.trim())
  .map(parse);
const en = new Map(rows.map((r) => [`${r[0]}:${r[1]}`, r[3] ?? ""]));
const ko = new Map(rows.map((r) => [`${r[0]}:${r[1]}`, r[2] ?? ""]));

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

describe("③ 달력 칸 낭독 — ko 0건은 '일정 없음'", () => {
  it("빈 날은 따로 키 — ko '일정 없음' · en 'No events', 1건 이상은 수", () => {
    expect(ko.get("calendar:monthView.cellLabelEmpty")).toBe(
      "{{date}}, 일정 없음",
    );
    expect(en.get("calendar:monthView.cellLabelEmpty")).toBe(
      "{{date}}, No events",
    );
    expect(ko.get("calendar:monthView.cellLabel_other")).toBe(
      "{{date}}, 일정 {{count}}개",
    );
  });
});

describe("④ 삭제 확인창 — ko '되돌릴 수 없어요' 는 en 에도 있다", () => {
  const IRREVERSIBLE_KO = /(되돌릴|복구할|복원할|되살릴) 수 없/;
  const IRREVERSIBLE_EN =
    /can't be undone|cannot be undone|can't be restored|cannot be restored/i;

  it("ko 가 되돌릴 수 없다고 말하는 값은 en 도 말한다", () => {
    const missing = [...ko]
      .filter(([, v]) => IRREVERSIBLE_KO.test(v))
      .filter(([k]) => !IRREVERSIBLE_EN.test(en.get(k) ?? ""))
      .map(([k]) => `${k}: ${en.get(k)}`);
    expect(missing).toEqual([]);
  });

  it("계좌 삭제 확인창 — en 끝 문장 This can't be undone.", () => {
    expect(en.get("asset:deleteConfirm.messageDetail")).toBe(
      '"{{name}}" will be removed from the list. Linked transactions are kept. This can\'t be undone.',
    );
  });
});

describe("⑤ 가계부 목록 시각 — en 12시간", () => {
  it("en '6:05 PM'(숫자와 PM 사이 U+00A0) · 00:00 · 날짜만이면 없음", async () => {
    await i18n.changeLanguage("en");
    expect(txTimeLabel("2026-12-16T18:05:00")).toBe("6:05\u00a0PM");
    expect(txTimeLabel("2026-12-16T08:30:00")).toBe("8:30\u00a0AM");
    expect(txTimeLabel("2026-12-16T12:00:00")).toBe("12:00\u00a0PM");
    expect(txTimeLabel("2026-12-16T00:30:00")).toBe("12:30\u00a0AM");
    expect(txTimeLabel("2026-12-16T00:00:00")).toBeNull();
    expect(txTimeLabel("2026-12-16")).toBeNull();
  });

  it("ko 는 그대로 '18:05'", async () => {
    await i18n.changeLanguage("ko");
    expect(txTimeLabel("2026-12-16T18:05:00")).toBe("18:05");
    expect(txTimeLabel("2026-12-16T00:00:00")).toBeNull();
  });
});
