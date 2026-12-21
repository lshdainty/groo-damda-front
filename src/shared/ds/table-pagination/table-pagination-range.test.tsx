// Table Pagination 범위의 구간 기호 — groo-design #318(19c21020): 범위는 한국어 "11~20" · "0~0", 영어 en dash "11–20"(U+2013) ·
// 앞뒤를 붙인다. 기호는 로케일 문구(레시피 `labels.rangeSeparator`, 웹 키 `ds:tablePagination.rangeSeparator` — translations.csv)이고
// 코드에 직접 쓰지 않는다. 보이는 범위 · 범위 목록 · 숨은 알림(`tablePagination.summary`) 셋이 같은 글을 쓴다.
//
// 구간 기호 뒤 — groo-design #319(DESIGN.md 줄바꿈 절 "구간은 구간 기호 뒤에서 먼저 넘깁니다"): 숫자 구간은 한 낱말로 묶되, 칸보다 길면
// 줄을 띄어쓰기 → 구간 기호(`~` · `–`) 뒤 → 쉼표 뒤(숫자 하나가 칸보다 길 때만) → 칸 끝 차례로 넘긴다. 기호는 앞 줄 끝에 남는다
// ("6,172,701–" / "6,172,800" — "6,172,701–6," / "172,800" 이 아니다). withJoiners · withCommaBreaks 가 기호 뒤에 aria-hidden 끊을 자리
// (`data-range-break` U+200B)를 두고, 쉼표가 든 쪽 숫자를 원자 상자(`data-range-side`)로 싼다. 아래 CHROMIUM 표는 크로미움 실측이다 —
// Chromium 141.0.7390.37 headless, 앱에 묶인 PretendardVariable.ttf(@font-face, data URL) 16px, `word-break: keep-all;
// overflow-wrap: break-word`, 글자마다 Range.getClientRects 의 top 으로 줄을 갈랐다(2026-12-20). "전" 은 #775 의 잇기 상자 마크업, "후" 는 이
// 마크업이다. 표 넘김 줄 자체는 `whitespace-nowrap` 이라 줄 모양이 바뀌지 않는다 — 같은 함수를 쓰는 다른 자리(목록 · 칸 설명)의 몫이다.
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
const BREAK = '<span aria-hidden="true" data-range-break="">\u200b</span>';
const COMMA = '<span aria-hidden="true" data-comma-break="">\u200b</span>';

const SIDE = (inner: string) =>
  `<span data-range-side="" class="inline-block max-w-full whitespace-normal [overflow-wrap:anywhere]">${inner}</span>`;
const RUN = (inner: string) => `<span data-text-run="">${inner}</span>`;
/** 글자 뒤 "~" 앞 잇기 글자(ds withGluedMark — 기호가 줄 첫머리로 가지 않게) */
const GLUE = '<span aria-hidden="true" data-joiner="">\u2060</span>';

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

  it("전체를 모를 때의 범위 글 — 기호 뒤에 aria-hidden 끊을 자리, 읽는 글은 원래 범위", () => {
    render(
      <TablePagination
        hasPreviousPage
        hasNextPage
        currentPageItemCount={10}
        defaultValue={{ page: 2, pageSize: 10 }}
      />,
    );
    const range = one("[data-slot=table-pagination-range]");
    expect(range.innerHTML).toBe(RUN(`11${c.sep}${BREAK}20`));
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

describe("withJoiners — 숫자 사이 구간 기호(`~` · `–`) 뒤에 끊을 자리(groo-design #319)", () => {
  it("숫자~숫자 · 숫자–숫자는 기호 뒤에 aria-hidden 끊을 자리 — 글자는 그대로, 기호는 앞쪽에", () => {
    expect(html(withJoiners("11~20"))).toBe(RUN(`11~${BREAK}20`));
    expect(html(withJoiners("11\u201320"))).toBe(RUN(`11\u2013${BREAK}20`));
  });

  it("쉼표가 든 숫자는 원자 상자로 — 기호 뒤가 쉼표 뒤보다 먼저. 보이는 상자는 aria-hidden, 이름은 원문 한 벌", () => {
    expect(html(withJoiners("1,231~1,240"))).toBe(
      RUN(
        `<span data-readable-text="" class="sr-only select-none">1,231~1,240</span>` +
          `<span aria-hidden="true" data-visual-text="">${SIDE(`1,${COMMA}231~`)}${BREAK}${SIDE(`1,${COMMA}240`)}</span>`,
      ),
    );
  });

  it("앞뒤에 다른 말이 있으면 구간 낱말을 묶음 상자로 — 띄어쓰기에서 먼저 넘긴다", () => {
    const box = (inner: string) =>
      `<span data-box-cell="" class="whitespace-nowrap"><span data-range-word="" class="inline-block max-w-full whitespace-normal [overflow-wrap:anywhere]">${inner}</span></span>`;
    expect(html(withJoiners("p. 1\u201310, 11\u201320"))).toBe(
      RUN(`p. ${box(`1\u2013${BREAK}10,`)} ${box(`11\u2013${BREAK}20`)}`),
    );
  });

  it("읽는 글(aria-hidden 을 뺀 글)은 원래 구간", () => {
    const el = document.createElement("div");
    el.innerHTML = html(withJoiners("6,172,701\u20136,172,800"));
    expect(readable(el)).toBe("6,172,701\u20136,172,800");
  });

  it.each([
    ["10,000원~50,000원", "10,000원~", "50,000원"],
    ["₩10,000\u2013₩50,000", "₩10,000\u2013", "₩50,000"],
    ["$1,185.79\u2013$2,000", "$1,185.79\u2013", "$2,000"],
  ])(
    "양 끝에 통화 기호 · 단위가 붙어도 숫자 구간 — %s 는 기호 뒤가 쉼표 뒤보다 먼저, 이름은 원문 한 벌(groo-design #320)",
    (text, head, tail) => {
      const el = document.createElement("div");
      el.innerHTML = html(withJoiners(text));
      const sides = [...el.querySelectorAll<HTMLElement>("[data-range-side]")];
      expect(sides.map((n) => readable(n))).toEqual([head, tail]);
      const point = el.querySelector("[data-range-break]")!;
      expect(point.getAttribute("aria-hidden")).toBe("true");
      expect(point.previousElementSibling).toBe(sides[0]!);
      const twin = el.querySelector("[data-readable-text]")!;
      expect(twin.textContent).toBe(text);
      expect(readable(el)).toBe(text);
    },
  );

  it("쉼표 없는 단위 구간도 기호 뒤가 끊을 자리 — 600~1,799원 의 앞쪽 · 10원~20원", () => {
    expect(html(withJoiners("10원~20원"))).toBe(
      RUN(`10원${GLUE}~${BREAK}20원`),
    );
    // 비서 하루 요금 상한 도움말(assistant limit.help — Field 설명이 withJoiners 를 거친다) "$0.50–$5.00 · default $1.00"
    expect(html(withJoiners("$0.50\u2013$5.00"))).toBe(
      RUN(`$0.50\u2013${BREAK}$5.00`),
    );
    const el = document.createElement("div");
    el.innerHTML = html(withJoiners("600~1,799원"));
    expect(el.querySelector("[data-range-break]")).not.toBeNull();
    expect(readable(el)).toBe("600~1,799원");
  });

  it("영어 '–₩' 의 – 는 en dash(구간 기호)라 부호 잇기가 아니다 — 빼기(U+2212) '−₩42,000' 은 부호 그대로 잇는다", () => {
    const range = document.createElement("div");
    range.innerHTML = html(withJoiners("₩10,000\u2013₩50,000"));
    expect(range.querySelector("[data-joiner]")).toBeNull();
    expect(range.querySelector("[data-range-break]")).not.toBeNull();
    const sign = document.createElement("div");
    sign.innerHTML = html(withJoiners("\u2212₩42,000"));
    expect(sign.querySelector("[data-range-break]")).toBeNull();
    const joiner = sign.querySelector("[data-joiner]")!;
    expect(joiner.previousSibling?.textContent).toBe("\u2212");
    expect(joiner.nextSibling?.textContent).toBe("₩42,000");
  });

  it.each([
    ["50~100%", "50~", "100%"],
    ["50\u2013100%", "50\u2013", "100%"],
    ["50%~100%", "50%~", "100%"],
    ["1~3개", "1~", "3개"],
    ["3~6개월", "3~", "6개월"],
    ["3개월~6개월", `3개월${GLUE}~`, "6개월"],
    ["3개월~6개월간", `3개월${GLUE}~`, "6개월간"],
    ["10kg\u201320kg", "10kg\u2013", "20kg"],
    ["1일~30일", `1일${GLUE}~`, "30일"],
    ["10시~12시", `10시${GLUE}~`, "12시"],
  ])(
    "숫자에 붙여 쓴 단위는 모두 같은 숫자 구간 — %s 는 기호 뒤가 끊을 자리, 꼬리 글 · 날짜 · 시각도(디자인시스템 판정)",
    (text, head, tail) => {
      expect(html(withJoiners(text))).toBe(RUN(`${head}${BREAK}${tail}`));
    },
  );

  it("앞 숫자에 붙은 단위와 뒤 숫자의 단위가 다르면 구간이 아니다 — 한 양의 양 끝이 아니다", () => {
    for (const s of ["1개~3박스", "10%~20개", "1일~9월"]) {
      expect(withJoiners(s)).toBe(s);
    }
  });

  it("띄어 쓴 단위는 그대로 — 영어 '10–50 MB' · '1–3 items' 는 숫자 구간 '10–50' 만 묶는다", () => {
    const box = (inner: string) =>
      `<span data-box-cell="" class="whitespace-nowrap"><span data-range-word="" class="inline-block max-w-full whitespace-normal [overflow-wrap:anywhere]">${inner}</span></span>`;
    expect(html(withJoiners("10\u201350 MB"))).toBe(
      RUN(`${box(`10\u2013${BREAK}50`)} MB`),
    );
    expect(html(withJoiners("1\u20133 items"))).toBe(
      RUN(`${box(`1\u2013${BREAK}3`)} items`),
    );
  });

  it("앞이나 뒤가 숫자가 아니면 건드리지 않는다 — 날짜 구간(앞이 글자) · 맨 앞 기호 · 이미 끊는 자리를 둔 구간", () => {
    for (const s of [
      "10월 1일~10월 31일",
      "Oct 1\u2013\u200bOct 31",
      "~5",
      "약 ~ 10",
      "Nov 2\u2013\u200b8",
      "9월 1일~9월 30일",
      "10,000원 이상",
    ]) {
      expect(withJoiners(s)).toBe(s);
    }
  });
});

// 크로미움 실측(머리 주석) — 칸 폭(px)별 줄. 전 = #775 마크업(기호 뒤 잇기), 후 = 이 마크업(기호 뒤 끊을 자리)
const CHROMIUM = [
  {
    text: "6,172,701\u20136,172,800",
    w: 200,
    before: ["6,172,701\u20136,172,800"],
    after: ["6,172,701\u20136,172,800"],
  },
  {
    text: "6,172,701\u20136,172,800",
    w: 90,
    before: ["6,172,701\u20136,", "172,800"],
    after: ["6,172,701\u2013", "6,172,800"],
  },
  {
    text: "6,172,701\u20136,172,800",
    w: 60,
    before: ["6,172,", "701\u20136,", "172,800"],
    after: ["6,172,", "701\u2013", "6,172,", "800"],
  },
  {
    text: "6,172,701~6,172,800",
    w: 90,
    before: ["6,172,", "701~6,172,", "800"],
    after: ["6,172,701~", "6,172,800"],
  },
  {
    text: "6,172,701~6,172,800",
    w: 60,
    before: ["6,172,", "701~6,", "172,800"],
    after: ["6,172,", "701~", "6,172,", "800"],
  },
  {
    text: "1,231\u20131,240",
    w: 60,
    before: ["1,231\u20131,", "240"],
    after: ["1,231\u2013", "1,240"],
  },
  {
    text: "1,231~1,240",
    w: 60,
    before: ["1,231~1,", "240"],
    after: ["1,231~", "1,240"],
  },
  { text: "11~20", w: 30, before: ["11~", "20"], after: ["11~", "20"] },
  { text: "11~20", w: 20, before: ["11", "~2", "0"], after: ["11", "~", "20"] },
  {
    text: "범위 6,172,701~6,172,800 건",
    w: 90,
    before: ["범위", "6,172,", "701~6,172,", "800", "건"],
    after: ["범위", "6,172,701~", "6,172,800", "건"],
  },
  {
    text: "Rows 6,172,701\u20136,172,800 of 9,000,000",
    w: 120,
    before: ["Rows", "6,172,701\u20136,172,", "800", "of 9,000,000"],
    after: ["Rows", "6,172,701\u2013", "6,172,800", "of 9,000,000"],
  },
] as const;

/** 줄 하나가 숫자 묶음을 갈랐나 — 쉼표 뒤에서 끝났는데 다음 줄이 같은 숫자의 묶음으로 이어진다 */
const commaSplitBeforeRange = (lines: readonly string[]) =>
  lines.some((l, i) => /[~\u2013]\d[\d,]*,$/.test(l) && i < lines.length - 1);

describe("크로미움 줄 — 구간은 구간 기호 뒤에서 먼저 넘긴다(groo-design #319)", () => {
  it("후에는 기호 뒤 숫자가 쉼표 앞에서 줄을 바꾸지 않는다 — 기호는 앞 줄 끝, 뒤 숫자는 새 줄 맨 앞", () => {
    for (const row of CHROMIUM) {
      expect(row.after.join("").replace(/ /g, "")).toBe(
        row.text.replace(/ /g, ""),
      );
      expect(commaSplitBeforeRange(row.after)).toBe(false);
    }
  });

  it('전(#775)은 칸이 좁으면 "…–6," / "172,800" 처럼 뒤 숫자를 갈랐다', () => {
    expect(CHROMIUM.some((row) => commaSplitBeforeRange(row.before))).toBe(
      true,
    );
  });
});
