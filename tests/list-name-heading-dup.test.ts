// 목록 이름이 같은 글의 제목과 겹치지 않는다 — groo-design list.md ARIA(#303, 사용자 결정 "같은 이름을 두 번 읽지 않는다").
// 목록 바로 위에 같은 글을 읽는 제목(목록 머리말 · 카드 머리 · 시트 · 대화상자 제목 · 화면 제목)이 있으면 `List` 는 그 제목을
// `aria-labelledby` 로 잇고, 같은 글을 따로 `aria-label` 로 두지 않는다 — 두면 보조 기술이 제목을 읽고 목록에 들어서며 같은 이름을
// 한 번 더 읽는다. 하나 고르기 · 여럿 고르기(ListRadioGroup · ListCheckGroup)는 이름이 필수라 같은 제목을 labelledby 로 잇는다.
// 같은 글의 제목이 없는 목록만 aria-label 로 이름을 단다. 앱은 #723 에서 같은 규정(제목이 있으면 PList 에 이름을 달지 않음)을 했다.
//
// 어떻게 재나 — 같은 파일 안에서 목록의 `aria-label={식}` 과 글자 그대로 같은 식이 제목 자리에도 쓰이면 실패한다.
// 제목 자리: 표면 · 머리 부품의 `title={식}`(대화상자 · 시트 · 구역 머리 · 화면 머리 · 조건 고르기 표면), 머리말 요소의 자식
// `<CardTitle>{식}` · `<h2>{식}` · `<TopNavigationTitle>{식}` …, 화면 제목 `useScreenTitle(식)`.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.join(__dirname, "..");

/** `title` 이 그 표면 · 구역의 제목(머리말)인 부품 */
const TITLE_PROP_OWNERS = new Set([
  "ResponsiveDialogContent",
  "DialogContent",
  "BottomSheetContent",
  "BandHead",
  "ManagerHead",
  "PageHead",
  "ConditionPanel",
  "SectionHead",
]);

/** 자식 글이 제목(머리말)인 요소 */
const HEADING_ELEMENTS = new Set([
  "CardTitle",
  "TopNavigationTitle",
  "BandTitle",
  "SectionName",
  "ListHeader",
  "h1",
  "h2",
  "h3",
]);

/**
 * 같은 식이 다른 갈래에서 제목으로 쓰이지만 이 목록 위에는 그 제목이 없는 자리 — 파일 · 식 · 그 목록만의 속성 조각으로 고른다.
 * 까닭 없이 늘리지 않는다.
 */
const KEEP: { file: string; expr: string; attr: string; why: string }[] = [
  {
    file: "src/widgets/add-tx/ui/pick-bodies.tsx",
    expr: "top.categoryName",
    attr: "key={top.rowId}",
    why: "하위가 없는 대분류는 머리말 없이 한 줄 목록이다 — 머리말(ListHeader)은 하위가 있는 갈래에만 그린다",
  },
  {
    file: "src/widgets/add-tx/ui/split-parts.tsx",
    expr: "top.categoryName",
    attr: "key={top.rowId}",
    why: "pick-bodies 와 같다 — 하위 없는 대분류 한 줄 목록에는 머리말이 없다",
  },
];

const files: string[] = [];
const walk = (dir: string) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== "locales") walk(p);
    } else if (/\.tsx$/.test(e.name) && !/\.(test|demo)\./.test(e.name))
      files.push(p);
  }
};
walk(path.join(ROOT, "src"));

/** `{` 위치에서 짝 `}` 다음 위치(글 · 템플릿 안 괄호는 세지 않는다) */
const closeBrace = (src: string, open: number): number => {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i]!;
    if (c === '"' || c === "'" || c === "`") {
      i++;
      while (i < src.length && src[i] !== c) i += src[i] === "\\" ? 2 : 1;
    } else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return i + 1;
  }
  return src.length;
};

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

/** 이 자리 앞에서 가장 가까운 여는 태그 이름 */
const ownerTag = (src: string, at: number): string | undefined =>
  [...src.slice(0, at).matchAll(/<([A-Za-z][\w.]*)\b/g)].pop()?.[1];

/** 제목 자리에 쓰인 식들 */
const headingExprs = (src: string): Set<string> => {
  const out = new Set<string>();
  // 표면 · 머리 부품의 title={식}
  for (const m of src.matchAll(/\btitle=\{/g)) {
    const open = m.index! + m[0].length - 1;
    const tag = ownerTag(src, m.index!);
    if (tag && TITLE_PROP_OWNERS.has(tag))
      out.add(norm(src.slice(open + 1, closeBrace(src, open) - 1)));
  }
  // 머리말 요소의 자식 {식}
  for (const m of src.matchAll(/<([A-Za-z][\w.]*)\b[^<>]*>\s*\{/g)) {
    if (!HEADING_ELEMENTS.has(m[1]!)) continue;
    const open = m.index! + m[0].length - 1;
    out.add(norm(src.slice(open + 1, closeBrace(src, open) - 1)));
  }
  // 화면 제목
  for (const m of src.matchAll(/useScreenTitle\(([^;]*?)\);/g))
    out.add(norm(m[1]!));
  return out;
};

/** 같은 글의 제목이 있는데 aria-label 로 이름을 단 목록 — "파일:줄 <부품> 식" */
const violations = (): string[] => {
  const out: string[] = [];
  for (const file of files) {
    const src = readFileSync(file, "utf8");
    if (!/<(List|ListRadioGroup|ListCheckGroup|ul|ol)\b/.test(src)) continue;
    const heads = headingExprs(src);
    const rel = path.relative(ROOT, file);
    for (const m of src.matchAll(
      /<(List|ListRadioGroup|ListCheckGroup|ul|ol)\b/g,
    )) {
      // 여는 태그 끝까지(속성 식 안의 > 는 건너뛴다)
      let i = m.index! + m[0].length;
      let attrs = "";
      while (i < src.length && src[i] !== ">") {
        if (src[i] === "{") {
          const end = closeBrace(src, i);
          attrs += src.slice(i, end);
          i = end;
        } else attrs += src[i++];
      }
      const a = /aria-label=\{/.exec(attrs);
      if (!a) continue;
      const open = a.index + a[0].length - 1;
      const expr = norm(attrs.slice(open + 1, closeBrace(attrs, open) - 1));
      if (!heads.has(expr)) continue;
      if (
        KEEP.some(
          (k) => k.file === rel && k.expr === expr && attrs.includes(k.attr),
        )
      )
        continue;
      out.push(
        `${rel}:${src.slice(0, m.index).split("\n").length} <${m[1]}> ${expr}`,
      );
    }
  }
  return out;
};

describe("목록 이름이 같은 글의 제목과 겹치지 않는다(list.md ARIA, #303)", () => {
  it("같은 글의 제목이 있는 목록은 aria-label 대신 그 제목을 aria-labelledby 로 잇는다", () => {
    expect(violations()).toEqual([]);
  });

  it("검사기가 같은 파일의 대화상자 제목 · 구역 머리 · 머리말과 겹치는 이름을 잡는다", () => {
    const heads = headingExprs(
      [
        '<ResponsiveDialogContent title={t("detailTitle")}>',
        '<BandHead title={t("categoryBudgets")} band />',
        '<CardTitle>{t("x.card")}</CardTitle>',
        '<CategoryPickRow title={te("category")} />',
        'useScreenTitle(t("page.title"));',
      ].join("\n"),
    );
    expect(heads.has('t("detailTitle")')).toBe(true);
    expect(heads.has('t("categoryBudgets")')).toBe(true);
    expect(heads.has('t("x.card")')).toBe(true);
    expect(heads.has('t("page.title")')).toBe(true);
    // 줄 제목(입력 줄 · 고르기 줄)의 title 은 머리말이 아니다
    expect(heads.has('te("category")')).toBe(false);
  });
});
