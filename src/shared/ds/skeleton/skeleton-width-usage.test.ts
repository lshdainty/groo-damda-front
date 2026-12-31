/**
 * 스켈레톤 크기 사용처 고정 — 소스를 훑어, 화면에 그려도 폭이나 높이가 0 이 되는 자리를 찾는다(jsdom 은 배치를 재지 않는다).
 *
 *   1. List 줄의 제목(`title`)과 Accordion 줄의 제목 · 설명(`title` · `description`)은 자기 내용만큼만 넓다(본문이 `items-start`).
 *      그 안의 비율 폭(`w-1/4` · `w-full` · `w-[40%]`)은 기댈 폭이 없어 0 이 된다 — 폭을 정한 값(`w-x16` 등)으로 준다.
 *      List 줄의 설명(`detail`)은 줄 폭을 받으므로 비율을 써도 된다.
 *   2. `groo-tokens.css` 에 없는 간격 이름(`w-x20` · `h-x40`)은 아무 규칙도 만들지 않는다 — 크기를 준 적이 없는 것과 같다.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** src 아래 제품 화면(.tsx, 시험 · 견본 제외) */
const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return sources(path);
    return /\.tsx$/.test(e.name) && !/\.(test|demo)\.tsx$/.test(e.name)
      ? [path]
      : [];
  });

const lineOf = (code: string, at: number) =>
  code.slice(0, at).split("\n").length;

/** 제목 · 설명 자리에 놓인 스켈레톤 하나 — title={<Skeleton … />} */
const SLOT = /\b(title|description)=\{\s*<Skeleton\b([^>]*?)\/>\s*\}/g;
const RATIO =
  /(?:^|[\s"'`])(?:w-\d+\/\d+|w-full|w-\[[\d.]+%\]|flex-1)(?=[\s"'`])/;

const ratioSlots = (code: string): number[] =>
  [...code.matchAll(SLOT)]
    .filter((m) => RATIO.test(m[2] ?? ""))
    .map((m) => lineOf(code, m.index));

const TOKENS = new Set(
  [
    ...readFileSync("src/shared/styles/groo-tokens.css", "utf-8").matchAll(
      /--spacing-(x[\d_]+):/g,
    ),
  ].map((m) => m[1]),
);
const SIZE =
  /(?<=[\s"'`:])(?:min-|max-)?(?:w|h|size)-(x\d+(?:_\d+)?)(?=[\s"'`])/g;

const unknownSizes = (code: string): string[] =>
  [...code.matchAll(SIZE)]
    .filter((m) => !TOKENS.has(m[1]!))
    .map((m) => `${lineOf(code, m.index)} ${m[0]}`);

describe("스켈레톤 크기 — 폭 · 높이가 0 이 되는 자리가 없다", () => {
  const files = sources("src").map(
    (file) => [file, readFileSync(file, "utf-8")] as const,
  );

  it("내용만큼만 넓은 제목 · 설명 칸에 비율 폭을 쓰지 않는다", () => {
    expect(
      files.flatMap(([f, code]) => ratioSlots(code).map((n) => `${f}:${n}`)),
    ).toEqual([]);
  });

  it("없는 간격 토큰으로 크기를 주지 않는다", () => {
    expect(TOKENS.size).toBeGreaterThan(0);
    expect(
      files.flatMap(([f, code]) => unknownSizes(code).map((s) => `${f}:${s}`)),
    ).toEqual([]);
  });

  it("잡는 꼴 — 훑기가 헛돌지 않는다", () => {
    expect(
      ratioSlots('title={<Skeleton text="t5" className="w-1/4" />}'),
    ).toEqual([1]);
    expect(
      ratioSlots(
        'description={\n  <Skeleton\n    className="mt-x1 w-full"\n  />\n}',
      ),
    ).toEqual([1]);
    expect(
      ratioSlots('title={<Skeleton text="t5" className="w-x16" />}'),
    ).toEqual([]);
    expect(
      ratioSlots('detail={<Skeleton text="t3" className="w-1/3" />}'),
    ).toEqual([]);
    expect(unknownSizes('className="flex w-x20 shrink-0"')).toEqual([
      "1 w-x20",
    ]);
    expect(unknownSizes('className="w-x16 h-x4_5"')).toEqual([]);
  });
});
