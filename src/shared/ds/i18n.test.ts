// ds 부품의 기본 글 — 한국어(초기화 전 · 기본)와 영어(Intl 형식 포함). 부품 안에 한국어 상수를 두지 않는다(01-043).
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import i18next from "i18next";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import enDs from "@/locales/en/ds.json";
import koDs from "@/locales/ko/ds.json";

import {
  datePickerLabels,
  formatDateValue,
  formatRangeValue,
} from "./date-picker";
import {
  asOneChunk,
  dsMoney,
  dsMoneyText,
  DateRangeText,
  dsText,
  joinMetaNodes,
  META_SEPARATOR,
  MetaSeparator,
  splitAmountWords,
  withCommaBreaks,
  withTrailingMetaHead,
} from "./i18n";
import { formatTimeValue, timePickerLabels } from "./time-picker";

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);
const TODAY = d(2026, 10, 16);

describe("ds 글 — 한국어(초기화 전)", () => {
  it("로케일 문구가 없는 환경에서도 한국어 원본이 나온다", () => {
    expect(dsText("common.close")).toBe("닫기");
    expect(dsText("pagination.status", { current: 2, total: 9 })).toBe(
      "2페이지, 전체 9페이지",
    );
  });
  it("돈 · 시각 · 날짜", () => {
    expect(dsMoney(1234567)).toBe("1,234,567원");
    expect(formatTimeValue({ hour: 15, minute: 0 })).toBe("오후 3:00");
    expect(formatDateValue(d(2026, 10, 15), TODAY)).toBe("10월 15일 (목)");
    expect(datePickerLabels().weekdays[0]).toBe("일");
  });
});

describe("ds 글 — 수 맞춤(복수형)", () => {
  it("한국어(초기화 전)는 수와 상관없이 같은 글이다", () => {
    expect(dsText("inputOtp.placeholder", { count: 1 })).toBe("1자리 숫자");
    expect(dsText("inputOtp.placeholder", { count: 6 })).toBe("6자리 숫자");
    expect(dsText("iconPicker.results", { count: 1 })).toBe("검색 결과 1개");
    expect(dsText("attachment.addedPhotos", { count: 1 })).toBe(
      "사진 1장을 붙였어요.",
    );
    expect(dsText("attachment.addedFiles", { count: 0 })).toBe(
      "파일 0개를 붙였어요.",
    );
  });
});

describe("ds 글 — 영어", () => {
  beforeAll(async () => {
    await i18next.init({
      lng: "en",
      fallbackLng: "ko",
      ns: ["ds"],
      defaultNS: "ds",
      keySeparator: false,
      interpolation: { escapeValue: false },
      resources: { en: { ds: enDs }, ko: { ds: koDs } },
    });
  });
  afterAll(async () => {
    await i18next.changeLanguage("ko");
  });

  it("접근성 이름 · 보이는 글이 영어다", () => {
    expect(dsText("common.close")).toBe("Close");
    expect(dsText("bottomNavigation.label")).toBe("Main menu");
    expect(dsText("pagination.status", { current: 2, total: 9 })).toBe(
      "Page 2 of 9",
    );
    expect(timePickerLabels().am).toBe("AM");
  });
  it("복수형 — 1 은 단수, 0 · 2 이상은 복수(inputOtp.placeholder · iconPicker.results · attachment.added*)", () => {
    expect(dsText("inputOtp.placeholder", { count: 1 })).toBe("1\u00a0digit");
    expect(dsText("inputOtp.placeholder", { count: 6 })).toBe("6\u00a0digits");
    expect(dsText("iconPicker.results", { count: 1 })).toBe("1\u00a0result");
    expect(dsText("iconPicker.results", { count: 0 })).toBe("0\u00a0results");
    expect(dsText("iconPicker.results", { count: 2 })).toBe("2\u00a0results");
    expect(dsText("attachment.addedPhotos", { count: 1 })).toBe(
      "Added 1\u00a0photo.",
    );
    expect(dsText("attachment.addedPhotos", { count: 2 })).toBe(
      "Added 2\u00a0photos.",
    );
    expect(dsText("attachment.addedFiles", { count: 1 })).toBe(
      "Added 1\u00a0file.",
    );
    expect(dsText("attachment.addedFiles", { count: 0 })).toBe(
      "Added 0\u00a0files.",
    );
    expect(dsText("attachment.addedItems", { count: 1 })).toBe(
      "Added 1\u00a0item.",
    );
    expect(dsText("attachment.addedItems", { count: 3 })).toBe(
      "Added 3\u00a0items.",
    );
  });
  it("돈은 ₩1,234,567, 시각은 3:00 PM, 날짜는 Thu, Oct 15", () => {
    expect(dsMoney(1234567)).toBe("₩1,234,567");
    expect(formatTimeValue({ hour: 15, minute: 0 })).toBe("3:00\u00a0PM");
    expect(formatDateValue(d(2026, 10, 15), TODAY)).toBe("Thu, Oct 15");
    expect(formatDateValue(d(2027, 1, 3), TODAY)).toBe("Sun, Jan 3, 2027");
  });
  it("기간은 en dash 로 잇는다(구간 기호는 로케일 문구) — 같은 달이면 끝은 날짜만", () => {
    expect(
      formatRangeValue({ start: d(2026, 10, 1), end: d(2026, 10, 31) }, TODAY),
    ).toBe("Oct 1–31");
    expect(
      formatRangeValue({ start: d(2026, 10, 29), end: d(2026, 11, 4) }, TODAY),
    ).toBe("Oct 29–Nov 4");
    expect(
      formatRangeValue({ start: d(2026, 12, 28), end: d(2027, 1, 3) }, TODAY),
    ).toBe("Dec 28, 2026–Jan 3, 2027");
    expect(datePickerLabels().rangeSeparator).toBe("–");
  });
  it("요일 · 달 이름이 영어다", () => {
    const labels = datePickerLabels();
    expect(labels.weekdaysLong[0]).toBe("Sunday");
    expect(labels.month(2026, 10)).toBe("October 2026");
    expect(labels.presetNames.thisWeek).toBe("This week");
  });
});

describe("금액 줄바꿈 — 쉼표 뒤에서만(03-D 결정 2 B)", () => {
  const html = (node: ReturnType<typeof withCommaBreaks>) =>
    renderToStaticMarkup(createElement(Fragment, null, node));
  /** 쉼표 뒤 끊을 자리 — aria-hidden 상자 안 U+200B */
  const BREAK = '<span aria-hidden="true" data-comma-break="">\u200b</span>';
  /** 읽는 글 — aria-hidden 상자를 뺀 글(엔진이 이름에 넣는 글) */
  const readable = (el: Element) => {
    const copy = el.cloneNode(true) as Element;
    copy.querySelectorAll("[aria-hidden=true]").forEach((n) => n.remove());
    return copy.textContent;
  };
  it("세 자리 묶음 사이 쉼표 뒤마다 aria-hidden 끊을 자리(U+200B)를 넣는다 — 읽는 글은 그대로", () => {
    // 조각이 여럿이면 한 덩이(<span data-text-run>)로 싼다 — flex · grid 부모 바로 아래에서도 한 칸
    expect(html(withCommaBreaks("−123,456,789,012원"))).toBe(
      `<span data-text-run="">−123,${BREAK}456,${BREAK}789,${BREAK}012원</span>`,
    );
    // 끊을 자리는 aria-hidden — 읽는 이름에 남지 않는다. 복사한 글에서는 copy 처리가 U+200B 를 뺀다(copy-clean.test)
    const el = document.createElement("span");
    el.innerHTML = html(withCommaBreaks("−123,456,789,012원"));
    expect(readable(el)).toBe("−123,456,789,012원");
  });
  it("줄바꿈 자리를 HTML 단어 끊기 요소로 내지 않는다 — 크로미움은 그것을 이름에 띄어쓰기로 남긴다", () => {
    for (const text of [
      "−123,456,789,012원",
      "이체 1,000,000원 10-20일",
      "6,172,701–6,172,800",
      "Rows 6,172,701–6,172,800 of 9,000,000",
    ]) {
      const el = document.createElement("span");
      el.innerHTML = html(withCommaBreaks(text));
      const tags = new Set(
        [...el.querySelectorAll("*")].map((n) => n.localName),
      );
      expect([...tags].sort()).toEqual(["span"]);
      expect(readable(el)).toBe(text);
    }
  });
  it("쉼표가 없거나 숫자 사이가 아니면 글 그대로 — 글 값(이메일 · 문장)은 건드리지 않는다", () => {
    expect(html(withCommaBreaks("4,500원"))).toBe(
      `<span data-text-run="">4,${BREAK}500원</span>`,
    );
    expect(withCommaBreaks("500원")).toBe("500원");
    expect(withCommaBreaks("서울, 강남")).toBe("서울, 강남");
    expect(withCommaBreaks("groo@example.com")).toBe("groo@example.com");
    const node = createElement("b", null, "1,234원");
    expect(withCommaBreaks(node)).toBe(node);
  });
  it("dsMoneyText 는 dsMoney 와 같은 글에 끊을 자리만 더한다", () => {
    const el = document.createElement("span");
    el.innerHTML = html(dsMoneyText(1234567));
    expect(readable(el)).toBe(dsMoney(1234567));
    expect(html(dsMoneyText(1234567))).toBe(
      `<span data-text-run="">1,${BREAK}234,${BREAK}567원</span>`,
    );
  });
  it("앞뒤에 다른 말이 있으면 금액 낱말을 상자로 싸 통째로 넘긴다 — 탐욕 채움(이체 1,000, / 000원) 방지", () => {
    const out = html(withCommaBreaks("이체 1,000,000원"));
    expect(out).toContain('<span data-amount-word="" class="inline-block');
    expect(out).toContain(`1,${BREAK}000,${BREAK}000원</span>`);
    expect(out.startsWith('<span data-text-run="">이체 <span')).toBe(true);
    const el = document.createElement("span");
    el.innerHTML = out;
    expect(readable(el)).toBe("이체 1,000,000원");
  });
  it("금액 뒤 공백은 상자 밖에 둔다 — 영어 · 여러 낱말", () => {
    const out = html(withCommaBreaks("Fee ₩1,000,000 total"));
    expect(out).toContain("</span> total");
    const el = document.createElement("span");
    el.innerHTML = out;
    expect(readable(el)).toBe("Fee ₩1,000,000 total");
  });
  it("splitAmountWords — 금액 낱말만 amount, 공백은 앞 글에 붙는다", () => {
    expect(splitAmountWords("이체 1,000,000원  한도")).toEqual([
      { text: "이체 ", amount: false },
      { text: "1,000,000원  ", amount: true },
      { text: "한도", amount: false },
    ]);
    expect(splitAmountWords("")).toEqual([]);
    expect(splitAmountWords("서울, 강남")).toEqual([
      { text: "서울, ", amount: false },
      { text: "강남", amount: false },
    ]);
  });
  it("U+00A0 은 낱말을 가르지 않는다 — 영어 수와 단위(1,234 shares)는 금액 낱말 한 덩어리", () => {
    expect(splitAmountWords("Buy 1,234\u00a0shares today")).toEqual([
      { text: "Buy ", amount: false },
      { text: "1,234\u00a0shares ", amount: true },
      { text: "today", amount: false },
    ]);
    const el = document.createElement("span");
    el.innerHTML = html(withCommaBreaks("Buy 1,234\u00a0shares today"));
    // 단위가 금액 상자 안에 있다 — 상자와 단위 사이가 갈릴 수 없다
    expect(readable(el.querySelector("[data-amount-word]")!)).toBe(
      "1,234\u00a0shares",
    );
    expect(readable(el)).toBe("Buy 1,234\u00a0shares today");
  });
});

describe("요소 메타 줄 구분 — MetaSeparator · joinMetaNodes", () => {
  it('구분 조각은 "\\u00a0·" nowrap + 뒤 띄어쓰기 normal — 글은 META_SEPARATOR 그대로', () => {
    expect(renderToStaticMarkup(createElement(MetaSeparator))).toBe(
      '<span data-meta-separator="" class="whitespace-nowrap">\u00a0·<span class="whitespace-normal"> </span></span>',
    );
    const host = document.createElement("div");
    host.innerHTML = renderToStaticMarkup(createElement(MetaSeparator));
    expect(host.textContent).toBe(META_SEPARATOR);
  });

  it("요소 항목을 구분 조각으로 잇고 빈 항목은 뺀다(숫자 0 은 남긴다)", () => {
    const host = document.createElement("div");
    host.innerHTML = renderToStaticMarkup(
      joinMetaNodes([
        "종일",
        null,
        createElement("b", { key: "r" }, "11월 29일~12월 2일"),
        "",
        false,
        0,
        undefined,
      ]),
    );
    expect(host.textContent).toBe(
      `종일${META_SEPARATOR}11월 29일~12월 2일${META_SEPARATOR}0`,
    );
    expect(host.querySelectorAll("[data-meta-separator]")).toHaveLength(2);
    expect(
      host
        .querySelector("b")
        ?.nextElementSibling?.hasAttribute("data-meta-separator"),
    ).toBe(true);
  });

  it('상자로 끝나는 항목 뒤 "\\u00a0·" 는 상자 안 끝(aria-hidden), 띄어쓰기 · 읽는 구분은 상자 밖 — 읽는 이름은 그대로', () => {
    // 상자 밖 "·" 는 상자가 칸 폭을 다 쓸 때 크로미움은 다음 줄에 홀로, WebKit 은 칸 밖으로 보낸다(groo-design #326 실측, 상자 안 끝 구분 판정)
    const host = document.createElement("div");
    // 읽는 이름 — aria-hidden 을 뺀 글
    const spoken = (el: Element): string =>
      [...el.childNodes]
        .map((n) =>
          n.nodeType === Node.TEXT_NODE
            ? n.textContent
            : (n as Element).getAttribute("aria-hidden") === "true"
              ? ""
              : spoken(n as Element),
        )
        .join("");
    host.innerHTML = renderToStaticMarkup(
      joinMetaNodes([
        "종일",
        createElement(DateRangeText, { start: "11월 29일", end: "12월 2일" }),
        "우리 가족",
      ]),
    );
    const cell = host.querySelector<HTMLElement>("[data-box-cell]")!;
    expect(cell.children).toHaveLength(1);
    const box = cell.children[0] as HTMLElement;
    expect(box.className).toContain("inline-block");
    expect(box.textContent).toBe("12월 2일\u00a0·");
    const head = box.lastElementChild!;
    expect(head.hasAttribute("data-meta-separator")).toBe(true);
    expect(head.getAttribute("aria-hidden")).toBe("true");
    expect(head.className).toBe("whitespace-nowrap");
    // 상자 밖 — 읽는 구분(sr-only) · 뒤 띄어쓰기(normal)
    const range = host.querySelector("[data-slot=date-range-text]")!;
    const readable = range.nextElementSibling!;
    expect(readable.className).toBe("sr-only select-none");
    expect(readable.textContent).toBe("\u00a0·");
    expect(readable.nextElementSibling!.className).toBe("whitespace-normal");
    expect(readable.nextElementSibling!.textContent).toBe(" ");
    expect(spoken(host)).toBe(
      `종일${META_SEPARATOR}11월 29일~12월 2일${META_SEPARATOR}우리 가족`,
    );
    // 금액 상자(withCommaBreaks)로 끝나는 항목도 같은 짜임
    host.innerHTML = renderToStaticMarkup(
      joinMetaNodes([withCommaBreaks("연회비 15,000원"), "실적"]),
    );
    const amount = host.querySelector("[data-amount-word]")!;
    expect(amount.textContent!.replace(/\u200b/g, "")).toBe("15,000원\u00a0·");
    expect(spoken(host)).toBe(`연회비 15,000원${META_SEPARATOR}실적`);
    // 끝 항목 · 글로 끝나는 항목은 상자 안에 넣지 않는다
    host.innerHTML = renderToStaticMarkup(
      joinMetaNodes([
        "종일",
        createElement(DateRangeText, { start: "11월 29일", end: "12월 2일" }),
      ]),
    );
    expect(host.querySelectorAll("[data-meta-separator]")).toHaveLength(1);
    expect(
      host.querySelector("[data-box-cell] [data-meta-separator]"),
    ).toBeNull();
  });

  it("withTrailingMetaHead — 끝이 원자 상자일 때만 넣는다(글 · 알 수 없는 부품이면 null)", () => {
    expect(withTrailingMetaHead("연회비 15,000원")).toBeNull();
    expect(withTrailingMetaHead(withCommaBreaks("15,000원"))).toBeNull(); // 금액 하나뿐 — 상자 없음
    expect(withTrailingMetaHead(withCommaBreaks("15,000원 이상"))).toBeNull(); // 글로 끝남
    const Unknown = () => null;
    expect(withTrailingMetaHead(createElement(Unknown))).toBeNull();
    const host = document.createElement("div");
    host.innerHTML = renderToStaticMarkup(
      createElement(
        Fragment,
        null,
        withTrailingMetaHead(
          withCommaBreaks("국내 10,000원 해외 12,000원"),
          "text-fg-disabled",
        ),
      ),
    );
    const boxes = host.querySelectorAll("[data-amount-word]");
    expect(boxes[0]!.querySelector("[data-meta-separator]")).toBeNull();
    const head = boxes[1]!.lastElementChild!;
    expect(head.className).toBe("whitespace-nowrap text-fg-disabled");
    expect(head.textContent).toBe("\u00a0·");
  });

  it("asOneChunk — 이름 붙은 값은 한 상자, 뒤에 항목이 오면 구분 머리는 상자 안 끝", () => {
    const host = document.createElement("div");
    host.innerHTML = renderToStaticMarkup(
      joinMetaNodes([asOneChunk("총자산 포함 예"), "메모"]),
    );
    const box = host.querySelector("[data-chunk]")!;
    expect(box.textContent).toBe("총자산 포함 예\u00a0·");
    expect(box.className).toContain("inline-block max-w-full");
    // 마지막 항목에는 구분이 없다
    host.innerHTML = renderToStaticMarkup(
      joinMetaNodes(["메모", asOneChunk("총자산 포함 예")]),
    );
    expect(host.querySelector("[data-chunk]")!.textContent).toBe(
      "총자산 포함 예",
    );
  });

  it("항목이 하나면 구분이 없다", () => {
    expect(renderToStaticMarkup(joinMetaNodes([null, "회사"]))).toBe("회사");
  });
});
