// 반복 거래 상세(I-20 D 24 · 25) — 바닥은 [일시정지][수정] 둘, 삭제는 바닥이 아니라 머리 ⋮ 메뉴. 쉬는 중이면 [다시 켜기].
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RecurringTransaction } from "@/entities/recurring-transaction";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      o ? `${k}${JSON.stringify(o)}` : k,
    i18n: { language: "ko" },
  }),
  Trans: ({ i18nKey }: { i18nKey: string }) => <span>{i18nKey}</span>,
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

const { RecurringDetailDialog } = await import("./RecurringDetailDialog");

const item = (o: Partial<RecurringTransaction> = {}): RecurringTransaction => ({
  rowId: 1,
  userRowId: 1,
  categoryRowId: null,
  categoryName: "교육",
  assetRowId: 3,
  assetName: "주거래",
  toAssetRowId: null,
  toAssetName: null,
  fee: null,
  interestAmount: null,
  sourceExpenseRowId: null,
  expenseType: "EXPENSE",
  amount: 234_560,
  description: null,
  merchant: "관리비",
  paymentMethod: "CARD",
  frequency: "MONTHLY",
  intervalValue: 1,
  dayOfWeek: null,
  dayOfMonth: 25,
  executionTime: "09:00:00",
  startDate: "2026-01-25",
  endDate: null,
  maxOccurrences: null,
  executedCount: 9,
  nextExecutionDate: "2026-11-25",
  lastExecutedAt: null,
  isActive: "Y",
  autoLog: true,
  notifyDayBefore: false,
  createAt: "2026-01-01T00:00:00",
  modifyAt: "2026-01-01T00:00:00",
  ...o,
});

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
  window.history.replaceState(null, "");
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  document.body.removeAttribute("style");
  await new Promise((r) => setTimeout(r, 50));
});

const show = (
  it: RecurringTransaction,
  handlers: Record<string, () => void> = {},
) =>
  act(() =>
    root.render(
      <RecurringDetailDialog
        item={it}
        categories={[]}
        onClose={() => {}}
        onEdit={handlers.edit ?? (() => {})}
        onToggle={handlers.toggle ?? (() => {})}
        onDelete={handlers.del ?? (() => {})}
      />,
    ),
  );
const buttons = () =>
  [...document.body.querySelectorAll<HTMLButtonElement>("button")].map(
    (b) => b.textContent?.trim() ?? "",
  );

describe("반복 거래 상세", () => {
  it("제목은 '반복 거래 상세' · 바닥은 [일시정지][수정] · 삭제 단추는 바닥에 없다", () => {
    show(item());
    expect(document.body.textContent).toContain("detailTitle");
    expect(buttons()).toContain("pause");
    expect(buttons()).toContain("edit");
    expect(buttons()).not.toContain("delete");
  });

  it("쉬는 중이면 [일시정지] 가 [다시 켜기] 로 바뀌고 다음 예정일 묶음이 없다", () => {
    show(item({ isActive: "N" }));
    expect(buttons()).toContain("resume");
    expect(buttons()).not.toContain("pause");
    expect(document.body.textContent).not.toContain("nextDatesTitle");
    expect(document.body.textContent).toContain("sentencePaused");
  });

  it("끝남이면 끝남 문장 · 다음 예정일 묶음 없음", () => {
    // 서버가 횟수를 채우며 만드는 상태 — isActive=N
    show(item({ maxOccurrences: 9, executedCount: 9, isActive: "N" }));
    expect(document.body.textContent).toContain("sentenceFinished");
    expect(document.body.textContent).not.toContain("sentencePaused");
    expect(buttons()).not.toContain("resume");
    expect(buttons()).not.toContain("pause");
    expect(document.body.textContent).not.toContain("nextDatesTitle");
  });

  it("금액은 지출 '−' · 수입 '+' · 0 이면 부호 없이 '0원'", () => {
    const amountText = () =>
      document.body.querySelector("p.text-t9")?.textContent ?? "";
    show(item());
    expect(amountText()).toBe("−234,560원");
    show(item({ expenseType: "INCOME" }));
    expect(amountText()).toBe("+234,560원");
    show(item({ amount: 0 }));
    expect(amountText()).toBe("0원");
    show(item({ expenseType: "INCOME", amount: 0 }));
    expect(amountText()).toBe("0원");
  });

  it("[일시정지] 를 누르면 onToggle", () => {
    const toggle = vi.fn();
    show(item(), { toggle });
    const b = [
      ...document.body.querySelectorAll<HTMLButtonElement>("button"),
    ].find((x) => x.textContent?.includes("pause"))!;
    act(() => b.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(toggle).toHaveBeenCalledTimes(1);
  });

  // 반복이 지운 계좌를 가리킬 때 — 이름은 그대로, 옆에 "삭제됨" 배지(badge.md · warning · medium)
  const badges = () =>
    [...document.body.querySelectorAll('[data-slot="badge"]')].map(
      (b) => b.textContent?.trim() ?? "",
    );

  it("지운 결제 계좌는 이름 옆에 '삭제됨' 배지 — 지우지 않은 계좌는 배지가 없다", () => {
    show(item({ assetDeleted: true }));
    expect(document.body.textContent).toContain("주거래");
    expect(badges()).toEqual(["deletedAssetBadge"]);
    show(item({ assetDeleted: false }));
    expect(badges()).toEqual([]);
  });

  it("이체 — 지운 받는 계좌에만 배지가 붙는다", () => {
    show(
      item({
        expenseType: "TRANSFER",
        assetName: "주거래",
        toAssetRowId: 4,
        toAssetName: "적금",
        toAssetDeleted: true,
      }),
    );
    const row = [...document.body.querySelectorAll("li")].find((li) =>
      li.textContent?.includes("적금"),
    )!;
    expect(row.textContent).toContain("deletedAssetBadge");
    expect(badges()).toEqual(["deletedAssetBadge"]);
  });
});

// QA254 — 지운 계좌를 쓰는 켜 둔 반복은 서버가 실행하지 않아 다음 날짜가 지난 날로 멈춰 있다. 그 날짜를 "다음 실행" 으로 보이지
// 않는다 — 문장은 주기 · 끝까지만, 다음 날짜 목록은 없다. 쉬는 중 · 끝남 · 지우지 않은 계좌는 그대로.
describe("지운 계좌에 막힌 반복 — 지난 날짜를 다음 실행으로 보이지 않는다", () => {
  const stale = { nextExecutionDate: "2026-10-25" };
  const sentence = () =>
    document.body.querySelector('[data-slot="recurring-sentence"]')
      ?.textContent ?? "";
  const nextDates = () =>
    document.body.querySelector('[data-slot="recurring-next-dates"]');

  for (const o of [
    { assetDeleted: true },
    {
      expenseType: "TRANSFER" as const,
      toAssetRowId: 4,
      toAssetName: "적금",
      toAssetDeleted: true,
    },
  ]) {
    it(`켜 둠 + ${"assetDeleted" in o ? "보내는" : "받는"} 계좌 지움 — sentenceNext · 다음 날짜 목록이 없다`, () => {
      show(item({ ...stale, ...o }));
      expect(sentence()).toContain("sentenceLead");
      expect(sentence()).not.toContain("sentenceNext");
      expect(nextDates()).toBeNull();
    });
  }

  it("지우지 않은 계좌는 그대로 — sentenceNext · 다음 날짜 목록", () => {
    show(item({ ...stale, assetDeleted: false }));
    expect(sentence()).toContain("sentenceNext");
    expect(nextDates()).not.toBeNull();
  });

  it("쉬는 중이면 그대로 쉬는 중 문장", () => {
    show(item({ ...stale, assetDeleted: true, isActive: "N" }));
    expect(sentence()).toContain("sentencePaused");
  });
});
