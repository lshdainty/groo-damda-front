// 부호 금액 잇기 — 디자인시스템 판정(2026-12-20): 웹 잇기 방식을 하나로 둔다. 부호(+ · −)와 통화 기호(영어 원화 ₩ · 외화 $ € ¥)는
// 줄바꿈 규칙(UAX #14)에서 둘 다 앞붙이(PR)라 그 사이가 끊을 자리가 되어 "−" | "₩230,000" 으로 꺾인다. 예전에는 글 값 안에 U+2060 을 바로
// 넣었는데 크로미움은 그 글자를 읽는 이름 · 접근성 트리에 그대로 남겼다. 이제 금액 글 값(money · won · formatWon ·
// formatAssetAmount · formatFxAmount …)은 원문이고, 그리는 자리에서만 #773(숫자 앞 붙임표)과 같은 aria-hidden 잇기 상자를 둔다
// (ds `withJoiners` · `withCommaBreaks`). 복사는 #750 copy 처리가 상자 안 글자를 뺀다.
//
// 아래 CHROMIUM 표는 크로미움 실측이다 — Chromium 141.0.7390.37 headless(playwright 1.56.1), 앱에 묶인 PretendardVariable.ttf
// (@font-face), `word-break: keep-all; overflow-wrap: break-word`, 굵기 400, 글자마다 Range.getClientRects 의 top 으로 줄을 갈랐다
// (2026-12-20). "전" 은 고치기 전 코드(85582045)가 낸 마크업(글 속 U+2060), "후" 는 지금 withCommaBreaks 가 낸 마크업(aria-hidden 상자),
// "없음" 은 후 마크업에서 잇기 상자를 뺀 것이다. 줄의 U+2060 은 걷어 적었다.
// 같은 실측에서 CDP Accessibility.getFullAXTree 로 U+2060 이 든 무시되지 않은 노드를 셌다 — 목록 줄 끝 금액 · 목록 제목 · 설명 · 금액
// 가림(MaskAmount) · 차트 툴팁 줄 · 칸 설명(Field) · 단추 하나씩 그린 같은 화면에서 전 15개(StaticText · InlineTextBox · button 이름
// "−⁠₩42,000" …) → 후 0개. 복사(copy 처리를 건 문서에서 "Balance −₩1,234,567 left" 를 고르고 execCommand("copy"))는 고른 글에 U+2060 이
// 있어도 클립보드 text/plain 이 "Balance −₩1,234,567 left" 원문이었다.
import { act, createElement, Fragment, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { i18n } from "@/shared/i18n/config";
import { installCopyClean } from "@/shared/lib/copy-clean";
import {
  formatAssetAmount,
  formatOriginalAmount,
} from "@/shared/lib/groo/currency";
import { kindSign, minusOf, money, plusOf } from "@/shared/lib/groo/format";
import { MaskAmount } from "@/shared/lib/groo/hide-amounts";
import { won, wonIn, wonOut } from "@/shared/lib/groo/money-text";

import { Delta } from "./card";
import { ChartTooltipRow } from "./chart/chart-tooltip-row";
import { formatWon } from "./chart/chart-variants";
import { Field } from "./field";
import { withCommaBreaks } from "./i18n";
import { List, ListItem } from "./list";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let orig: string;
beforeEach(async () => {
  orig = i18n.language;
  await i18n.changeLanguage("en");
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  document.getSelection()?.removeAllRanges();
  await i18n.changeLanguage(orig);
});

const draw = (node: ReactNode) => {
  act(() => root.render(createElement(Fragment, null, node)));
  return container;
};

/** 읽는 글 — aria-hidden 상자를 뺀 글(크로미움이 이름 · 접근성 트리에 넣는 글) */
const readable = (el: Element): string => {
  let out = "";
  const walk = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) out += n.nodeValue ?? "";
    else if (
      n.nodeType === Node.ELEMENT_NODE &&
      (n as Element).getAttribute("aria-hidden") !== "true"
    )
      n.childNodes.forEach(walk);
  };
  walk(el);
  return out;
};

/** U+2060 이 든 글 조각은 모두 aria-hidden 잇기 상자 안의 그 글자 하나뿐이다 */
const joinersAllHidden = (el: Element) => {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!/\u2060/.test(n.nodeValue ?? "")) continue;
    expect(n.nodeValue).toBe("\u2060");
    expect(n.parentElement?.getAttribute("aria-hidden")).toBe("true");
    expect(n.parentElement?.hasAttribute("data-joiner")).toBe(true);
  }
};

/** 잇기 상자 바로 앞 글이 부호로 끝나고 바로 뒤 글이 통화 기호로 시작하는가 — 부호 금액마다 하나 */
const signJoins = (el: Element) =>
  [...el.querySelectorAll("[data-joiner]")].filter(
    (j) =>
      /[+\-\u2212]$/.test(j.previousSibling?.textContent ?? "") &&
      /^\p{Sc}/u.test(j.nextSibling?.textContent ?? ""),
  ).length;

describe("글 값 — 금액 글에는 잇기 글자가 없다", () => {
  it("money · won · wonIn · wonOut · formatWon · 부호 함수 — en 부호 금액이 원문 그대로", () => {
    const values = [
      money(-1000),
      money(1000, { sign: true }),
      won(-230000),
      wonIn(1500),
      wonOut(1500),
      formatWon(-1_240_000),
      `${plusOf(-1)}${money(1)}`,
      `${minusOf(1)}${money(1)}`,
      `${kindSign("income", 1)}${money(1)}`,
    ];
    expect(values).toEqual([
      "−₩1,000",
      "+₩1,000",
      "−₩230,000",
      "+₩1,500",
      "−₩1,500",
      "−₩1,240,000",
      "−₩1",
      "−₩1",
      "+₩1",
    ]);
  });

  // formatFxAmount(entities)는 holding-format.fx.test.ts 가 같은 것을 본다
  it("외화 — formatAssetAmount · formatOriginalAmount 도 원문", () => {
    expect(formatAssetAmount(-900, "USD", "en-US")).toBe("−$900");
    expect(formatOriginalAmount(-5.5, "USD", "en-US")).toBe("−$5.50");
  });
});

describe("그리는 자리 — 부호 뒤 통화 기호를 aria-hidden 상자로 잇는다", () => {
  it("withCommaBreaks — 금액 하나 · 문장 속 금액 · 외화, 보이는 글은 그대로", () => {
    for (const [text, joins] of [
      ["−₩230,000", 1],
      ["Balance −₩1,234,567 left", 1],
      ["Today +₩12,345 · 1.23%", 1],
      ["$50.00 → −$1,185.79", 1],
      ["−€3.00", 1],
    ] as const) {
      const el = draw(<p>{withCommaBreaks(text)}</p>);
      expect(signJoins(el)).toBe(joins);
      joinersAllHidden(el);
      expect(readable(el)).toBe(text);
      // 보이는 글 — 잇기 글자 · 쉼표 뒤 끊을 자리 글자를 걷으면 원문
      expect(el.textContent?.replace(/[\u2060\u200b]/g, "")).toBe(text);
    }
  });

  it("부호가 아닌 자리는 잇지 않는다 — 한국어 원화 · 부호 뒤 숫자 · 낱말 속 붙임표", () => {
    for (const text of ["−1,000원", "+12%", "-1,000", "abc-$5", "₩1,000"]) {
      const el = draw(<p>{withCommaBreaks(text)}</p>);
      expect(signJoins(el)).toBe(0);
      expect(readable(el)).toBe(text);
    }
  });

  it("ds 부품 · 금액 가림 — 목록 줄 끝 · 제목 · 설명 · MaskAmount · 증감 변화액 · 차트 툴팁 줄 · 칸 설명", () => {
    const fx = formatAssetAmount(-1185.79, "USD", "en-US");
    const el = draw(
      <>
        <List aria-label="list">
          <ListItem title="Card bill" suffix={money(-230000)} />
          <ListItem title={fx} detail={`Paid ${money(-5000)}`} />
        </List>
        <MaskAmount>{money(-13900)}</MaskAmount>
        <Delta
          direction="down"
          value="3%"
          text="vs. last month"
          amount={money(-1000)}
          amountShown
        />
        <ChartTooltipRow
          swatch={undefined}
          name="Net"
          value={formatWon(-1_240_000)}
        />
        <Field label="Amount" description={`≈ ${money(-271076)}`}>
          <input />
        </Field>
      </>,
    );
    // 목록 셋 · 가림 하나 · 변화액 하나 · 툴팁 하나 · 칸 설명 하나
    expect(signJoins(el)).toBe(7);
    joinersAllHidden(el);
    expect(readable(el)).not.toMatch(/\u2060/);
  });

  it("복사 — 고른 글에 잇기 글자가 있어도 클립보드에는 원문(#750 copy 처리)", () => {
    const uninstall = installCopyClean(document);
    try {
      const el = draw(
        <List aria-label="list">
          <ListItem title="Balance" suffix={money(-1234567)} />
        </List>,
      );
      const suffix = el.querySelector('[data-slot="list-suffix"]') ?? el;
      const range = document.createRange();
      range.selectNodeContents(suffix);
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
      suffix.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(store.get("text/plain")).toBe("−₩1,234,567");
      expect(store.get("text/html")).not.toMatch(/\u2060/);
    } finally {
      uninstall();
    }
  });
});

describe("줄 모양 — 크로미움 실측, 전 · 후가 같다", () => {
  // (글, 글자 크기 px, 칸 폭 px, 없음, 전, 후)
  const CHROMIUM: [string, number, number, string[], string[], string[]][] = [
    // 칸보다 긴 금액 — 잇기가 없으면 부호만 한 줄에 남는다("−" | "₩230" | ",000"). 전 · 후 모두 부호와 기호가 한 덩어리이고
    // 쉼표 뒤 한 묶음마저 칸보다 길어 칸 끝(break-word)에서 끊긴다
    [
      "−₩230,000",
      16,
      40,
      ["−", "₩230", ",000"],
      ["−₩2", "30,", "000"],
      ["−₩2", "30,", "000"],
    ],
    // 칸보다 긴 금액 — 쉼표 뒤에서 꺾인다(돈 규칙)
    [
      "−₩230,000",
      16,
      60,
      ["−₩230,", "000"],
      ["−₩230,", "000"],
      ["−₩230,", "000"],
    ],
    [
      "Balance −₩1,234,567 left",
      16,
      120,
      ["Balance −₩1,234,", "567 left"],
      ["Balance −₩1,234,", "567 left"],
      ["Balance −₩1,234,", "567 left"],
    ],
    [
      "Today +₩12,345 · 1.23%",
      16,
      110,
      ["Today +₩12,", "345 · 1.23%"],
      ["Today +₩12,", "345 · 1.23%"],
      ["Today +₩12,", "345 · 1.23%"],
    ],
    ["−$1,186", 16, 40, ["−$1,", "186"], ["−$1,", "186"], ["−$1,", "186"]],
    [
      "$50.00 → −$1,186",
      16,
      110,
      ["$50.00 → −$1,", "186"],
      ["$50.00 → −$1,", "186"],
      ["$50.00 → −$1,", "186"],
    ],
    // 한국어 원화 — 부호 뒤가 숫자라 잇기 상자가 없고 모양도 그대로
    [
      "−1,000원 남음",
      16,
      50,
      ["−1,", "000원", "남음"],
      ["−1,", "000원", "남음"],
      ["−1,", "000원", "남음"],
    ],
  ];

  it.each(CHROMIUM)(
    "%s — 전 · 후 줄이 같고, 부호만 남은 줄이 없다",
    (text, _size, _width, none, before, after) => {
      const bare = (s: string) => s.replace(/\s/g, "");
      for (const lines of [none, before, after])
        expect(bare(lines.join(""))).toBe(bare(text));
      expect(after).toEqual(before);
      // 후 — 부호로 끝나고 다음 줄이 통화 기호로 시작하는 줄이 없다
      expect(
        after.some(
          (l, i) => /[+\u2212]$/.test(l) && /^\p{Sc}/u.test(after[i + 1] ?? ""),
        ),
      ).toBe(false);
      // 잇기 상자는 부호 금액 자리에만 — 한국어 원화는 없다
      const el = draw(<p>{withCommaBreaks(text)}</p>);
      expect(signJoins(el)).toBe(/[+\u2212]\p{Sc}/u.test(text) ? 1 : 0);
    },
  );
});
