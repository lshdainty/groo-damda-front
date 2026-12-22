// 매매 폼 거래 일시 짝의 읽는 이름(groo-design #336 time-picker.md 접근성 "날짜 칸 · 시각 칸 짝") — 진짜 번역(ko · en)으로 본다.
// 짝이 폼에 하나라 칸 이름은 "날짜, 12월 22일 (화)" · "시각, 오후 1:35"(en "Date, …" · "Time, …"), 보이는 라벨 "거래 일시" 는
// 두 칸을 감싼 group 의 이름이다. 예전 시각 칸은 "거래 일시 시간" 이었다(스펙 사이트 DateTimeRow 의 `${label} 시간`).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { i18n } from "@/shared/i18n/config";
import type { Asset, AssetHolding } from "@/entities/asset";
import { installDomStubs } from "./asset-form/test-helpers";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("@/features/asset", () => ({
  useCreateTrade: () => ({
    mutate: vi.fn(),
    reset: vi.fn(),
    isPending: false,
    isError: false,
    error: null,
  }),
  useAssets: () => ({ data: { assets: [] } }),
  useTradePreview: () => ({
    data: { cashDelta: 0, cashAfter: 0, earliestTradeAt: null },
    isError: false,
    error: null,
  }),
}));

const { TradeStepHost } = await import("./trade-step.test-utils");

const asset = {
  rowId: 11,
  assetName: "Brokerage",
  assetType: "INVESTMENT",
  currency: "KRW",
  exchangeRate: 1,
} as unknown as Asset;
const holding = {
  rowId: 1,
  linked: false,
  holdingName: "Sample",
  holdingType: "STOCK",
  quantity: "10",
  avgPrice: "1000",
} as unknown as AssetHolding;

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  installDomStubs();
  // 지금 = 2026-12-22 (화) 13:35 — 폼의 기본 거래일시
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 22, 13, 35));
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.removeAttribute("style");
  vi.useRealTimers();
});
afterAll(async () => {
  await i18n.changeLanguage("ko");
});

// 읽는 이름 — aria-labelledby 가 가리키는 것을 차례로(자기 자신이면 aria-label), 없으면 aria-label
function nameOf(el: Element): string {
  const by = el.getAttribute("aria-labelledby");
  if (!by) return el.getAttribute("aria-label") ?? "";
  return by
    .split(/\s+/)
    .map((id) => {
      const ref = document.getElementById(id);
      if (!ref) throw new Error(`이름 자리 ${id} 가 없다`);
      return ref === el
        ? (ref.getAttribute("aria-label") ?? "")
        : (ref.textContent ?? "").trim();
    })
    .join(" ");
}

async function pairNames(lang: "ko" | "en") {
  await i18n.changeLanguage(lang);
  act(() =>
    root.render(
      <TradeStepHost asset={asset} holding={holding} onClose={() => {}} />,
    ),
  );
  const group = document.body.querySelector<HTMLElement>(
    "[data-slot=trade-date-pair]",
  )!;
  const buttons = [
    ...group.querySelectorAll("[data-slot=input-button] > button"),
  ];
  // 칸마다 id 가 따로다 — 겹치면 이름이 다른 칸의 글을 읽는다
  for (const b of buttons)
    expect(document.querySelectorAll(`[id="${b.id}"]`)).toHaveLength(1);
  return {
    role: group.getAttribute("role"),
    group: nameOf(group),
    fields: buttons.map(nameOf),
  };
}

describe("매매 거래 일시 짝의 읽는 이름 — 짝 하나", () => {
  it("ko — group 은 보이는 라벨, 칸은 날짜 · 시각 + 값", async () => {
    expect(await pairNames("ko")).toEqual({
      role: "group",
      group: "거래 일시",
      fields: ["날짜, 12월 22일 (화)", "시각, 오후 1:35"],
    });
  });

  it("en — Date · Time + 값", async () => {
    expect(await pairNames("en")).toEqual({
      role: "group",
      group: "Trade date",
      fields: ["Date, Tue, Dec 22", "Time, 1:35\u00a0PM"],
    });
  });

  it('"시간" 낱말을 칸 이름에 쓰지 않는다', async () => {
    const { group, fields } = await pairNames("ko");
    for (const n of [group, ...fields]) expect(n).not.toContain("시간");
  });
});
