// 매매 시트의 종목 줄 보조 글 "Holding {수량} · Avg. {평단가}" — 진짜 번역(ko · en)으로 본다(QA 실측 2026-12-15).
// 예전 en 은 "Holding 1" 처럼 수량에 단위가 없었다. en 은 holdingQtyText 와 같은 꼴로 단위를 붙인다 — 주식 "1 share" · "20 shares",
// 코인 "1 unit" · "0.5 units", 금 "3.75 g"(수와 단위 사이는 U+00A0). ko 는 그대로 "보유 1 · 평단가 …"(수만).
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
const holdingOf = (
  quantity: string,
  holdingType: AssetHolding["holdingType"],
): AssetHolding =>
  ({
    rowId: 1,
    linked: false,
    holdingName: "Sample",
    holdingType,
    quantity,
    avgPrice: "1000",
  }) as unknown as AssetHolding;

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  installDomStubs();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.removeAttribute("style");
});
afterAll(async () => {
  await i18n.changeLanguage("ko");
});

/** 그 종목으로 매매 시트를 열고 종목 줄의 보조 글을 돌려준다 */
async function heldSummary(
  lang: "ko" | "en",
  quantity: string,
  holdingType: AssetHolding["holdingType"] = "STOCK",
): Promise<string> {
  await act(async () => {
    await i18n.changeLanguage(lang);
  });
  act(() =>
    root.render(
      <TradeStepHost
        asset={asset}
        holding={holdingOf(quantity, holdingType)}
        onClose={vi.fn()}
      />,
    ),
  );
  const details = [
    ...document.body.querySelectorAll("[data-slot=list-detail]"),
  ].map((e) => e.textContent ?? "");
  const line = details.find((d) =>
    d.includes(lang === "en" ? "Avg." : "평단가"),
  );
  if (line == null)
    throw new Error(`종목 줄을 찾지 못했다: ${details.join(" | ")}`);
  return line;
}

describe("매매 시트 보유 수량 — en 은 단위까지", () => {
  it('주식 "Holding 1 share" · "Holding 20 shares" — 단위 없는 "Holding 1 ·" 가 없다', async () => {
    const one = await heldSummary("en", "1");
    expect(one).toContain("Holding 1\u00a0share\u00a0· Avg. ");
    const many = await heldSummary("en", "20.00000000");
    expect(many).toContain("Holding 20\u00a0shares\u00a0· Avg. ");
    expect(many).not.toMatch(/Holding \d+\s·/);
  });

  it('코인 "Holding 1 unit" · "Holding 0.5 units", 금 "Holding 3.75 g"', async () => {
    expect(await heldSummary("en", "1", "CRYPTO")).toContain(
      "Holding 1\u00a0unit\u00a0· ",
    );
    expect(await heldSummary("en", "0.5", "CRYPTO")).toContain(
      "Holding 0.5\u00a0units\u00a0· ",
    );
    expect(await heldSummary("en", "3.75", "GOLD")).toContain(
      "Holding 3.75\u00a0g\u00a0· ",
    );
  });
});

describe("매매 시트 보유 수량 — ko 는 그대로", () => {
  it('"보유 1 · 평단가 …" — 수만 쓴다', async () => {
    expect(await heldSummary("ko", "1")).toMatch(/^보유 1\u00a0· 평단가 /);
    expect(await heldSummary("ko", "3.75", "GOLD")).toMatch(
      /^보유 3\.75\u00a0· 평단가 /,
    );
  });
});

describe("매매 시트 줄 목록 폭 — 값 오른끝 = 입력칸 오른끝(QA 12-25 W2 F1)", () => {
  it("종목 · 거래 후 목록은 화면 여백만큼 양쪽으로 내고 폭도 그만큼 넓힌다 — 왼쪽으로만 옮기면 값이 48 안쪽에 선다", async () => {
    await heldSummary("ko", "1");
    const lists = [
      ...document.body.querySelectorAll<HTMLElement>("[data-slot=list]"),
    ].filter((l) => l.className.includes("-mx-global-gutter"));
    expect(lists.length).toBeGreaterThanOrEqual(2);
    for (const l of lists)
      expect(l.className).toContain(
        "w-[calc(100%+2*var(--spacing-global-gutter))]",
      );
  });
});
