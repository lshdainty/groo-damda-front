/**
 * 원문 한 벌({@link withReadableText}) 사용처 고정 — 소스를 훑어 부르는 자리를 센다.
 *
 * 보이는 글을 aria-hidden 으로 숨기고 sr-only 원문을 따로 두는 방법은, 두 쪽 원자 상자가 붙어 이름에 경계 띄어쓰기가 끼는
 * 자리에만 쓴다(디자인시스템 결정 — 3번). 허용은 둘뿐이다:
 *   - 쉼표가 든 숫자 구간 — `src/shared/ds/i18n.ts` 의 `wordParts`(withCommaBreaks · withJoiners 가 거치는 길)
 *   - 날짜 구간 — `src/shared/ds/i18n.ts` 의 `DateRangeText`(일정 상세 · 일정 줄 · 카드 이용 기간 · 주간 보고 머리 · 설명 문장 · 빠른 추가가 쓰는
 *     ds 부품 — 디자인시스템 판정으로 일정 상세에서 ds 로 옮겼다)
 * 다른 곳에서 부르면 보이는 글과 읽는 글이 따로 놀 수 있는 자리가 늘어난다 — 이 시험이 실패한다. 늘리려면 디자인시스템에 먼저 묻는다.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ALLOWED = [
  "src/shared/ds/i18n.ts › wordParts",
  "src/shared/ds/i18n.ts › DateRangeText",
];

/** src 아래 제품 소스(.ts · .tsx, 시험 · 견본 제외) */
const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return e.name === "locales" ? [] : sources(path);
    return /\.tsx?$/.test(e.name) && !/\.(test|demo)\.tsx?$/.test(e.name)
      ? [path]
      : [];
  });

/** 줄이 든 맨 바깥 함수 이름 — 그 줄 위에서 가장 가까운, 들여쓰기 없는 `const 이름` · `function 이름` */
const enclosing = (lines: string[], at: number): string => {
  for (let i = at; i >= 0; i--) {
    const m = /^(?:export\s+)?(?:const|function)\s+(\w+)/.exec(lines[i]!);
    if (m) return m[1]!;
  }
  return "(파일 맨 위)";
};

/** withReadableText 를 부르는 자리 — "파일 › 함수" (주석 · 정의 줄은 뺀다) */
const callSites = (): string[] =>
  sources("src").flatMap((file) => {
    const lines = readFileSync(file, "utf-8").split("\n");
    return lines.flatMap((line, i) => {
      const code = line.replace(/\/\/.*$/, "");
      if (/^\s*\*/.test(code) || !/\bwithReadableText\s*\(/.test(code))
        return [];
      if (/(?:const|function)\s+withReadableText\b/.test(code)) return [];
      return [`${file} › ${enclosing(lines, i)}`];
    });
  });

describe("원문 한 벌(withReadableText) 사용처 — 쉼표 구간 함수 · DateRangeText 둘뿐", () => {
  it("허용한 두 자리 밖에서 부르지 않는다", () => {
    const outside = callSites().filter((s) => !ALLOWED.includes(s));
    expect(outside).toEqual([]);
  });

  it("허용한 두 자리는 실제로 쓴다(훑기가 헛돌지 않는다)", () => {
    expect([...new Set(callSites())].sort()).toEqual([...ALLOWED].sort());
  });
});
