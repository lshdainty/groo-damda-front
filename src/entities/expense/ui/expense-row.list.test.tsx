// 거래 줄 = ds List 줄(I-06 28) · 가림 카드는 호출부가 정한다(I-06 29)
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stripInvisibleBreaks } from "@/shared/lib/copy-clean";
import type { Expense } from "../model/types";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: { ns?: string }) => (o?.ns ? `${o.ns}:${k}` : k),
    i18n: { language: "ko" },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

const { ExpenseRow } = await import("./expense-row");
const { setHiddenCardsLocal } =
  await import("@/shared/lib/groo/hide-amounts-core");

const base: Expense = {
  rowId: 1,
  categoryRowId: 11,
  categoryName: "식비",
  assetRowId: 9,
  assetName: "통장",
  expenseType: "EXPENSE",
  amount: 1_234_567_890,
  description: null,
  merchant: "카페 · 간식 · 디저트 모임 지출 항목이 아주 긴 가게",
  expenseDate: "2026-08-20T10:00:00",
  paymentMethod: "CARD",
  installmentMonths: null,
  refundedAt: null,
  refundTransferRowId: null,
  originalAmount: null,
  originalCurrency: null,
  exchangeRate: null,
  calendarEventRowId: null,
  todoRowId: null,
  autoSource: null,
  createAt: "2026-09-14T10:00:00",
  modifyAt: "2026-09-14T10:00:00",
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => setHiddenCardsLocal([]));
  act(() => root.unmount());
  container.remove();
});

const render = (e: Expense, props: object = {}) =>
  act(() => root.render(<ExpenseRow expense={e} {...props} />));
const q = (sel: string) => container.querySelector<HTMLElement>(sel);

// 읽는 이름 — 보조 기술이 읽는 글(aria-hidden 은 뺀다)
function spoken(el: Node): string {
  if (el.nodeType === Node.TEXT_NODE) return el.textContent ?? "";
  if (el instanceof Element && el.getAttribute("aria-hidden") === "true")
    return "";
  return Array.from(el.childNodes).map(spoken).join("");
}

describe("거래 줄 — 읽는 이름(DW-17)", () => {
  it("줄 버튼은 제목, 카테고리, 시각으로 조각마다 끊긴다 — 제목 · 설명이 붙지 않고 빈 조각이 없다", () => {
    render(
      { ...base, merchant: null, categoryName: "교통", assetName: null },
      { onClick: () => {} },
    );
    const name = spoken(q("button")!);
    expect(name).toMatch(/^교통, 교통, \S+/);
    expect(name).not.toMatch(/교통교통|, ,|· ,/);
  });

  it("금액은 버튼 밖 뒤 붙이개라 줄 버튼 다음에 따로 읽힌다(list.md ARIA — 웹은 값이 버튼 밖)", () => {
    render({ ...base, amount: 9_000 }, { onClick: () => {} });
    expect(spoken(q("button")!)).not.toContain("9,000");
    expect(
      stripInvisibleBreaks(q("[data-slot=list-suffix]")!.textContent!),
    ).toContain("9,000");
  });
});

describe("거래 줄 — ds List", () => {
  it("제목은 줄을 바꾸고(말줄임 0) 설명만 한 줄 말줄임이다", () => {
    render({ ...base, amount: 1_234_567 });
    expect(q("[data-slot=list-title]")?.textContent).toContain("아주 긴 가게");
    expect(q("[data-slot=list-title]")?.innerHTML).not.toContain("truncate");
    expect(q("[data-slot=tag-group]")?.className).toContain(
      "whitespace-nowrap",
    );
    // 말줄임은 글 칸(grid) 안의 글 상자가 한다(tag-group, groo-design#344)
    expect(q("[data-slot=tag-group-item-label] > span")?.className).toContain(
      "truncate",
    );
  });

  it("값은 금액 길이와 상관없이 늘 뒤 붙이개(오른쪽)에 둔다 — 값 길이로 내리지 않는다(list.md:136 · :146)", () => {
    render(base);
    const suffix = q("[data-slot=list-suffix]");
    expect(stripInvisibleBreaks(suffix!.textContent!)).toContain(
      "1,234,567,890",
    );
    expect(q("[data-slot=list-detail]")?.textContent).not.toContain(
      "1,234,567,890",
    );
    // 호출자가 right 를 주면 그대로 오른쪽
    render(base, { right: <b>R</b> });
    expect(q("[data-slot=list-suffix]")?.textContent).toBe("R");
  });

  // tag-group.md:62 "말줄임으로 줄이는 것은 이름 항목(카테고리 · 계좌 · 태그)뿐" — 카테고리도 줄어든다. 같은 문서 :158 의 예 코드(shrink 0)는
  // 본문과 어긋난다(디자인시스템 판정 J1: 제품 1 이 맞다). 0 이면 긴 카테고리가 칸을 먼저 채워 시각이 잘렸다(5b0401b0)
  it("설명이 줄어드는 정도 — 카테고리 1 · 계좌 2 · 시각 0(이름 항목만 줄어든다)", () => {
    render(base);
    const shrinks = Array.from(
      container.querySelectorAll<HTMLElement>("[data-slot=tag-group-item]"),
    ).map((e) => e.style.flexShrink);
    expect(shrinks).toEqual(["1", "2", "0"]);
  });

  it("앞 타일 40 · 모서리 r3 · 줄 전체가 버튼", () => {
    render(base, { onClick: () => {} });
    expect(q("[data-slot=list-tile]")?.className).toMatch(
      /size-x10.*rounded-r3/,
    );
    expect(q("button[data-slot=list-body]")).not.toBeNull();
  });

  it("지출 금액은 fg-neutral, 수입만 fg-brand + 부호", () => {
    render({ ...base, amount: 54_000 });
    expect(q("[data-slot=list-suffix] span")?.className).toContain(
      "text-fg-neutral",
    );
    render({ ...base, amount: 54_000, expenseType: "INCOME" });
    const amt = q("[data-slot=list-suffix] span");
    expect(amt?.className).toContain("text-fg-brand");
    expect(amt?.textContent).toContain("+");
  });

  it("환불 줄은 흐림(opacity) 없이 금액만 subtle + 취소선", () => {
    render({ ...base, amount: 54_000, refundedAt: "2026-08-21T10:00:00" });
    expect(container.innerHTML).not.toContain("opacity-60");
    expect(q("[data-slot=list-suffix] span")?.className).toContain(
      "text-fg-neutral-subtle",
    );
    expect(container.querySelector(".line-through")).not.toBeNull();
  });
});

describe("고정 배지 — 번역 키는 expense 네임스페이스에 있다(7a026206 를 잠근다)", () => {
  it("고정 거래는 expense:fixed.badge 로 찾는다(common 에서 찾으면 키 이름이 그대로 보인다)", () => {
    render({ ...base, isFixed: true });
    expect(container.textContent).toContain("expense:fixed.badge");
    expect(container.textContent).not.toMatch(/(^|[^:])fixed\.badge/);
  });
});

describe("가림 카드(I-06 29)", () => {
  it("home.todaySpend 만 켜면 홈 줄은 가려지고 가계부 줄은 그대로다", () => {
    act(() => setHiddenCardsLocal(["home.todaySpend"]));
    render(base, { maskCard: "home.todaySpend" });
    expect(container.textContent).toContain("••••");
    render(base);
    expect(container.textContent).not.toContain("••••");
  });

  it("ledger.txList 만 켜면 가계부 줄은 가려지고 홈 줄은 보인다", () => {
    act(() => setHiddenCardsLocal(["ledger.txList"]));
    render(base);
    expect(container.textContent).toContain("••••");
    render(base, { maskCard: "home.todaySpend" });
    expect(container.textContent).not.toContain("••••");
  });
});

describe("아래 줄 — 계좌가 없으면 그 조각을 뺀다 (I-wrap-b1 ε · 앱 α 검수)", () => {
  const items = () =>
    [...container.querySelectorAll("[data-slot=tag-group-item-label]")].map(
      (e) => e.textContent,
    );
  it('계좌가 있으면 "식비 · 통장 · 시각"', () => {
    render(base);
    expect(items()).toHaveLength(3);
    expect(items()[1]).toBe("통장");
  });
  it.each([null, "", "  "])(
    '계좌가 %j 이면 "식비 · 시각" — "-" · 빈 조각을 찍지 않는다',
    (assetName) => {
      render({ ...base, assetName: assetName as string | null });
      expect(items()).toHaveLength(2);
      expect(items()[0]).toBe("식비");
      expect(items()).not.toContain("-");
      expect(container.textContent).not.toMatch(/·\s*-\s*·/);
    },
  );
});
