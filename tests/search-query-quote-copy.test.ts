import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * 검색어를 글 안에 인용할 때는 작은따옴표 '{검색어}' 다(result-section.md 96행 · 2026-12-04 판정).
 * 큰따옴표는 Alert Dialog 에서 대상 이름을 인용할 때만 쓴다("{이름}" 을 삭제할까요?) — 그쪽은 이 테스트가 보지 않는다.
 *
 * 아래 키는 사용자가 친 검색어를 넣는 글이다 — 새로 더하면 여기에 올린다.
 */
const SEARCH_QUERY_KEYS = [
  "ds:searchableList.emptyFor",
  "ds:iconPicker.emptyTitle",
  "asset:holdings.addManual",
  "assistant:entry.searchTx",
  "assistant:entry.askWith",
];

function parseLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (c === '"') {
      if (q && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else q = !q;
    } else if (c === "," && !q) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out;
}

const rows = new Map<string, { ko: string; en: string }>();
for (const line of readFileSync("i18n/translations.csv", "utf-8")
  .split("\n")
  .slice(1)) {
  if (!line) continue;
  const [ns, key, ko, en] = parseLine(line);
  rows.set(`${ns}:${key}`, { ko: ko ?? "", en: en ?? "" });
}

describe("검색어 인용은 작은따옴표", () => {
  for (const id of SEARCH_QUERY_KEYS) {
    it(`${id} — ko · en 모두 '{{…}}' 이고 큰따옴표가 없다`, () => {
      const row = rows.get(id);
      expect(row, `CSV 에 ${id} 가 없다`).toBeDefined();
      for (const text of [row!.ko, row!.en]) {
        expect(text).toMatch(/'\{\{\w+\}\}'/);
        expect(text).not.toContain('"');
      }
    });
  }

  it("종목 추가의 직접 추가 줄 — '{검색어}' 직접 추가 — 평가액 입력", () => {
    expect(rows.get("asset:holdings.addManual")).toEqual({
      ko: "'{{name}}' 직접 추가 — 평가액 입력",
      en: "Add '{{name}}' manually — enter value",
    });
  });
});
