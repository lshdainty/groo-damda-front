// 근거 목록 다시 보기 · 답 글 해석기(문단 · 글머리 · 굵게뿐, 링크 · HTML 없음)
import { describe, expect, it } from "vitest";
import { parseSources } from "./sources";
import { parseAnswerBlocks, parseAnswerSpans } from "./answer-blocks";

describe("parseSources", () => {
  it("배열이 아니면 빈 목록 · 칸이 없어도 깨지지 않는다", () => {
    expect(parseSources(undefined)).toEqual([]);
    expect(parseSources(null)).toEqual([]);
    expect(parseSources({ n: 1 })).toEqual([]);
    expect(parseSources("[1]")).toEqual([]);
  });
  it("n 1 ~ 99 정수 · 제목이 비지 않은 글 · from 은 글(없으면 빈 글) · 낯선 칸은 버린다", () => {
    expect(
      parseSources([
        {
          n: 1,
          title: "예산 정하기",
          from: "담다 사용 안내",
          url: "https://x",
        },
        { n: 2, title: "카드 실적" },
        { n: 0, title: "영" },
        { n: 100, title: "백" },
        { n: 1.5, title: "소수" },
        { n: "3", title: "글자 번호" },
        { n: 4, title: "   " },
        { n: 5, title: "출처가 숫자", from: 7 },
        null,
        [1, "x"],
      ]),
    ).toEqual([
      { n: 1, title: "예산 정하기", from: "담다 사용 안내" },
      { n: 2, title: "카드 실적", from: "" },
    ]);
  });
  it("10줄까지", () => {
    const many = Array.from({ length: 14 }, (_, i) => ({
      n: i + 1,
      title: `t${i}`,
    }));
    expect(parseSources(many)).toHaveLength(10);
  });
});

describe("답 글 해석기", () => {
  it("빈 줄로 문단, - · * · • 로 글머리, ** 로 굵게", () => {
    const blocks = parseAnswerBlocks(
      "식비는 **342,800원**이에요.\n지난달보다 적어요.\n\n- 외식 214,500원\n* 장보기 128,300원\n\n예산은 [1]",
    );
    expect(blocks).toEqual([
      {
        kind: "paragraph",
        spans: [
          { text: "식비는 ", bold: false },
          { text: "342,800원", bold: true },
          { text: "이에요.\n지난달보다 적어요.", bold: false },
        ],
      },
      {
        kind: "bullets",
        items: [
          [{ text: "외식 214,500원", bold: false }],
          [{ text: "장보기 128,300원", bold: false }],
        ],
      },
      { kind: "paragraph", spans: [{ text: "예산은 [1]", bold: false }] },
    ]);
  });
  it("HTML · 주소는 글 그대로 — 해석하지 않는다", () => {
    expect(
      parseAnswerSpans("<img src=x onerror=alert(1)> https://evil.example"),
    ).toEqual([
      {
        text: "<img src=x onerror=alert(1)> https://evil.example",
        bold: false,
      },
    ]);
  });
  it("짝이 없는 ** 는 글 그대로", () => {
    expect(parseAnswerSpans("a **b")).toEqual([{ text: "a **b", bold: false }]);
  });
});
