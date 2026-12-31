// 이름 · 금액 아래에 막대가 있는 줄(많이 쓴 가맹점 TOP 5 · 고정 · 변동 카테고리) — 이름 옆에 들지 않으면 금액을 이름 아래 오른쪽 끝으로
// 내린다(progress.md "이름과 오른쪽 글은 양 끝"). 금액은 자르지 않는다 — 금액 하나가 줄보다 길 때만 쉼표 뒤에서 바뀐다(DESIGN.md 줄바꿈).
// jsdom 은 배치가 없어 줄 구조를 클래스로 본다. 실제 폭은 크로미움으로 쟀다(320 · 200% TOP 5: 전 52.5~316.8 → 후 줄 끝 296 안).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { stripInvisibleBreaks } from "@/shared/lib/copy-clean";
import type { StatsModel } from "./stats-model";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { MerchantsSection } = await import("./stats-parts");
const { FixedCategorySection } = await import("./fixed-parts");

const done = (data: unknown) => ({ data, isLoading: false, isError: false });
const model = {
  merchantQ: done({ merchants: [] }),
  topMerchants: [{ merchant: "쿠팡", totalAmount: 1_143_200_000, count: 5 }],
  rangeQ: done({
    categoryBreakdown: [
      {
        categoryRowId: 1,
        categoryName: "식비",
        totalAmount: 1_143_200_000,
        fixedAmount: 1_000,
        parentCategoryRowId: null,
        expenseType: "EXPENSE",
      },
    ],
  }),
  categoryById: new Map(),
} as unknown as StatsModel;

it.each([
  ["TOP 5", MerchantsSection],
  ["고정 · 변동 카테고리", FixedCategorySection],
])("%s — 내려간 금액은 오른쪽 끝, 줄보다 길면 쉼표 뒤", (_, Section) => {
  const host = document.createElement("div");
  const root = createRoot(host);
  act(() => root.render(<Section m={model} place="band" />));
  const amount = [...host.querySelectorAll("li span")].find(
    (el) => stripInvisibleBreaks(el.textContent ?? "") === "1,143,200,000원",
  )!;
  expect(amount).toBeDefined();
  const cls = amount.className.split(/\s+/);
  expect(cls).toEqual(
    expect.arrayContaining(["ms-auto", "max-w-full", "text-end"]),
  );
  expect(cls).not.toContain("whitespace-nowrap");
  expect(cls).not.toContain("shrink-0");
  expect(amount.querySelectorAll("[data-comma-break]")).toHaveLength(3);
  // 이름 최소 폭 8rem 은 줄 폭을 넘지 않는다 — 넘으면 긴 이름이 화면 밖으로 나간다(375 · 312%: 8rem 399 > 줄 288)
  expect(amount.previousElementSibling!.className.split(/\s+/)).toContain(
    "min-w-[min(8rem,100%)]",
  );
  act(() => root.unmount());
});
