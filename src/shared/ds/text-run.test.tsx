// 잇기 · 쉼표 줄바꿈 결과는 한 덩이 — QA 5차 21(2026-12-20). #773 이 숫자 앞 붙임표 뒤에 잇기 상자(`<span aria-hidden data-joiner>`)를
// 두자 데스크톱 홈 "예정된 결제" 의 D-day 타일(ds ListTile — inline-grid · place-items-center)에서 "D-" / "1" 이 세로로 갈렸다.
// 결과를 조각(Fragment · 배열)으로 돌려주면 부모가 flex · grid 일 때 요소 조각이 저마다 flex · grid 칸이 된다 — 글 조각 "D-" · 잇기 상자 ·
// "1" 이 세 칸. 그래서 withJoiners · withCommaBreaks 는 조각이 여럿이면 인라인 `<span data-text-run>` 하나로 싸서 돌려준다. 부모가 무엇이든
// 한 칸이고, 그 안은 글 흐름 그대로라 줄바꿈 · 읽는 글 · 복사한 글이 같다.
//
// 아래 CHROMIUM 표는 크로미움 실측이다 — Chromium 141.0.7390.37 headless(playwright 1.56.1), 앱에 묶인 PretendardVariable.ttf
// (@font-face), `word-break: keep-all; overflow-wrap: break-word`, 금액 낱말 상자는 클래스와 같은 inline-block · max-width 100% ·
// overflow-wrap anywhere. 부모는 타일(inline-grid · place-items center · 40×40 · 14px 굵게 — ListTile 과 같은 짜임), flex(gap 8 · 폭 300),
// grid(폭 300), 글 상자(블록 · 폭 60 · 120). 글자마다 Range.getClientRects 의 top 으로 줄을 갈랐다(2026-12-20). "전" 은 고치기 전
// 코드(6ddba3f3)가 낸 마크업, "후" 는 지금 마크업이다. 줄의 U+2060 은 걷어 적었다. 같은 실측에서 flex 부모의 전 마크업은 조각 사이에 gap
// (8 × 2 = 16px)이 벌어지고 금액 낱말 앞뒤 띄어쓰기가 사라졌다("이체1,000,000원10-20일") — 후는 틈 0 · 띄어쓰기 그대로.
import { act, createElement, Fragment, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { i18n } from "@/shared/i18n/config";
import {
  installCopyClean,
  stripInvisibleBreaks,
} from "@/shared/lib/copy-clean";

import { DateRangeText, withCommaBreaks, withJoiners } from "./i18n";
import { List, ListItem, ListTile } from "./list";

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

/** 부모의 바로 아래 마디 — 빈 글 조각은 뺀다 */
const kids = (el: Element) =>
  [...el.childNodes].filter(
    (n) => n.nodeType !== Node.TEXT_NODE || (n.nodeValue ?? "") !== "",
  );

// 조각이 여럿 나오는 글 — 숫자 앞 붙임표 · 부호 뒤 통화 기호 · 쉼표 뒤 줄바꿈 · 문장 속 금액 낱말
const JOINED = ["D-1", "D-12", "D-123", "−₩1,000", "매월 10-20일"];
const BROKEN = ["−₩1,234,567", "1,234,567원", "이체 1,000,000원 10-20일"];

describe("한 덩이 — flex · grid 부모 바로 아래에 두어도 한 칸", () => {
  it.each([
    ...JOINED.map((t) => ["withJoiners", t] as const),
    ...BROKEN.map((t) => ["withCommaBreaks", t] as const),
  ])("%s(%s) — 부모 바로 아래 마디는 <span data-text-run> 하나", (fn, text) => {
    const out =
      fn === "withJoiners" ? withJoiners(text) : withCommaBreaks(text);
    for (const display of ["inline-grid", "grid", "flex", "inline-flex"]) {
      const el = draw(
        <span style={{ display }}>{out}</span>,
      ).firstElementChild!;
      const [only, ...rest] = kids(el);
      expect(rest).toHaveLength(0);
      expect((only as Element).tagName).toBe("SPAN");
      expect((only as Element).hasAttribute("data-text-run")).toBe(true);
      // 덩이는 글 흐름 상자 — 모양 클래스 · 읽는 이름을 더하지 않는다
      expect((only as Element).getAttribute("class")).toBeNull();
      expect((only as Element).getAttribute("aria-hidden")).toBeNull();
      // 보이는 글(잇기 · 끊을 자리 글자를 걷은 글) · 읽는 글은 원래 글 그대로
      expect(el.textContent?.replace(/[\u2060\u200b]/g, "")).toBe(text);
      expect(readable(el)).toBe(text);
    }
  });

  it("잇는 자리 · 쉼표가 없으면 글 그대로 — 덩이로 싸지 않는다", () => {
    for (const text of ["500원", "D-day", "already-recorded", "₩1,000"])
      expect(withJoiners(text)).toBe(text);
    for (const text of ["500원", "서울, 강남"])
      expect(withCommaBreaks(text)).toBe(text);
    const node = <b>D-1</b>;
    expect(withJoiners(node)).toBe(node);
    expect(withCommaBreaks(node)).toBe(node);
  });

  it("홈 예정된 결제 D-day 타일(ListTile — inline-grid) — 타일 바로 아래는 덩이 하나", () => {
    const el = draw(
      <List aria-label="payments">
        {[1, 12, 123].map((d) => (
          <ListItem
            key={d}
            title={`QA ${d}`}
            prefix={<ListTile>{withJoiners(`D-${d}`)}</ListTile>}
          />
        ))}
      </List>,
    );
    const tiles = el.querySelectorAll("[data-slot=list-tile]");
    expect(tiles).toHaveLength(3);
    tiles.forEach((tile, i) => {
      expect(tile.className).toContain("inline-grid");
      expect(kids(tile)).toHaveLength(1);
      expect(tile.firstElementChild?.hasAttribute("data-text-run")).toBe(true);
      expect(readable(tile)).toBe(`D-${[1, 12, 123][i]}`);
    });
  });

  it("목록 줄 끝 글 값(flex · gap) — 부호 금액 · 숫자 구간 · 문장 속 금액도 줄 끝 바로 아래 덩이 하나", () => {
    const el = draw(
      <List aria-label="list">
        <ListItem title="Card bill" suffix="−₩230,000" />
        <ListItem title="Range" suffix="10-20" />
        <ListItem title="Transfer" suffix="Fee ₩1,000,000 total" />
      </List>,
    );
    const suffixes = el.querySelectorAll("[data-slot=list-suffix]");
    expect(suffixes).toHaveLength(3);
    for (const s of suffixes) {
      expect(s.className).toContain("flex");
      expect(kids(s)).toHaveLength(1);
      expect(s.firstElementChild?.hasAttribute("data-text-run")).toBe(true);
    }
    expect(readable(suffixes[2]!)).toBe("Fee ₩1,000,000 total");
  });

  it("복사 — 덩이를 골라 복사해도 클립보드에는 원문(#750 copy 처리)", () => {
    const uninstall = installCopyClean(document);
    try {
      const el = draw(<ListTile>{withJoiners("D-12")}</ListTile>);
      const tile = el.querySelector("[data-slot=list-tile]")!;
      const range = document.createRange();
      range.selectNodeContents(tile);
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
      tile.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(store.get("text/plain")).toBe("D-12");
      expect(store.get("text/html")).not.toMatch(/\u2060/);
    } finally {
      uninstall();
    }
  });
});

describe("쉼표 뒤 끊을 자리 — aria-hidden U+200B 상자(읽는 이름 · 복사는 원문)", () => {
  // 쉼표 뒤 줄바꿈 자리는 구간 기호 뒤와 같은 aria-hidden U+200B 상자다. HTML 단어 끊기 요소는 크로미움이 내용으로 짓는 이름에
  // 띄어쓰기로 남겨 "1, 000, 000원" 이 되었다(크로미움 141 실측). 엔진 이름 · 클립보드 · 줄 모양 실측은 scripts/check-a11y-text.mjs.
  it.each(["1,000,000원", "−₩42,000", "Balance −₩1,234,567 left"])(
    "%s — 쉼표 뒤마다 aria-hidden 끊을 자리, 읽는 글 · 복사한 글은 원문",
    (text) => {
      const uninstall = installCopyClean(document);
      try {
        const el = draw(<p>{withCommaBreaks(text)}</p>).querySelector("p")!;
        const points = [...el.querySelectorAll("[data-comma-break]")];
        expect(points).toHaveLength(text.match(/\d,\d/g)!.length);
        for (const point of points) {
          expect(point.getAttribute("aria-hidden")).toBe("true");
          expect(point.textContent).toBe("\u200b");
        }
        expect(readable(el)).toBe(text);
        const range = document.createRange();
        range.selectNodeContents(el);
        const sel = document.getSelection()!;
        sel.removeAllRanges();
        sel.addRange(range);
        expect(sel.toString()).toContain("\u200b");
        const store = new Map<string, string>();
        const event = new Event("copy", { bubbles: true, cancelable: true });
        Object.defineProperty(event, "clipboardData", {
          value: {
            setData: (type: string, value: string) => store.set(type, value),
            getData: (type: string) => store.get(type) ?? "",
          },
        });
        el.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true);
        expect(store.get("text/plain")).toBe(text);
        expect(store.get("text/html")).not.toMatch(/[\u200b\u2060]/);
      } finally {
        uninstall();
      }
    },
  );
});

describe("크로미움 실측 — flex · grid 부모에서 전 갈림 → 후 한 줄, 글 상자 줄바꿈은 전 · 후 같다", () => {
  // (글, 부모, 전 줄, 후 줄)
  const CHROMIUM: [string, string, string[], string[]][] = [
    // 타일(ListTile 짜임) — 전은 grid 칸 셋이 세로로 서서 "D-" / "1", 숫자가 40 타일 아래로 삐져나왔다
    ["D-1", "tile", ["D-", "1"], ["D-1"]],
    ["D-12", "tile", ["D-", "12"], ["D-12"]],
    ["D-123", "tile", ["D-", "123"], ["D-123"]],
    ["D-1", "grid", ["D-", "1"], ["D-1"]],
    ["−₩1,000", "grid", ["−", "₩1,000"], ["−₩1,000"]],
    ["10-20일", "grid", ["10-", "20일"], ["10-20일"]],
    ["−₩1,234,567", "grid", ["−", "₩1,234,567"], ["−₩1,234,567"]],
    [
      "이체 1,000,000원 10-20일",
      "grid",
      ["이체", "1,000,000원", "10-", "20일"],
      ["이체 1,000,000원 10-20일"],
    ],
    // 글 상자(블록) — 덩이는 줄바꿈을 바꾸지 않는다
    ["−₩1,000", "p60", ["−₩1,00", "0"], ["−₩1,00", "0"]],
    ["−₩1,234,567", "p60", ["−₩1,", "234,567"], ["−₩1,", "234,567"]],
    [
      "이체 1,000,000원 10-20일",
      "p60",
      ["이체", "1,000,", "000원", "10-20일"],
      ["이체", "1,000,", "000원", "10-20일"],
    ],
    [
      "이체 1,000,000원 10-20일",
      "p120",
      ["이체 1,000,000원", "10-20일"],
      ["이체 1,000,000원", "10-20일"],
    ],
    ["1,234,567원", "p60", ["1,234,", "567원"], ["1,234,", "567원"]],
  ];

  it.each(CHROMIUM)("%s · %s — 후는 한 덩이", (text, parent, before, after) => {
    const bare = (s: string) => s.replace(/\s/g, "");
    expect(bare(before.join(""))).toBe(bare(text));
    expect(bare(after.join(""))).toBe(bare(text));
    if (parent.startsWith("p")) {
      // 글 상자 — 줄바꿈은 전과 같다
      expect(after).toEqual(before);
    } else {
      // flex · grid · 타일 — 후는 한 줄, 전은 조각마다 갈렸다
      expect(after).toEqual([text]);
      expect(before.length).toBeGreaterThan(1);
    }
  });
});

// 숫자 구간 — groo-design #319(DESIGN.md 줄바꿈 절 "구간은 구간 기호 뒤에서 먼저 넘깁니다"). 줄 차례는 띄어쓰기 → 구간 기호 뒤 → 쉼표 뒤
// (숫자 하나가 칸보다 길 때만) → 칸 끝. 크로미움 실측 표는 table-pagination-range.test.tsx 에 있다.
describe("숫자 구간 — 구간 기호 뒤 끊을 자리가 쉼표 뒤보다 먼저(groo-design #319)", () => {
  const RANGES = [
    "6,172,701\u20136,172,800",
    "6,172,701~6,172,800",
    "범위 6,172,701~6,172,800 건",
  ];

  it.each(RANGES)(
    "%s — 기호 뒤에 aria-hidden 끊을 자리, 쉼표가 든 숫자는 쪽마다 원자 상자",
    (text) => {
      const el = draw(<p>{withCommaBreaks(text)}</p>).querySelector("p")!;
      const breaks = el.querySelectorAll("[data-range-break]");
      expect(breaks).toHaveLength(1);
      expect(breaks[0]!.getAttribute("aria-hidden")).toBe("true");
      expect(breaks[0]!.textContent).toBe("\u200b");
      // 기호는 앞쪽 상자 끝 — 앞 줄 끝에 남는다
      const sides = [...el.querySelectorAll("[data-range-side]")];
      expect(sides.map((s) => readable(s))).toEqual([
        text.match(/\d[\d,]*[~\u2013]/)![0],
        text.match(/(?<=[~\u2013])[\d,]+/)![0],
      ]);
      // 쉼표 뒤 자리는 쪽 상자 안에만 — 기호 뒤 자리와 같은 높이에 있지 않다
      const commaBreaks = el.querySelectorAll("[data-comma-break]");
      expect(commaBreaks.length).toBeGreaterThan(0);
      for (const point of commaBreaks) {
        expect(point.getAttribute("aria-hidden")).toBe("true");
        expect(point.closest("[data-range-side]")).not.toBeNull();
      }
      expect(readable(el)).toBe(text);
      expect(kids(el)).toHaveLength(1);
    },
  );

  it("앞뒤에 다른 말이 있으면 구간 낱말을 묶음 상자로(띄어쓰기에서 먼저), 금액 낱말은 그대로 금액 상자", () => {
    const el = draw(
      <p>{withCommaBreaks("Rows 6,172,701\u20136,172,800 of 9,000,000")}</p>,
    ).querySelector("p")!;
    const word = el.querySelector("[data-range-word]")!;
    expect(word.className).toContain("inline-block");
    expect(word.querySelectorAll("[data-range-side]")).toHaveLength(2);
    // 두 쪽 상자가 붙어 이름에 경계 띄어쓰기가 끼므로 보이는 상자는 aria-hidden, 이름은 바로 앞 원문 한 벌(sr-only · select-none)
    expect(word.getAttribute("aria-hidden")).toBe("true");
    const twin = word.previousElementSibling!;
    expect(twin.hasAttribute("data-readable-text")).toBe(true);
    expect(twin.className).toBe("sr-only select-none");
    expect(twin.textContent).toBe("6,172,701\u20136,172,800");
    expect(stripInvisibleBreaks(word.textContent!)).toBe(twin.textContent);
    expect(
      [...el.querySelectorAll("[data-amount-word]")].map((n) => readable(n)),
    ).toEqual(["9,000,000"]);
    expect(readable(el)).toBe("Rows 6,172,701\u20136,172,800 of 9,000,000");
  });

  it("복사 — 끊을 자리 U+200B 는 클립보드에 남지 않는다(#750 copy 처리)", () => {
    const uninstall = installCopyClean(document);
    try {
      const el = draw(<p>{withCommaBreaks("1,231~1,240")}</p>).querySelector(
        "p",
      )!;
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = document.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(range);
      expect(sel.toString()).toContain("\u200b");
      const store = new Map<string, string>();
      const event = new Event("copy", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", {
        value: {
          setData: (type: string, value: string) => store.set(type, value),
          getData: (type: string) => store.get(type) ?? "",
        },
      });
      el.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      // 원문 한 벌(sr-only)은 글을 읽는 동안 display: none 으로 빠진다 — jsdom 은 배치가 없어 두 벌이 그대로 읽히므로
      // 글(text/plain)은 scripts/check-a11y-text.mjs 가 크로미움 · WebKit 에서 잰다(한 벌). 여기서는 서식(html)만 본다.
      expect(store.get("text/html")).not.toMatch(/\u200b/);
      expect(store.get("text/html")).not.toContain("data-readable-text");
      expect(store.get("text/html")).toContain("data-visual-text");
    } finally {
      uninstall();
    }
  });
});

describe("구간 기호는 앞 글자에 잇는다 — 줄 첫머리 · 혼자 한 줄에 오지 않는다(groo-design #319 · #320 · DESIGN.md 2859)", () => {
  // 크로미움 keep-all 은 한글(ID)과 "~"(AL) 사이를 끊을 자리로 둔다 — 앞쪽이 칸보다 넓어 상자 안에서 꺾이면 "10,000원" / "~" ·
  // "11월 29일" / "~" 가 됐다(크로미움 141 실측, scripts/check-a11y-text.mjs 3-4). 그 자리에 aria-hidden 잇기 상자(U+2060)를 둔다
  const joinerBeforeMark = (el: Element): boolean[] =>
    [...el.querySelectorAll("[data-joiner]")]
      .filter((j) => /^[~\u2013]/.test(j.nextSibling?.nodeValue ?? ""))
      .map((j) => j.getAttribute("aria-hidden") === "true");

  it.each([
    ["10,000원~50,000원", 1],
    ["한도 10,000,000원~50,000,000원", 1],
    ["3개월~6개월간 할인", 1],
    ["1일~30일", 1],
    ["10시~12시", 1],
    // 숫자 · 통화 뒤 "~" 와 en dash 는 줄바꿈 규칙이 이미 붙인다(NU × AL · × BA) — 잇지 않는다
    ["10kg\u201320kg", 0],
    ["6,172,701~6,172,800", 0],
    ["₩10,000\u2013₩50,000", 0],
    ["50%~100%", 0],
    ["11~20", 0],
  ] as const)("%s — 기호 앞 잇기 상자 %i개, 읽는 글은 원문", (text, n) => {
    const el = draw(<p>{withCommaBreaks(text)}</p>).querySelector("p")!;
    expect(joinerBeforeMark(el)).toEqual(Array(n).fill(true));
    expect(readable(el)).toBe(text);
  });

  it("날짜 구간 — 앞 날짜 상자 안 끝 글자에 기호를 잇는다(이름 · 복사는 원문 한 벌)", async () => {
    await i18n.changeLanguage("ko");
    const el = draw(
      <p>
        <DateRangeText start="11월 29일" end="12월 2일" />
      </p>,
    ).querySelector("p")!;
    const startBox = el.querySelector("[data-visual-text] > span")!;
    expect(joinerBeforeMark(startBox)).toEqual([true]);
    expect(stripInvisibleBreaks(startBox.textContent!)).toBe("11월 29일~");
    expect(el.querySelector("[data-readable-text]")!.textContent).toBe(
      "11월 29일~12월 2일",
    );
    // 닫는 괄호 · 숫자 뒤 기호는 잇지 않는다
    const paren = draw(
      <p>
        <DateRangeText start="10월 25일 (토)" end="10월 27일 (월)" />
      </p>,
    ).querySelector("p")!;
    expect(joinerBeforeMark(paren)).toEqual([]);
    await i18n.changeLanguage("en");
    const en = draw(
      <p>
        <DateRangeText start="Nov 29" end="Dec 2" />
      </p>,
    ).querySelector("p")!;
    expect(joinerBeforeMark(en)).toEqual([]);
  });
});
