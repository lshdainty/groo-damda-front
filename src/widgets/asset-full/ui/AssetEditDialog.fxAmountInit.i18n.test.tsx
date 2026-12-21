// 투자 편집 폼의 외화 예수금(2-C) — 진짜 번역(ko · en)으로 본다(QA).
//  · 금액 칸의 처음 값은 앱과 같은 규칙: 서버 8자리 꼴의 끝 0 을 뗀다(123.40000000 → "123.4", 0 → "0").
//    음수는 부호 단추 − 와 절댓값. 표시용 `$1,234.50` 처럼 센트 두 자리로 늘리지 않는다.
//  · 보유 머리의 합계가 음수면 공용 money 꼴 — en "−₩171,040"(₩ 뒤에 빼기 "₩−" 가 아니다), ko "−171,040원".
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
import type { Asset } from "@/entities/asset";
import { fieldControl, installDomStubs } from "./asset-form/test-helpers";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("@/features/asset", () => ({
  useAssets: () => ({ data: { assets: [] }, isLoading: false }),
}));
vi.mock("@/features/card-catalog", () => ({
  useCardCatalogs: () => ({ data: undefined, isFetching: false }),
}));
vi.mock("@/features/stock/model/useStockMaster", () => ({
  useStockSearch: () => ({ data: [], isFetching: false }),
}));
vi.mock("@/features/stock/model/useLivePrices", () => ({
  useLivePrices: () => ({
    quoteOf: () => undefined,
    unitKrw: () => 70_000,
    prevUnitKrw: () => null,
    currencyOf: () => "KRW",
    failed: false,
    failedShows: null,
    retrying: false,
    retry: vi.fn(),
  }),
}));
vi.mock("@/features/subscription/model/useSubscription", () => ({
  useMyFeatures: () => ({ data: { features: [], connectedBrokers: [] } }),
}));
vi.mock("@/features/user", () => ({
  useDefaultCurrencyState: () => ({
    currency: "KRW",
    ready: true,
    ensure: async () => true,
  }),
}));

const { AssetEditDialog } = await import("./AssetEditDialog");

/** 금 현물 100,000원 + 외화 예수금 한 줄(금액 · 환율은 서버가 준 꼴 그대로) */
const assetWith = (amount: string | number, exchangeRate = "1360.000000") =>
  ({
    rowId: 11,
    userRowId: 1,
    assetName: "주식계좌",
    assetType: "INVESTMENT",
    balance: 300_000,
    cashBalance: 200_000,
    holdingBalance: 100_000,
    fxCashBalance: 0,
    currency: "KRW",
    exchangeRate: 1,
    institution: null,
    memo: null,
    color: null,
    sortOrder: 0,
    isIncludedInTotal: "Y",
    isAmountHidden: "N",
    cardCatalog: null,
    holdings: [
      {
        rowId: 1,
        holdingType: "GOLD",
        linked: false,
        holdingName: "금 현물",
        holdingValue: 100_000,
      },
    ],
    fxCash: [
      { rowId: 50, currency: "USD", amount, exchangeRate, sortOrder: 0 },
    ],
    createAt: "2026-01-01T00:00:00",
    modifyAt: "2026-01-01T00:00:00",
  }) as unknown as Asset;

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
});
afterAll(async () => {
  await i18n.changeLanguage("ko");
});

const draw = async (lang: "ko" | "en", item: Asset) => {
  await act(async () => {
    await i18n.changeLanguage(lang);
  });
  act(() =>
    root.render(
      <AssetEditDialog
        item={item}
        kind={null}
        onClose={() => {}}
        onCreate={() => {}}
        onUpdate={() => {}}
      />,
    ),
  );
};
const amountLabel = () => i18n.t("asset:fxCash.amount");
const fxAmount = () => fieldControl(amountLabel())!;
const signPressed = () =>
  fxAmount()
    .closest("[data-slot=text-input]")!
    .querySelector("[data-slot=text-input-sign]")!
    .getAttribute("aria-pressed");
const bodyText = () => document.body.textContent ?? "";

describe("외화 예수금 금액 칸의 처음 값 — 앱과 같다(끝 0 을 뗀다)", () => {
  it("123.40000000 → '123.4' (부호 단추는 꺼짐)", async () => {
    await draw("ko", assetWith("123.40000000"));
    expect(fxAmount().value).toBe("123.4");
    expect(signPressed()).toBe("false");
  });

  it("0 → '0' (앱도 '0' 으로 연다)", async () => {
    await draw("ko", assetWith("0.00000000"));
    expect(fxAmount().value).toBe("0");
    expect(signPressed()).toBe("false");
  });

  it("−50.25 → 부호 단추 − 와 '50.25'", async () => {
    await draw("ko", assetWith("-50.25000000"));
    expect(fxAmount().value).toBe("50.25");
    expect(signPressed()).toBe("true");
  });

  it("천 단위 쉼표는 그대로 — 1234.50000000 → '1,234.5'", async () => {
    await draw("en", assetWith("1234.50000000"));
    expect(fxAmount().value).toBe("1,234.5");
  });
});

describe("보유 머리 합계가 음수일 때 — 공용 원화 꼴", () => {
  // 금 100,000 + (−200.50 × 1,352) = 100,000 − 271,076 = −171,076
  const negative = () => assetWith("-200.50000000", "1352.000000");

  it("en: '−₩171,076' (₩ 뒤 빼기 '₩−' 가 아니다)", async () => {
    await draw("en", negative());
    // 부호와 ₩ 사이는 U+2060 으로 잇는다(줄이 그 사이에서 꺾이지 않게) — 그리는 자리의 aria-hidden 상자(ds withJoiners)
    expect(bodyText()).toContain("1\u00a0holding\u00a0· −\u2060₩171,076");
    expect(bodyText()).not.toMatch(/₩[−-]/);
  });

  it("ko: '−171,076원'", async () => {
    await draw("ko", negative());
    expect(bodyText()).toContain("1종목\u00a0· −171,076원");
  });

  it("양수는 그대로 — en '₩100,000' · ko '100,000원'", async () => {
    await draw("en", assetWith("0"));
    expect(bodyText()).toContain("1\u00a0holding\u00a0· ₩100,000");
    await draw("ko", assetWith("0"));
    expect(bodyText()).toContain("1종목\u00a0· 100,000원");
  });
});
