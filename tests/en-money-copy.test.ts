// 문장 속 돈 — 영어 문구에 "won" 을 붙이지 않고 ₩ 를 앞에 쓴다(International Design "돈", groo-design #252). 한국어는 그대로.
// 예전엔 "Amount can be up to 10 billion won." · "{{extra}} won extra" 처럼 영어에서만 화폐 이름을 글로 붙였다.
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { amountLimitText } from "@/shared/lib/groo/use-amount-limit";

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
const en = (ns: string, key: string) =>
  rows.find((r) => r[0] === ns && r[1] === key)?.[3];

describe("영어 문구의 돈 — won 0 · ₩ 앞", () => {
  it('영어 값에 단위 낱말 "won" 이 없다(won\'t 는 낱말이 다르다 · 화폐 이름 "South Korean won" 은 설정의 통화 목록이라 남긴다)', () => {
    const hits = rows
      .filter((r) => !(r[0] === "settings" && r[1] === "currency.KRW"))
      .filter((r) => /\bwon\b(?!')/.test(r[3] ?? ""))
      .map((r) => `${r[0]}.${r[1]}: ${r[3]}`);
    expect(hits).toEqual([]);
  });

  it("상한 · 더치페이 나머지 · 환율 힌트는 ₩ 를 앞에, 줄이지 않는다", () => {
    expect(en("common", "amountTooLarge")).toBe(
      "Amount can be up to ₩10,000,000,000.",
    );
    expect(en("expense", "addTx.amountTooLarge")).toBe(
      "Amount can be up to ₩10,000,000,000.",
    );
    expect(en("asset", "savingGoal.errAmountTooLarge")).toBe(
      "Target amount can be up to ₩10,000,000,000.",
    );
    // 더치페이 나머지는 값에 ₩ 를 담아 넘긴다(wonText → "₩1") — 가리면 값째 점만 남게(단위도 함께 가림, groo-design 6027446)
    expect(en("dutchPay", "perPersonRest")).toContain("· {{extra}} extra");
    expect(en("dutchPay", "peopleSummaryRest_one")).toContain(
      "· {{extra}} extra",
    );
    expect(en("dutchPay", "peopleSummaryRest_other")).toContain(
      "· {{extra}} extra",
    );
    expect(en("expense", "addTx.fxHint")).toBe(
      "{{original}} × {{rate}} = ₩{{krw}}",
    );
  });

  it("코드가 만드는 상한 글도 — 영어 ₩100,000,000,000 · 한국어 1,000억원 그대로", () => {
    expect(amountLimitText(100_000_000_000, true)).toBe("₩100,000,000,000");
    expect(amountLimitText(100_000_000_000, false)).toBe("1,000억원");
  });
});

// 한국어 글이 "{{값}}원" 으로 단위를 들고 영어 글은 단위가 없는 자리 — 영어는 코드가 값에 ₩ 를 담아 넘겨야 한다
// (`${wonPrefix()}${KRW(n)}` · money). 숫자만 넘기면 영어에서 "About 1,833 per month" 처럼 ₩ 가 빠진다(할부 안내 결함).
// 각 키의 t(…) 호출을 소스에서 찾아 그 값 자리에 wonPrefix · money · won 이 있는지 본다.
const SRC = path.join(__dirname, "../src");
const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory())
      return name === "locales" ? [] : sourceFiles(full);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
  });

/** `"key"` 뒤 t 호출의 인자 글(닫는 괄호까지) */
const callArgs = (text: string, at: number): string => {
  let depth = 1;
  let i = at;
  while (i < text.length && depth > 0) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") depth--;
    i++;
  }
  return text.slice(at, i);
};

/** 인자 글에서 `name: …` 값 — 다음 최상위 쉼표까지 */
const argValue = (args: string, name: string): string | null => {
  const m = new RegExp(`\\b${name}\\s*:`).exec(args);
  if (!m) return null;
  let depth = 0;
  let i = m.index + m[0].length;
  const start = i;
  for (; i < args.length; i++) {
    const c = args[i]!;
    if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) {
      if (depth === 0) break;
      depth--;
    } else if (c === "," && depth === 0) break;
  }
  return args.slice(start, i);
};

describe("영어 문장 속 원화 값 — 글에 단위가 없으면 값이 ₩ 를 든다", () => {
  const moneyKeys = rows.flatMap(([ns, key, ko, enValue]) =>
    [...(ko ?? "").matchAll(/\{\{(\w+)\}\}\s*원/g)]
      .map((m) => m[1]!)
      .filter((v) => !(enValue ?? "").includes(`₩{{${v}}}`))
      .map((v) => ({ ns: ns!, key: key!, v })),
  );
  const files = sourceFiles(SRC).map((f) => ({
    f: path.relative(SRC, f),
    text: readFileSync(f, "utf8"),
  }));

  it("대상 키가 있다(검사가 비지 않는다) — 할부 안내 포함", () => {
    expect(moneyKeys.map((k) => `${k.ns}:${k.key}`)).toContain(
      "expense:addTx.installmentHint",
    );
  });

  it("그 키를 부르는 t(…) 의 값 자리는 wonPrefix · money · won 으로 ₩ 를 담는다", () => {
    const bad: string[] = [];
    let seen = 0;
    for (const { key, v } of moneyKeys) {
      for (const { f, text } of files) {
        for (const m of text.matchAll(
          new RegExp(`"${key.replace(/\./g, "\\.")}"`, "g"),
        )) {
          const args = callArgs(text, m.index + m[0].length);
          const value = argValue(args, v);
          if (value == null) continue;
          seen++;
          if (!/wonPrefix\(\)|\bmoney\(|\bwon\(|wonPre\(\)/.test(value))
            bad.push(`${f} ${key} ${v}: ${value.trim()}`);
        }
      }
    }
    expect(seen).toBeGreaterThan(0);
    expect(bad).toEqual([]);
  });
});
