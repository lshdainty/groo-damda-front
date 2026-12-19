// Table Pagination 범위의 구간 기호 — groo-design #318(19c21020): 범위는 한국어 "11~20" · "0~0", 영어 en dash "11–20"(U+2013) ·
// 앞뒤를 붙인다. 기호는 로케일 문구(레시피 `labels.rangeSeparator`, 웹 키 `ds:tablePagination.rangeSeparator` — translations.csv)이고
// 코드에 직접 쓰지 않는다. 보이는 범위 · 범위 목록 · 숨은 알림(`tablePagination.summary`) 셋이 같은 글을 쓴다.
//
// 잇기 — 숫자 사이 구간 기호 뒤에 aria-hidden 잇기 상자(withJoiners, #773 과 같은 상자). 앱은 keepAll 이 낱말 안 글자를 모두 잇는다
// (`lib/shared/ds/text/keep_all.dart` — 구간 기호 뒤에서 끊는 것은 키-값 줄의 날짜 구간 `keepAllRange` 뿐). 아래 CHROMIUM 표는
// 크로미움 실측이다 — Chromium 141.0.7390.37 headless, 앱에 묶인 PretendardVariable.ttf(@font-face) 16px, `word-break: keep-all;
// overflow-wrap: break-word`, 글자마다 Range.getClientRects 의 top 으로 줄을 갈랐다(2026-12-20). "전" 은 글 그대로, "후" 는 잇기 상자를
// 넣은 마크업 — 줄의 U+2060 은 걷어 적었다. `~`(UAX #14 AL)는 원래 끊는 자리가 아니라 전 · 후가 같고, en dash(BA)는 전에는 기호 뒤에서
// 꺾였다("1,231–" / "1,240"). 후에는 범위가 한 덩어리라 칸보다 길 때만 칸 끝에서 끊긴다(앱 keepAll 과 같은 마지막 수단).
// 표 넘김 줄 자체는 `whitespace-nowrap` 이라 줄 모양이 바뀌지 않는다 — 잇기는 같은 withJoiners 를 쓰는 다른 자리(목록 · 칸 설명)의 몫이다.
import { act, createElement, Fragment, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { i18n } from "@/shared/i18n/config";

import { dsText, withJoiners } from "../i18n";
import { TablePagination } from "./table-pagination";
import {
  formatRange,
  tablePaginationLabels,
} from "./table-pagination-variants";
import componentSource from "./table-pagination.tsx?raw";
import variantsSource from "./table-pagination-variants.ts?raw";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let container: HTMLDivElement;
let root: Root;
let lang: string;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  lang = i18n.language;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  Element.prototype.scrollIntoView ??= () => {};
  if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  await i18n.changeLanguage(lang);
});

const render = (node: ReactNode) => act(() => root.render(node));
const one = (selector: string) =>
  container.querySelector<HTMLElement>(selector)!;
const status = () => one("[data-slot=table-pagination-status]").textContent;
const rangeValue = () =>
  one("div[data-slot=table-pagination-range] [data-slot=select-value]")
    .textContent;
const next = () => act(() => one("[data-slot=table-pagination-next]").click());
const openRanges = () => {
  const trigger = container.querySelectorAll<HTMLButtonElement>(
    "[data-slot=select-trigger]",
  )[1]!;
  act(() => {
    trigger.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "ArrowDown",
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  return Array.from(
    document.querySelectorAll<HTMLElement>("[data-slot=select-item]"),
  ).map((o) => o.textContent);
};
/** 보이는 글에서 aria-hidden 상자를 뺀 글 — 읽는 이름 쪽 */
const readable = (el: HTMLElement) => {
  const copy = el.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("[aria-hidden=true]").forEach((n) => n.remove());
  return copy.textContent;
};
const html = (node: ReactNode) =>
  renderToStaticMarkup(createElement(Fragment, null, node));
const JOINER = '<span aria-hidden="true" data-joiner="">\u2060</span>';

describe.each([
  {
    lang: "ko",
    sep: "~",
    range: "11~20",
    first: "1~10",
    last: "231~237",
    empty: "0~0",
    summary: "11~20, 총 237개",
  },
  {
    lang: "en",
    sep: "\u2013",
    range: "11\u201320",
    first: "1\u201310",
    last: "231\u2013237",
    empty: "0\u20130",
    summary: "11\u201320 of 237",
  },
])("구간 기호 — $lang", (c) => {
  beforeEach(async () => {
    await i18n.changeLanguage(c.lang);
  });

  it("기호는 로케일 문구 — 앞뒤를 붙인다", () => {
    expect(tablePaginationLabels().rangeSeparator).toBe(c.sep);
    expect(dsText("tablePagination.rangeSeparator")).toBe(c.sep);
    expect(formatRange(11, 20, tablePaginationLabels().rangeSeparator)).toBe(
      c.range,
    );
  });

  it("보이는 범위 · 범위 목록 · 숨은 알림이 같은 글", () => {
    render(
      <TablePagination
        totalItems={237}
        defaultValue={{ page: 1, pageSize: 10 }}
      />,
    );
    next();
    expect(rangeValue()).toBe(c.range);
    expect(status()).toBe(c.summary);
    const options = openRanges();
    expect(options).toHaveLength(24);
    expect(options[0]).toBe(c.first);
    expect(options[23]).toBe(c.last);
  });

  it("전체를 모를 때의 범위 글 — 기호 뒤에 aria-hidden 잇기 상자, 읽는 글은 원래 범위", () => {
    render(
      <TablePagination
        hasPreviousPage
        hasNextPage
        currentPageItemCount={10}
        defaultValue={{ page: 2, pageSize: 10 }}
      />,
    );
    const range = one("[data-slot=table-pagination-range]");
    expect(range.innerHTML).toBe(`11${c.sep}${JOINER}20`);
    expect(readable(range)).toBe(c.range);
  });

  it(`빈 표는 "${c.empty}"`, () => {
    render(<TablePagination totalItems={0} />);
    expect(rangeValue()).toBe(c.empty);
  });
});

describe("구간 기호 — labels 로 바꿀 수 있고, 코드에 직접 쓰지 않는다", () => {
  it("labels.rangeSeparator 가 로케일 문구를 이긴다", () => {
    render(
      <TablePagination
        totalItems={237}
        defaultValue={{ page: 2, pageSize: 10 }}
        labels={{ rangeSeparator: " to " }}
      />,
    );
    expect(rangeValue()).toBe("11 to 20");
  });

  it("table-pagination 코드에 구간 기호 글자가 없다 — 주석을 빼고 `~` · `–` · 숫자 사이 `-` 를 찾는다", () => {
    for (const src of [componentSource, variantsSource]) {
      const code = src
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*$/gm, "");
      expect(code).not.toMatch(/[~\u2013]/);
      expect(code).not.toMatch(/\}-\$\{/);
    }
  });
});

describe("withJoiners — 숫자 사이 구간 기호(`~` · `–`) 뒤를 잇는다", () => {
  it("숫자~숫자 · 숫자–숫자는 기호 뒤에 잇기 상자 — 글자는 그대로", () => {
    expect(html(withJoiners("11~20"))).toBe(`11~${JOINER}20`);
    expect(html(withJoiners("11\u201320"))).toBe(`11\u2013${JOINER}20`);
    expect(html(withJoiners("1,231~1,240"))).toBe(`1,231~${JOINER}1,240`);
    expect(html(withJoiners("p. 1\u201310, 11\u201320"))).toBe(
      `p. 1\u2013${JOINER}10, 11\u2013${JOINER}20`,
    );
  });

  it("앞이나 뒤가 숫자가 아니면 건드리지 않는다 — 날짜 구간(앞이 글자) · 맨 앞 기호 · 이미 끊는 자리를 둔 구간", () => {
    for (const s of [
      "10월 1일~10월 31일",
      "Oct 1\u2013\u200bOct 31",
      "~5",
      "약 ~ 10",
      "Nov 2\u2013\u200b8",
    ]) {
      expect(withJoiners(s)).toBe(s);
    }
  });
});

// 크로미움 실측(머리 주석) — 칸 폭(px)별 줄. 전 = 글 그대로, 후 = withJoiners 마크업
const CHROMIUM = [
  { text: "11~20", w: 40, before: ["11~2", "0"], after: ["11~2", "0"] },
  { text: "11\u201320", w: 40, before: ["11\u201320"], after: ["11\u201320"] },
  {
    text: "1,231\u20131,240",
    w: 60,
    before: ["1,231\u2013", "1,240"],
    after: ["1,231\u20131,", "240"],
  },
  {
    text: "6,172,701~6,172,800",
    w: 90,
    before: ["6,172,701~6,", "172,800"],
    after: ["6,172,701~6,", "172,800"],
  },
  {
    text: "6,172,701\u20136,172,800",
    w: 90,
    before: ["6,172,701\u2013", "6,172,800"],
    after: ["6,172,701\u20136,", "172,800"],
  },
] as const;

describe("크로미움 줄 — 구간 기호가 줄 끝에 남지 않는다", () => {
  it("후에는 어느 줄도 구간 기호로 끝나지 않는다 · `~` 는 전 · 후가 같다", () => {
    for (const row of CHROMIUM) {
      expect(row.after.join("")).toBe(row.text);
      for (const line of row.after) expect(line).not.toMatch(/[~\u2013]$/);
      if (row.text.includes("~")) expect(row.after).toEqual(row.before);
    }
  });
});
