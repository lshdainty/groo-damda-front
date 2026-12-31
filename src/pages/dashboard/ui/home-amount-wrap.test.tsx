// 홈 카드의 금액이 칸보다 길면 잘리지 않고 쉼표 뒤에서 줄이 바뀐다(QA 2026-12-31, 375 · 312% · 320 · 200% 에서 "−1,143,200,000원" 오른쪽이 잘렸다).
// jsdom 은 레이아웃이 없어 끊을 자리와 줄바꿈 금지(nowrap)를 본다 — 실제 폭은 크로미움으로 쟀다.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Expense } from "@/entities/expense";
import { i18n } from "@/shared/i18n/config";
import { stripInvisibleBreaks } from "@/shared/lib/copy-clean";
import {
  HomeHead,
  MonthNote,
  MonthRows,
  TodayRows,
  TodayTotal,
} from "./home-parts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
afterAll(async () => {
  await i18n.changeLanguage("ko");
});

const AMOUNT = 1_143_200_000;
const tx = (expenseType: "INCOME" | "EXPENSE") =>
  ({
    rowId: expenseType === "INCOME" ? 1 : 2,
    categoryRowId: 1,
    categoryName: "식비",
    expenseType,
    amount: AMOUNT,
    merchant: "동네 마트",
    expenseDate: "2026-12-31T10:00:00",
  }) as Expense;

/** 금액 상자의 글을 쉼표 뒤 끊을 자리로 나눈 조각 — 줄바꿈 금지 안이면 끊을 자리가 먹지 않는다 */
const pieces = (box: Element) => {
  const marks = Array.from(box.querySelectorAll("[data-comma-break]"));
  for (const mark of marks) {
    // 가장 가까운 white-space 선언 — 원자 상자는 안을 normal 로 되돌린다
    const nearest = mark.closest(".whitespace-nowrap, .whitespace-normal");
    expect(nearest?.classList.contains("whitespace-nowrap") ?? false).toBe(
      false,
    );
  }
  const copy = box.cloneNode(true) as Element;
  copy
    .querySelectorAll("[data-comma-break]")
    .forEach((mark) => mark.replaceWith("|"));
  return stripInvisibleBreaks(copy.textContent ?? "");
};

const CASES: {
  name: string;
  node: ReactNode;
  boxes: string;
  ko: string[];
  en: string[];
}[] = [
  {
    name: "이번 달 가계부 — 수입 · 지출",
    node: <MonthRows income={AMOUNT} expense={AMOUNT} />,
    boxes: "[data-slot=list-suffix]",
    ko: ["+1,|143,|200,|000원", "−1,|143,|200,|000원"],
    en: ["+₩1,|143,|200,|000", "−₩1,|143,|200,|000"],
  },
  {
    name: "이번 달 가계부 — 하루 평균",
    node: <MonthNote dailyAvg={AMOUNT} prevExpense={0} savingsPct={0} />,
    boxes: "p b",
    ko: ["1,|143,|200,|000원"],
    en: ["₩1,|143,|200,|000"],
  },
  {
    name: "오늘 쓴 돈 — 거래 줄",
    node: <TodayRows items={[tx("INCOME"), tx("EXPENSE")]} onOpen={() => {}} />,
    boxes: "[data-slot=list-suffix]",
    ko: ["+1,|143,|200,|000원", "−1,|143,|200,|000원"],
    en: ["+₩1,|143,|200,|000", "−₩1,|143,|200,|000"],
  },
];

describe("홈 카드 금액 — 칸보다 길면 쉼표 뒤에서만 줄이 바뀐다", () => {
  for (const c of CASES)
    for (const lng of ["ko", "en"] as const)
      it(`${c.name} · ${lng}`, async () => {
        await i18n.changeLanguage(lng);
        act(() => root.render(c.node));
        expect(
          Array.from(container.querySelectorAll(c.boxes)).map(pieces),
        ).toEqual(c[lng]);
      });

  it("하루 평균은 문장 속 금액이라 낱말째 다음 줄로 간다 — 줄보다 짧으면 쉼표에서 꺾지 않는다", async () => {
    await i18n.changeLanguage("ko");
    act(() =>
      root.render(
        <MonthNote dailyAvg={36_877_419} prevExpense={0} savingsPct={0} />,
      ),
    );
    const box = container.querySelector("p b [data-chunk]");
    expect(box?.className).toContain("inline-block");
    expect(
      stripInvisibleBreaks(container.querySelector("p")!.textContent!),
    ).toBe("하루 평균 36,877,419원 썼어요.");
  });
});

// 오늘 쓴 돈 머리 — 금액이 먼저다(card.md "금액 옆 동작은 금액이 먼저입니다"). 금액 상자의 폭이 글 한 줄 폭(max-content)이라 머리의 flex
// 줄바꿈이 [전체 보기] 를 아래 줄로 내리고, 쉼표 뒤 줄바꿈은 금액이 줄보다 길 때(max-w-full)만 남는다. 사이는 머리 8 + 금액 끝 4 = 12.
// 크로미움 실측(320 · 200%): 전 "−12, / 500원" · 버튼 옆 → 후 한 줄 · 버튼 아래.
it("오늘 쓴 돈 머리 — 금액 상자는 한 줄 폭을 지켜 버튼에 자리를 내주지 않는다", () => {
  act(() =>
    root.render(
      <HomeHead
        band
        list
        title="오늘 쓴 돈"
        suffix={<TodayTotal total={AMOUNT} />}
        action={{ label: "전체 보기", onClick: () => {} }}
      />,
    ),
  );
  const amount = Array.from(container.querySelectorAll("span")).find(
    (el) => stripInvisibleBreaks(el.textContent ?? "") === "−1,143,200,000원",
  )!;
  expect(amount.className.split(/\s+/)).toEqual(
    expect.arrayContaining(["w-max", "max-w-full", "shrink-0", "me-x1"]),
  );
  expect(pieces(amount)).toBe("−1,|143,|200,|000원");
});
