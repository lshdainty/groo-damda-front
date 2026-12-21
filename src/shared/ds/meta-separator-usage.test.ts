/**
 * 메타 줄 구분 사용처 고정 — 소스를 훑어 손으로 " · " 를 잇는 자리를 찾는다.
 *
 * 메타 줄 구분은 앞 낱말 + NBSP + · + 공백(`META_SEPARATOR`) 하나로 잇는다 — "·" 가 새 줄 맨 앞에 오지 않는다(groo-design #325,
 * 사용자 결정 2026-12-21). 항목은 `joinMeta([...])` 로 잇고, 요소 사이에 끼울 때는 `{META_SEPARATOR}` 를 쓴다. Tag Group 의 구분 글자도
 * 같은 상수다. 코드에서 " · " 를 손으로 이으면(보통 띄어쓰기로 이은 "·") 줄 끝에서 "·" 가 다음 줄 맨 앞으로 넘어간다 — 이 시험이 실패한다.
 *
 * 잡는 꼴(주석 · 시험 · 견본 · 번역 JSON 은 뺀다):
 *   - 낱개 글 `" · "` · `' · '` · `` ` · ` ``(`.join(" · ")` · `{" · "}` 포함)
 *   - 틀 글 안에서 끼운 값에 붙은 " · " — `${a} · ${b}` · `${a} · ` · ` · ${b}`
 *   - JSX 글 안에서 식에 붙은 "·" — `{a} · {b}` · `{a} ·{" "}` · 줄 맨 앞 `· {b}`
 *   - 손으로 쓴 NBSP 구분 — `&nbsp;·` · `\u00a0·` · `·\u00a0`(이스케이프든 글자 그대로든)
 *   - 상수를 쪼개 짠 구분 — `META_SEPARATOR.trimEnd()` · `.slice(…)` 등. 요소로 그리는 구분은 ds `MetaSeparator` · `joinMetaNodes`
 *     하나다("\u00a0·" nowrap + 뒤 띄어쓰기 normal — 앞이 원자 상자일 때 WebKit 에서도 "·" 가 줄 끝에 남는 짜임, groo-design #326)
 * 문장 안 나열(글 안의 " · ", 예: 개발 경고 문장)은 대상이 아니다 — 끼운 값 · 식 경계에 붙은 것만 본다.
 *
 * 번역 원본(i18n/translations.csv)의 " · " 는 메타 줄 · 나열 가르지 않고 모두 NBSP 꼴이다(사용자 결정 2026-12-21, 디자인시스템
 * 경유 — 설명 자리의 낱말 나열은 메타 줄과 눈으로 구별되지 않는다). 보통 띄어쓰기 뒤에 "·" 가 오는 곳이 0 이어야 한다.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 손으로 쓴 구분을 둘 수 있는 자리 — "파일 › 까닭". 늘리려면 디자인시스템에 먼저 묻는다.
 *   - i18n.ts: 상수 정의와 ds 구분 조각(MetaSeparator) 그 자체
 */
const ALLOWED = ["src/shared/ds/i18n.ts"];

/** src 아래 제품 소스(.ts · .tsx, 시험 · 견본 · 번역 제외) */
const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return e.name === "locales" ? [] : sources(path);
    return /\.tsx?$/.test(e.name) && !/\.(test|demo)\.tsx?$/.test(e.name)
      ? [path]
      : [];
  });

const HAND_JOIN = [
  /(?<=[\s({[?:,=])(["'`]) · \1(?=[\s)}\],:;])/, // 낱개 글 " · "
  /\} · (?:\$\{|`)/, // 틀 글 ${a} · ${b} · ${a} · `
  /` · \$\{/, // 틀 글 ` · ${b}`
  /\} ·(?:\s*$|\{| \{)/, // JSX {a} · {b} · {a} ·{" "} · 줄 끝 {a} ·
  /^\s*· \{/, // JSX 줄 맨 앞 · {b}
  /&nbsp;·|\\u00a0·|·\\u00a0/i, // 손으로 쓴 NBSP 구분
  /\u00a0·|·\u00a0/, // 글자 그대로 쓴 NBSP 구분
  /META_SEPARATOR\s*\.\s*(?:trim\w*|slice|substring|split|replace\w*|at|charAt)\b/, // 상수를 쪼개 짠 구분
];

/** 손으로 이은 자리 — "파일:줄" (주석 줄은 뺀다) */
const handJoins = (): string[] =>
  sources("src").flatMap((file) => {
    const lines = readFileSync(file, "utf-8").split("\n");
    return lines.flatMap((line, i) => {
      if (/^\s*(?:\/\/|\*|\/\*|\{\/\*)/.test(line)) return [];
      const code = line.replace(/\s\/\/.*$/, "");
      return HAND_JOIN.some((re) => re.test(code)) ? [`${file}:${i + 1}`] : [];
    });
  });

describe('메타 줄 구분 — 손으로 " · " 를 잇지 않는다(joinMeta · META_SEPARATOR 하나)', () => {
  it("허용한 자리 밖에서 손으로 잇지 않는다", () => {
    const outside = handJoins().filter(
      (s) => !ALLOWED.some((f) => s.startsWith(`${f}:`)),
    );
    expect(outside).toEqual([]);
  });

  it("손으로 짠 요소 구분 꼴을 잡는다", () => {
    const caught = (line: string) => HAND_JOIN.some((re) => re.test(line));
    expect(
      caught('<span className="whitespace-nowrap">{"\\u00a0·"}</span>'),
    ).toBe(true);
    expect(caught('<span>{"\u00a0·"}</span>')).toBe(true);
    expect(caught("const head = META_SEPARATOR.trimEnd();")).toBe(true);
    expect(caught("META_SEPARATOR.slice(0, 2)")).toBe(true);
    expect(caught("{joinMetaNodes([lead, range])}")).toBe(false);
    expect(caught("{META_SEPARATOR}")).toBe(false);
  });

  it("허용한 자리는 실제로 걸린다(훑기가 헛돌지 않는다)", () => {
    const files = new Set(handJoins().map((s) => s.replace(/:\d+$/, "")));
    expect([...files].sort()).toEqual([...ALLOWED].sort());
  });
});

describe('번역 원본 — CSV 의 " · " 는 모두 NBSP 꼴', () => {
  it('보통 띄어쓰기 뒤에 "·" 가 오는 곳이 없다', () => {
    const rows = readFileSync("i18n/translations.csv", "utf-8")
      .split("\n")
      .flatMap((line, i) => (/ ·/.test(line) ? [`${i + 1}: ${line}`] : []));
    expect(rows).toEqual([]);
  });
});
