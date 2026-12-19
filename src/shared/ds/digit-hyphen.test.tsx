// 숫자 앞 붙임표 잇기 — 디자인시스템 판정(2026-12-20) "나": 숫자 구간 · 숫자 값("10-20" · "010-1234-5678" · "D-1")은 한 덩어리다.
// 숫자 · 단위 묶기(U+00A0) · 부호 금액 묶기(sign-joiner.test.tsx — 같은 withJoiners)와 같은 갈래 — 화면 글에만 잇기 글자를 두고, 복사 · 낭독에는 원래 글이 간다.
//
// 웹 · 앱 비교 — 앱(groo-damda-app `lib/shared/ds/text/keep_all.dart` 의 `_hyphenBreak`, #737 · #739)은 하이픈 뒤를 "앞이 글자 · 숫자,
// 뒤가 글자" 일 때만 끊는 자리로 두고 숫자 앞 하이픈은 잇는다(UAX #14 LB25). 웹(크로미움 keep-all + break-word)은 그 자리에서 "10-" / "20"
// 으로 꺾었다. 아래 CHROMIUM 표는 크로미움 실측이다 — Chromium 141.0.7390.37 headless(playwright 1.56.1), 앱에 묶인 PretendardVariable.ttf
// (@font-face), `word-break: keep-all; overflow-wrap: break-word`, 굵기 400, 글자마다 Range.getClientRects 의 top 으로 줄을 갈랐다
// (2026-12-20). "전" 은 글 그대로, "후" 는 withCommaBreaks(= withJoiners) 가 낸 마크업이다. 줄의 U+2060 은 걷어 적었다.
import { act, createElement, Fragment, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { installCopyClean } from "@/shared/lib/copy-clean";

import { withJoiners, withCommaBreaks } from "./i18n";
import { List, ListItem } from "./list";

const html = (node: ReactNode) =>
  renderToStaticMarkup(createElement(Fragment, null, node));

/** 마크업을 상자에 넣는다 — 보이는 글(textContent) · 잇기 상자를 본다 */
const box = (node: ReactNode) => {
  const el = document.createElement("div");
  el.innerHTML = html(node);
  return el;
};

/** 앱 `_hyphenBreak` 를 그대로 옮긴 것 — 하이픈 뒤가 줄바꿈 자리인가(앞이 글자 · 숫자이고 뒤가 글자) */
const appHyphenBreak = (before: string | undefined, next: string) =>
  before != null && /[\p{L}\p{N}]/u.test(before) && /\p{L}/u.test(next);

/** 앱이 잇는 하이픈 자리(글 안 위치) — 앞이 글자 · 숫자인 하이픈 가운데 앱이 끊는 자리로 두지 않는 것 */
const appJoinedHyphens = (text: string): number[] =>
  [...text].flatMap((c, i, all) =>
    c === "-" &&
    i > 0 &&
    i + 1 < all.length &&
    /[\p{L}\p{N}]/u.test(all[i - 1]!) &&
    !/\s/.test(all[i + 1]!) &&
    !appHyphenBreak(all[i - 1], all[i + 1]!)
      ? [i]
      : [],
  );

/** 웹이 잇는 하이픈 자리 — 보이는 글에서 바로 뒤에 U+2060 이 오는 하이픈(잇기 글자를 빼고 센 위치) */
const webJoinedHyphens = (node: ReactNode): number[] => {
  const shown = box(node).textContent ?? "";
  const out: number[] = [];
  let at = 0;
  for (let i = 0; i < shown.length; i++) {
    // 잇기 글자 · 끊을 자리 글자(쉼표 뒤 U+200B)는 글 안 위치에 세지 않는다
    if (shown[i] === "\u2060" || shown[i] === "\u200b") continue;
    if (shown[i] === "-" && shown[i + 1] === "\u2060") out.push(at);
    at++;
  }
  return out;
};

describe("withJoiners — 숫자 앞 붙임표 뒤에 aria-hidden 잇기 상자", () => {
  it('"10-20" 은 붙임표 뒤에 <span aria-hidden> U+2060 — 글자는 그대로', () => {
    expect(html(withJoiners("매월 10-20일"))).toBe(
      '<span data-text-run="">매월 10-<span aria-hidden="true" data-joiner="">\u2060</span>20일</span>',
    );
    const el = box(withJoiners("문의 010-1234-5678"));
    expect(el.querySelectorAll("[data-joiner]")).toHaveLength(2);
    expect(el.textContent?.replace(/\u2060/g, "")).toBe("문의 010-1234-5678");
  });

  it("잇기 글자는 aria-hidden 상자 밖에 없다 — 읽는 이름 · 접근성 트리에 남지 않는다", () => {
    const el = box(withJoiners("2025-11-10 · D-1 · 1-10"));
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!/\u2060/.test(n.nodeValue ?? "")) continue;
      expect(n.nodeValue).toBe("\u2060");
      expect(n.parentElement?.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("뒤가 글자인 붙임표 · 맨 앞 붙임표 · 빼기 기호는 건드리지 않는다", () => {
    for (const s of [
      "Enter the 6-digit verification code.",
      "All already-recorded transactions",
      "-1,000",
      "−13,900원",
      "Move to-dos",
      "10 - 20",
    ])
      expect(withJoiners(s)).toBe(s);
  });

  it("글이 아니면 그대로 · 이미 이은 붙임표(뒤가 U+2060)는 다시 잇지 않는다", () => {
    const node = <b>10-20</b>;
    expect(withJoiners(node)).toBe(node);
    expect(withJoiners(null)).toBeNull();
    expect(withJoiners("10-\u206020")).toBe("10-\u206020");
  });

  it("withCommaBreaks 도 잇는다 — 쉼표 없는 글 · 금액 상자 밖 · 금액 낱말 안", () => {
    expect(webJoinedHyphens(withCommaBreaks("D-1"))).toEqual([1]);
    const mixed = box(withCommaBreaks("이체 1,000,000원 10-20일"));
    expect(mixed.querySelectorAll("[data-joiner]")).toHaveLength(1);
    expect(
      mixed
        .querySelector("[data-amount-word]")
        ?.textContent?.replace(/\u200b/g, ""),
    ).toBe("1,000,000원");
    const range = box(withCommaBreaks("1,000-2,000원"));
    expect(range.querySelectorAll("[data-comma-break]")).toHaveLength(2);
    expect(range.querySelectorAll("[data-joiner]")).toHaveLength(1);
    expect(range.textContent?.replace(/[\u2060\u200b]/g, "")).toBe(
      "1,000-2,000원",
    );
    // 붙임표가 없으면 글 그대로(옛 동작)
    expect(withCommaBreaks("500원")).toBe("500원");
  });
});

describe("웹 · 앱 같은 모양 — 숫자 앞 붙임표는 앱도 웹도 잇는다", () => {
  const TEXTS = [
    "10-20",
    "매월 10-20일 자동이체",
    "Pay between the 10-20th each month",
    "결제 예정일 D-1, 결제일 당일 알림",
    "문의 010-1234-5678 로 연락",
    "2025-11-10",
    "1-10",
    // 앱 시험(test/shared/ds/keep_all_fit_hyphen_test.dart "숫자 앞 하이픈")과 같은 글
    "All abcdefghijklmnopqrst10-20uvwxyz",
    // 앱도 웹도 끊는 자리 — 뒤가 글자
    "Enter the 6-digit verification code.",
    "All already-recorded transactions",
    "abc-10-def",
  ];

  it.each(TEXTS)("%s — 잇는 하이픈 자리가 앱 규칙과 같다", (text) => {
    expect(webJoinedHyphens(withJoiners(text))).toEqual(appJoinedHyphens(text));
  });

  // (글, 글자 크기 px, 칸 폭 px, 전 줄, 후 줄) — 크로미움 실측(파일 머리)
  const CHROMIUM: [string, number, number, string[], string[]][] = [
    [
      "매월 10-20일 자동이체",
      16,
      80,
      ["매월 10-", "20일", "자동이체"],
      ["매월", "10-20일", "자동이체"],
    ],
    [
      "Pay between the 10-20th each month",
      16,
      170,
      ["Pay between the 10-", "20th each month"],
      ["Pay between the", "10-20th each month"],
    ],
    [
      "결제 예정일 D-1, 결제일 당일 알림",
      16,
      100,
      ["결제 예정일 D-", "1, 결제일 당일", "알림"],
      ["결제 예정일", "D-1, 결제일", "당일 알림"],
    ],
    [
      "문의 010-1234-5678 로 연락",
      16,
      140,
      ["문의 010-1234-", "5678 로 연락"],
      ["문의", "010-1234-5678 로", "연락"],
    ],
    [
      "이체 1,000,000원 10-20일",
      16,
      150,
      ["이체 1,000,000원 10-", "20일"],
      ["이체 1,000,000원", "10-20일"],
    ],
    // 앱 시험과 같은 글 · 폭 · 크기(t5 16 × 53/17, 칸 286) — 낱말이 칸보다 길어 칸 끝에서 끊기지만(break-word, 앱도 칸 끝) 하이픈 뒤에서
    // 꺾이지 않는다(앱 시험: 하이픈 뒤에 끊는 자리가 없다)
    [
      "All abcdefghijklmnopqrst10-20uvwxyz",
      (16 * 53) / 17,
      286,
      ["All", "abcdefghijkl", "mnopqrst10", "-20uvwxyz"],
      ["All", "abcdefghijkl", "mnopqrst10", "-20uvwxyz"],
    ],
  ];
  const endsAtDigitHyphen = (lines: string[]) =>
    lines.some(
      (l, i) =>
        i + 1 < lines.length &&
        /[\p{L}\p{N}]-$/u.test(l) &&
        /^\d/.test(lines[i + 1]!),
    );

  it.each(CHROMIUM)(
    "%s — 고치기 전 크로미움은 숫자 앞 붙임표 뒤에서 꺾었고, 고친 뒤 그 자리에 잇기 상자가 있다",
    (text, _size, _width, before, after) => {
      // 위치는 띄어쓰기를 뺀 글에서 센다(줄은 앞뒤 띄어쓰기를 걷어 적었다)
      const bare = (s: string) => s.replace(/\s/g, "");
      expect(bare(before.join(""))).toBe(bare(text));
      expect(bare(after.join(""))).toBe(bare(text));
      // 고친 뒤 — 숫자 앞 붙임표 뒤에서 꺾인 줄이 없다
      expect(endsAtDigitHyphen(after)).toBe(false);
      // 고치기 전에 꺾인 붙임표마다 지금은 잇기 상자가 있다
      const brokeAt = before
        .slice(0, -1)
        .filter((line) => line.endsWith("-"))
        .map(
          (line) =>
            bare(before.slice(0, before.indexOf(line) + 1).join("")).length - 1,
        );
      const joined = webJoinedHyphens(withCommaBreaks(text)).map(
        (at) => bare(text.slice(0, at + 1)).length - 1,
      );
      for (const at of brokeAt) expect(joined).toContain(at);
    },
  );
});

describe("화면에서 — ds 목록 제목 · 설명, 복사는 원래 글", () => {
  let container: HTMLDivElement;
  let root: Root;
  let uninstall = () => {};
  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    uninstall = installCopyClean(document);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    uninstall();
    document.getSelection()?.removeAllRanges();
  });

  it("목록 제목 · 설명의 숫자 앞 붙임표를 잇고, 복사하면 잇기 글자가 없는 원래 글이 간다", () => {
    act(() =>
      root.render(
        <List aria-label="알림">
          <ListItem
            title="국민 123-45-6789"
            detail="결제 예정일 D-1, 결제일 당일 알림"
          />
        </List>,
      ),
    );
    const title = container.querySelector('[data-slot="list-title"]')!;
    const detail = container.querySelector('[data-slot="list-detail"]')!;
    expect(title.querySelectorAll("[data-joiner]")).toHaveLength(2);
    expect(detail.querySelectorAll("[data-joiner]")).toHaveLength(1);

    const range = document.createRange();
    range.selectNodeContents(detail);
    const sel = document.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);
    expect(sel.toString()).toContain("\u2060");
    const store = new Map<string, string>();
    const event = new Event("copy", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", {
      value: {
        setData: (type: string, value: string) => store.set(type, value),
        getData: (type: string) => store.get(type) ?? "",
      },
    });
    detail.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(store.get("text/plain")).toBe("결제 예정일 D-1, 결제일 당일 알림");
    expect(store.get("text/html")).not.toMatch(/\u2060/);
  });
});
