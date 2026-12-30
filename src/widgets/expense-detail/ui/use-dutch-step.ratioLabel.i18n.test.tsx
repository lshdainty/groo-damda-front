// 더치페이 비율 칸 — 칸에는 숫자만 둔다(사용자 결정 2026-12-16). 단위("몫" · "share")를 칸 안 뒤 글자로 두면 en "shares" 가
// 칸 폭 96 을 넘어 수가 잘렸고("2 share" 단수 문제도 함께), 칸 폭은 그대로 두기로 했다. 칸이 무엇인지는 칸 이름
// (fromTx.ratioLabel — ko "{{name}} 몫" · en "{{name}}'s share", 앱 dutchRatioLabel 과 같은 글)이 알린다 — 단위 붙이개가 없으니
// aria-describedby 로 단위가 따로 읽히지 않는다. 진짜 번역(ko · en)으로 본다.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/shared/i18n/config";
import type { Expense } from "@/entities/expense";
import { setupDetailDom } from "./test-utils";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("@/features/dutch-pay", () => ({
  useCreateDutchPay: () => ({ mutateAsync: async () => ({}), error: null }),
}));
vi.mock("@/features/expense", () => ({
  useExpenseCategories: () => ({
    data: [],
    isPending: false,
    isError: false,
    refetch: async () => ({ data: [] }),
  }),
}));
vi.mock("@/features/user", () => ({
  useCurrentUser: () => ({
    data: { rowId: 1, userName: "Minjun" },
    isPending: false,
    isError: false,
    refetch: async () => ({ data: { rowId: 1, userName: "Minjun" } }),
  }),
}));

const { useDutchStep } = await import("./use-dutch-step");

const expense = {
  rowId: 5,
  categoryRowId: 1,
  assetRowId: 1,
  assetName: "Card",
  expenseType: "EXPENSE",
  amount: 30000,
  description: "Dinner",
  merchant: "Diner",
  expenseDate: "2026-11-02T12:00:00Z",
} as unknown as Expense;

function Host(): ReactNode {
  const step = useDutchStep({
    enabled: true,
    expense,
    onCreated: () => {},
    onExit: () => {},
  });
  return <div>{step.body}</div>;
}

let root: Root;
let host: HTMLDivElement;

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
afterAll(async () => {
  await i18n.changeLanguage("ko");
});

const setValue = (el: HTMLInputElement, v: string) =>
  act(() => {
    const set = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!;
    set.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
const click = (el: Element) =>
  act(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));

/** 언어를 바꾸고 그려서 "Jiho" 를 더하고 비율로 바꾼다 */
async function mount(lang: "ko" | "en") {
  await act(async () => {
    await i18n.changeLanguage(lang);
  });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  setupDetailDom();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<Host />));
  setValue(
    host.querySelector<HTMLInputElement>(
      `[aria-label="${i18n.t("dutchPay:fromTx.addNameLabel")}"]`,
    )!,
    "Jiho",
  );
  click(
    [...host.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === i18n.t("dutchPay:fromTx.add"),
    )!,
  );
  click(host.querySelector('[role="radio"][value="RATIO"]')!);
}

/** 비율 칸들 — 줄 순서(나 · Jiho) */
const ratioFields = () =>
  [
    ...host.querySelectorAll<HTMLInputElement>(
      '[data-section="dutch-shares"] input[inputmode="decimal"]',
    ),
  ] as HTMLInputElement[];
/** 칸의 aria-describedby 가 가리키는 글 — 단위 붙이개(…suffix)가 있으면 그 글 */
const describedSuffix = (input: HTMLInputElement) =>
  (input.getAttribute("aria-describedby") ?? "")
    .split(/\s+/)
    .map((id) => (id ? document.getElementById(id) : null))
    .filter((e) => e?.id.endsWith("suffix"))
    .map((e) => e!.textContent);
/** 칸을 담은 상자 안의 붙이개 글 — 칸 안 뒤 글자 자리 */
const suffixText = (input: HTMLInputElement) =>
  [
    ...input
      .closest('[data-slot="text-input"]')!
      .querySelectorAll('[data-slot="text-input-suffix"]'),
  ].map((e) => e.textContent);

describe.each(["en", "ko"] as const)(
  "더치페이 비율 칸(%s) — 숫자만, 칸 이름이 뜻",
  (lang) => {
    it("칸 이름은 {이름} 몫 · {name}'s share(내 칸은 내 몫 · Your share) 하나, 단위 붙이개 · 단위 설명이 없다", async () => {
      await mount(lang);
      const [me, jiho] = ratioFields();
      expect(me).toBeDefined();
      expect(jiho).toBeDefined();
      const name = lang === "en" ? "Jiho's share" : "Jiho 몫";
      expect(jiho!.getAttribute("aria-label")).toBe(name);
      // 내 칸은 "내 몫" · "Your share" — "{이름} 몫" 에 "나" · "Me" 를 넣은 "나 몫" · "Me's share" 가 아니다(QA254)
      expect(me!.getAttribute("aria-label")).toBe(
        lang === "en" ? "Your share" : "내 몫",
      );
      for (const v of ["1", "2", "10", "12.5", "100", ""]) {
        setValue(jiho!, v);
        expect(jiho!.value, v).toBe(v);
        expect(describedSuffix(jiho!), v).toEqual([]);
        expect(suffixText(jiho!), v).toEqual([]);
      }
      expect(describedSuffix(me!)).toEqual([]);
      expect(suffixText(me!)).toEqual([]);
    });
  },
);
