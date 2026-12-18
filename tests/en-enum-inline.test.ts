// 영어 문장 안에 끼워 넣는 enum 이름의 대소문자 — groo-design Writing(#299 규칙 A, 사용자 결정).
// "{동사} {이름}" 꼴의 제목 · 문장에 이름이 들어가면 그 이름이 무엇인지로 대소문자를 정한다.
//   - 일반명사(자산 유형 · 하위 종류 · 거래 유형 · 결제수단 · 입력 칸 이름 같은 닫힌 이름)는 문장 안이라 소문자로 시작한다 —
//     끼워 넣을 때 `lowerFirst`(src/shared/ds/i18n.ts)로 첫 글자만 내린다("Add checking" · "Edit installment savings").
//   - 약어 · 고유명사("CMA" · "USD cash")는 lowerFirst 가 그대로 둔다(첫 두 글자가 대문자).
//   - 화면 이름("Go to Accounts & cards")은 메뉴 표기 그대로, 사용자가 적은 이름은 적은 그대로 — 번역 글이 아니라 이 시험 밖이다.
//   - 문장 첫머리 자리는 대문자 그대로. ko 는 대소문자가 없어 바뀌지 않는다.
// 앱 test/l10n/en_enum_inline_test.dart 와 같은 방식(키 · 호출부 분석)이다 — 한쪽을 바꾸면 다른 쪽도 같이 바꾼다.
//
// 어떻게 재나 — 번역 글은 늘 닫힌 이름이다(사용자가 적은 글은 번역을 거치지 않는다). 그래서
//   (1) 번역 호출 `t("키", { 변수: 값 })` 에서 en 글의 `{{변수}}` 가 낱말 바로 뒤(문장 가운데)에 오고,
//   (2) 그 값이 번역 호출(또는 같은 파일의 상수 · 함수를 거친 번역 호출)인데 en 글이 대문자로 시작하면
// lowerFirst 로 싸지 않은 자리를 실패로 낸다. 키를 글로 줄 수 없는 번역(`t(KIND_LABEL_KEY[kind])`)은 en 을 알 수 없어
// 대문자로 본다 — lowerFirst 로 싸야 한다. `${t("preview")} ${t(이름)}` 처럼 띄어쓰기 하나로 잇는 자리도 같다.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { lowerFirst } from "@/shared/ds/i18n";
import { i18n } from "@/shared/i18n/config";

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

/** ns → 키 → en. 복수형(`_one` · `_other`)은 뿌리 키로도 넣는다 */
const EN = new Map<string, Map<string, string[]>>();
for (const line of readFileSync(
  path.join(__dirname, "../i18n/translations.csv"),
  "utf8",
)
  .split("\n")
  .slice(1)) {
  const [ns, key, , en] = parse(line);
  if (!ns || !key || en === undefined) continue;
  const byKey = EN.get(ns) ?? new Map<string, string[]>();
  EN.set(ns, byKey);
  for (const k of [key, key.replace(/_(zero|one|two|few|many|other)$/, "")])
    byKey.set(k, [...(byKey.get(k) ?? []), en.trim()]);
}

/**
 * 번역 글이지만 대문자 그대로 끼워 넣는 이름 — 키 → 까닭.
 * - 화면 이름: 메뉴 표기 그대로(규칙 A) — 메뉴 · 전체 화면 · 설정 목록 이름 키
 * - 요일: 영어 고유명사("Every week on Mon")
 * - 이름 대신 목록에 보이는 이름: 사용자가 이름을 안 적었거나 알 수 없을 때 그 자리에 보이는 글 — 사용자가 적은 이름과 같은 자리라
 *   목록에 보이는 그대로 부른다("More for Untitled" · "Log out of Unknown device?" · "Edit Category #12 budget")
 * - 단추 이름: 화면에 보이는 단추 글 그대로 가리킨다("Create your first tag with Add tag.")
 */
const KEEP: { ns?: string; key: RegExp; why: string }[] = [
  { ns: "layout", key: /./, why: "화면 이름" },
  { ns: "more", key: /^item\./, why: "화면 이름" },
  { key: /^dow\./, why: "요일 — 고유명사" },
  { key: /^untitled$/, why: "이름 대신 목록에 보이는 이름" },
  {
    ns: "settings",
    key: /^devices\.unknown$/,
    why: "이름 대신 목록에 보이는 이름",
  },
  {
    ns: "budget",
    key: /^manager\.categoryFallback$/,
    why: "이름 대신 목록에 보이는 이름",
  },
  { key: /^tags\.new$/, why: "단추 이름" },
];
const isKeptKey = (ns: string, key: string) =>
  KEEP.some((k) => (!k.ns || k.ns === ns) && k.key.test(key));

/** en 글에서 문장 가운데(낱말 · 다른 변수 바로 뒤)에 오는 변수 이름 */
const inlineVars = (en: string): Set<string> => {
  const out = new Set<string>();
  for (const m of en.matchAll(/\{\{(\w+)\}\}/g)) {
    const before = en
      .slice(0, m.index)
      .replace(/<[^>]*>/g, "")
      .trimEnd();
    if (/([A-Za-z]|\}\})$/.test(before)) out.add(m[1]!);
  }
  return out;
};

// ─── 소스 훑기 ─────────────────────────────────────────────

const ROOT = path.join(__dirname, "..");
const files: string[] = [];
const walk = (dir: string) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== "locales") walk(p);
    } else if (/\.(ts|tsx)$/.test(e.name) && !/\.(test|demo)\./.test(e.name))
      files.push(p);
  }
};
walk(path.join(ROOT, "src"));

/** 여는 괄호 · 따옴표 위치에서 닫는 짝 다음 위치 — 글 · 템플릿 · 주석 안의 괄호는 세지 않는다 */
const skipBalanced = (src: string, start: number): number => {
  const close: Record<string, string> = { "(": ")", "{": "}", "[": "]" };
  const stack: string[] = [];
  let i = start;
  while (i < src.length) {
    const c = src[i]!;
    if (c === '"' || c === "'") {
      i++;
      while (i < src.length && src[i] !== c) i += src[i] === "\\" ? 2 : 1;
      if (!stack.length) return i + 1;
    } else if (c === "`") {
      i++;
      while (i < src.length && src[i] !== "`") {
        if (src[i] === "\\") i += 2;
        else if (src[i] === "$" && src[i + 1] === "{")
          i = skipBalanced(src, i + 1);
        else i++;
      }
      if (!stack.length) return i + 1;
    } else if (c === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") i++;
    } else if (c === "/" && src[i + 1] === "*") {
      i = src.indexOf("*/", i + 2) + 1;
    } else if (close[c]) stack.push(close[c]);
    else if (c === stack[stack.length - 1]) {
      stack.pop();
      if (stack.length === 0) return i + 1;
    }
    i++;
  }
  return i;
};

/** 깊이 0 의 쉼표로 가른다 */
const splitTop = (body: string): string[] => {
  const out: string[] = [];
  let i = 0;
  let from = 0;
  while (i < body.length) {
    const c = body[i]!;
    if ("([{\"'`".includes(c)) {
      i = skipBalanced(body, i);
      continue;
    }
    if (c === ",") {
      out.push(body.slice(from, i));
      from = i + 1;
    }
    i++;
  }
  out.push(body.slice(from));
  return out.map((s) => s.trim()).filter(Boolean);
};

type FileCtx = { src: string; rel: string; nsOf: Map<string, string[]> };

/** 이 파일의 번역 함수 이름 → 그 이름공간들 */
const translators = (src: string): Map<string, string[]> => {
  const m = new Map<string, string[]>();
  const add = (name: string, ns: string[]) =>
    m.set(name, [...new Set([...(m.get(name) ?? []), ...ns])]);
  for (const x of src.matchAll(
    /const \{ t(?:: (\w+))? \} = useTranslation\(\s*(?:\[?\s*"(\w+)")?/g,
  ))
    add(x[1] ?? "t", x[2] ? [x[2]] : []);
  for (const x of src.matchAll(/const (\w+) = useDsText\(\)/g))
    add(x[1]!, ["ds"]);
  add("dsText", ["ds"]);
  add("dsT", ["ds"]);
  // 함수 인자로 받은 t(이름공간 모름) — 아무 이름공간에서 찾는다
  if (!m.has("t")) add("t", []);
  return m;
};

const enOf = (
  nsList: string[],
  key: string,
): { ns: string; key: string; en: string[] }[] => {
  const [prefNs, bare] = key.includes(":")
    ? key.split(":", 2)
    : [undefined, key];
  const spaces = prefNs ? [prefNs] : nsList.length ? nsList : [...EN.keys()];
  const out: { ns: string; key: string; en: string[] }[] = [];
  for (const ns of spaces) {
    const en = EN.get(ns)?.get(bare!);
    if (en) out.push({ ns, key: bare!, en });
  }
  // 그 이름공간에 없으면(다른 이름공간 키를 ns 옵션으로 부르는 자리) 모든 이름공간
  if (!out.length && !prefNs && nsList.length) return enOf([], key);
  return out;
};

/** 템플릿 키(`fixed.total.${kind}`) → 맞는 키들 */
const enOfPattern = (nsList: string[], tpl: string) => {
  const re = new RegExp(
    `^${tpl
      .split(/\$\{[^}]*\}/)
      .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("[^.]+")}$`,
  );
  const spaces = nsList.length ? nsList : [...EN.keys()];
  const out: { ns: string; key: string; en: string[] }[] = [];
  for (const ns of spaces)
    for (const [key, en] of EN.get(ns) ?? [])
      if (re.test(key)) out.push({ ns, key, en });
  return out;
};

type Call = { name: string; at: number; keyArg: string; opts?: string };

/** 번역 호출을 찾는다 — 이름(t · te · dsT …)과 첫 인자(키), 둘째 인자가 객체 글이면 그 글 */
const callsIn = (text: string, names: Map<string, string[]>): Call[] => {
  const out: Call[] = [];
  for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\(/g)) {
    const name = m[1]!;
    if (!names.has(name)) continue;
    const open = m.index! + name.length;
    const end = skipBalanced(text, open);
    const args = splitTop(text.slice(open + 1, end - 1));
    if (!args.length) continue;
    const opts = args[1]?.startsWith("{") ? args[1].slice(1, -1) : undefined;
    out.push({ name, at: m.index!, keyArg: args[0]!, opts });
  }
  return out;
};

/** `const 이름 = …` 의 초기값 글(같은 파일) */
const constInit = (src: string, ident: string): string[] => {
  const out: string[] = [];
  for (const m of src.matchAll(
    new RegExp(`(?:const|let) ${ident}\\s*(?::[^=]+)?=`, "g"),
  )) {
    let i = m.index! + m[0].length;
    const from = i;
    // 문장 끝(깊이 0 의 ; 또는 빈 줄 앞 줄바꿈)까지
    while (i < src.length) {
      const c = src[i]!;
      if ("([{\"'`".includes(c)) {
        i = skipBalanced(src, i);
        continue;
      }
      if (c === ";") break;
      if (
        c === "\n" &&
        /^\s*(const|let|return|export|function|\})/.test(src.slice(i + 1))
      )
        break;
      i++;
    }
    out.push(src.slice(from, i));
  }
  return out;
};

/**
 * 값 글이 대문자로 시작하는 닫힌 이름(번역 글)을 낼 수 있으면 그 까닭을 돌려준다. lowerFirst 로 쌌으면 null.
 * 같은 파일의 상수 · 함수(`kindName` · `fxLabel(code)`)는 두 단계까지 따라간다.
 */
const capitalizedSource = (
  ctx: FileCtx,
  expr: string,
  depth = 0,
): string | null => {
  const e = expr.trim();
  if (/^lowerFirst\(/.test(e)) return null;
  for (const c of callsIn(e, ctx.nsOf)) {
    const ns = ctx.nsOf.get(c.name) ?? [];
    const lit = /^(["'])([^"']+)\1$/.exec(c.keyArg);
    const tpl = /^`([^`]+)`$/.exec(c.keyArg);
    const hits = lit
      ? enOf(ns, lit[2]!)
      : tpl
        ? enOfPattern(ns, tpl[1]!)
        : // 키를 글로 줄 수 없는 번역 — 키 표(KIND_LABEL_KEY[kind] …)에서 고른 닫힌 이름이다. 아래 리터럴 키도 함께 본다
          [
            ...[...c.keyArg.matchAll(/(["'])([\w.:]+)\1/g)].flatMap((k) =>
              enOf(ns, k[2]!),
            ),
            { ns: "?", key: c.keyArg, en: ["?"] },
          ];
    for (const h of hits) {
      if (isKeptKey(h.ns, h.key)) continue;
      const cap = h.en.find((v) => v === "?" || lowerFirst(v) !== v);
      if (cap !== undefined) return `${c.name}(${c.keyArg}) → "${cap}"`;
    }
  }
  if (depth >= 2) return null;
  for (const m of e.matchAll(/(?<![\w$."'`])([A-Za-z_$][\w$]*)\b/g)) {
    const ident = m[1]!;
    if (ctx.nsOf.has(ident) || ident === "lowerFirst") continue;
    for (const init of constInit(ctx.src, ident)) {
      const why = capitalizedSource(ctx, init, depth + 1);
      if (why) return `${ident} = ${why}`;
    }
  }
  return null;
};

const lineOf = (src: string, at: number) => src.slice(0, at).split("\n").length;

/** 문장 가운데 자리에 대문자 닫힌 이름이 그대로 들어가는 곳 — "파일:줄 키#변수 ← 까닭" */
const violations = (): string[] => {
  const out: string[] = [];
  for (const file of files) {
    const src = readFileSync(file, "utf8");
    const ctx: FileCtx = {
      src,
      rel: path.relative(ROOT, file),
      nsOf: translators(src),
    };
    for (const call of callsIn(src, ctx.nsOf)) {
      if (!call.opts) continue;
      const lit = /^(["'])([^"']+)\1$/.exec(call.keyArg);
      if (!lit) continue;
      const nsOpt = /\bns:\s*"(\w+)"/.exec(call.opts)?.[1];
      const ns = nsOpt ? [nsOpt] : (ctx.nsOf.get(call.name) ?? []);
      const vars = new Set<string>();
      for (const h of enOf(ns, lit[2]!))
        for (const en of h.en) for (const v of inlineVars(en)) vars.add(v);
      if (!vars.size) continue;
      for (const prop of splitTop(call.opts)) {
        const m = /^([A-Za-z_$][\w$]*)\s*(?::\s*([\s\S]+))?$/.exec(prop);
        if (!m || !vars.has(m[1]!)) continue;
        const why = capitalizedSource(ctx, m[2] ?? m[1]!);
        if (why)
          out.push(
            `${ctx.rel}:${lineOf(src, call.at)} ${lit[2]}#${m[1]} ← ${why}`,
          );
      }
    }
    // 띄어쓰기 하나로 잇는 자리 — `${t("preview")} ${t(이름)}`
    for (const m of src.matchAll(/\$\{([^{}]*\([^{}]*\))\} \$\{/g)) {
      const second = skipBalanced(src, m.index! + m[0].length - 1);
      const expr = src.slice(m.index! + m[0].length, second - 1);
      if (!callsIn(m[1]!, ctx.nsOf).length) continue;
      const why = capitalizedSource(ctx, expr);
      if (why)
        out.push(
          `${ctx.rel}:${lineOf(src, m.index!)} \`\${…} \${…}\` ← ${why}`,
        );
    }
  }
  return out;
};

afterAll(async () => {
  await i18n.changeLanguage("ko");
});

describe("en 문장 안 enum 이름 — 첫 글자만 소문자(#299 규칙 A)", () => {
  it("lowerFirst — 첫 글자만 내리고, 약어 · 고유명사(첫 두 글자 대문자)와 ko 는 그대로", () => {
    expect(lowerFirst("Checking")).toBe("checking");
    expect(lowerFirst("Installment savings")).toBe("installment savings");
    expect(lowerFirst("Credit card")).toBe("credit card");
    expect(lowerFirst("CMA")).toBe("CMA");
    expect(lowerFirst("USD cash")).toBe("USD cash");
    expect(lowerFirst("입출금")).toBe("입출금");
    expect(lowerFirst("")).toBe("");
  });

  it("en 렌더 결과 — 폼 제목 · 확인창 · 입력 칸 안내 · 차트 이름", async () => {
    await i18n.changeLanguage("en");
    const t = i18n.t.bind(i18n);
    const kind = (k: string) => lowerFirst(t(k, { ns: "asset" }));
    expect(
      t("editDialog.titleAddKind", {
        ns: "asset",
        kind: kind("accountSub.checking"),
      }),
    ).toBe("Add checking");
    expect(
      t("editDialog.titleEditKind", {
        ns: "asset",
        kind: kind("accountSub.installmentSavings"),
      }),
    ).toBe("Edit installment savings");
    expect(
      t("editDialog.titleAddKind", {
        ns: "asset",
        kind: kind("assetType.creditcard"),
      }),
    ).toBe("Add credit card");
    expect(
      t("pickValue", {
        ns: "recurring",
        name: lowerFirst(t("category", { ns: "expense" })),
      }),
    ).toBe("Select category");
    expect(
      t("chart.fixedName", {
        ns: "stats",
        kind: lowerFirst(t("fixed.kind.expense", { ns: "stats" })),
      }),
    ).toBe("Monthly fixed and variable spending");
    // ko 는 그대로
    await i18n.changeLanguage("ko");
    expect(
      t("editDialog.titleAddKind", {
        ns: "asset",
        kind: kind("accountSub.checking"),
      }),
    ).toBe(t("editDialog.titleAddKind", { ns: "asset", kind: "입출금" }));
  });

  it("문장 가운데 변수 자리에 대문자 닫힌 이름(번역 글)을 lowerFirst 없이 넣는 곳이 없다", () => {
    expect(violations()).toEqual([]);
  });
});
