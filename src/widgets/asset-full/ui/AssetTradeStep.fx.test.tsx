// 매매 시트의 달러 결제(2-C) — 원화 투자 자산은 결제(매수) · 받을 곳(매도)에 "달러 예수금" 을 고른다. 고르면 금액 · 수수료가 달러 칸(센트),
// 적용 환율 칸(기본 = 줄의 환율)이 서고, 본문은 settlementCurrency · fxAmount · fxFee · fxRate(문자열)만 — 원화 amount · fee · 결제 계좌는 안 싣는다.
// 미리보기는 달러 예수금 거래 전 → 후 · 서버가 정한 원화 · 줄이 새로 생기는지.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  Asset,
  AssetHolding,
  AssetTradeFormValues,
  AssetTradePreview,
} from "@/entities/asset";
import { stripInvisibleBreaks } from "@/shared/lib/copy-clean";
import { waitUntil } from "@/shared/lib/wait-until.test-utils";
import { chooseSelect, fieldControl } from "./asset-form/test-helpers";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const st = vi.hoisted(() => ({
  mutate: null as unknown as ReturnType<typeof vi.fn>,
  previewArgs: [] as unknown[],
  preview: undefined as unknown,
  previewFailed: false,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      o && "amount" in o ? `${k}:${String(o.amount)}` : k,
    i18n: { language: "ko" },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@/features/asset", () => ({
  useCreateTrade: () => ({
    mutate: st.mutate,
    reset: () => {},
    isPending: false,
    isError: false,
    error: null,
  }),
  useAssets: () => ({
    data: {
      assets: [
        {
          rowId: 7,
          assetName: "통장",
          assetType: "BANK_ACCOUNT",
          institution: null,
          currency: "KRW",
        },
      ],
    },
  }),
  useTradePreview: (data: unknown) => {
    st.previewArgs.push(data);
    if (st.previewFailed)
      return { data: undefined, isError: true, refetch: () => {} };
    return { data: data ? st.preview : undefined };
  },
}));

const { TradeStepHost } = await import("./trade-step.test-utils");

const krwInvest = {
  rowId: 11,
  assetName: "증권 계좌",
  assetType: "INVESTMENT",
  currency: "KRW",
  exchangeRate: 1,
  cashBalance: 5_000,
  fxCash: [
    {
      rowId: 50,
      currency: "USD",
      amount: 50,
      exchangeRate: 1385.5,
      krwValue: 69_275,
    },
  ],
} as unknown as Asset;
const holding = {
  rowId: 1,
  linked: true,
  tossSymbol: "AAPL",
  holdingType: "STOCK",
  quantity: "20",
  avgPrice: "200000",
  nameKr: "애플",
} as unknown as AssetHolding;
const fxPreview: AssetTradePreview = {
  soldCost: null,
  realizedPl: null,
  cashDelta: 0,
  cashAfter: 5_000,
  fundingAmount: 0,
  cashCurrency: "KRW",
  fxCurrency: "USD",
  fxBefore: 50.0,
  fxDelta: -1235.79,
  fxAfter: -1185.79,
  amountKrw: 1_710_483,
  feeKrw: 1_704,
  fxLineCreated: false,
};

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  const proto = window.HTMLElement.prototype as unknown as Record<
    string,
    unknown
  >;
  proto.hasPointerCapture = () => false;
  proto.setPointerCapture = () => {};
  proto.releasePointerCapture = () => {};
  proto.scrollIntoView = () => {};
  st.mutate = vi.fn();
  st.previewArgs = [];
  st.preview = fxPreview;
  st.previewFailed = false;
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

const mount = (asset: Asset, type: "BUY" | "SELL" = "BUY") =>
  act(() =>
    root.render(
      <TradeStepHost
        asset={asset}
        holding={holding}
        defaultType={type}
        onClose={vi.fn()}
      />,
    ),
  );
const type = (el: HTMLInputElement | null, v: string) => {
  if (!el) throw new Error("칸이 없다");
  act(() => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const button = (text: string) =>
  Array.from(document.querySelectorAll<HTMLElement>("button")).find(
    (b) => b.textContent === text,
  )!;
const click = (el: HTMLElement) =>
  act(() =>
    el.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }),
    ),
  );
const text = () => stripInvisibleBreaks(document.body.textContent ?? "");
const labels = () =>
  [...document.body.querySelectorAll("label")].map((l) =>
    (l.textContent ?? "").trim(),
  );
const lastPreviewArg = () =>
  st.previewArgs.filter(Boolean).slice(-1)[0] as
    AssetTradeFormValues | undefined;
/** 미리보기는 손을 멈춘 뒤 한 번 간다(350ms) — 정해 둔 400ms 대신 마지막 입력을 실은 미리보기([sent])가 설 때까지 */
const settle = async (sent: () => boolean) => {
  await waitUntil(sent);
  expect(sent()).toBe(true);
};

describe("매수 — 결제를 달러 예수금으로", () => {
  it("고르면 달러 칸 · 적용 환율(기본 = 줄의 환율)이 서고 원화 칸이 걷힌다", () => {
    mount(krwInvest);
    expect(labels()).toContain("trade.amount");
    chooseSelect("trade.settlement", "fxCash.lineUSD");
    expect(labels()).not.toContain("trade.amount");
    expect(labels()).not.toContain("trade.fee");
    expect(fieldControl("trade.amountFx")).not.toBeNull();
    expect(fieldControl("trade.feeFx")).not.toBeNull();
    // 칸은 쓰는 동안 쉼표(input.md 「숫자 · 금액」) — 본문은 쉼표 없는 글(아래 시험)
    expect(fieldControl("form.exchangeRate")!.value).toBe("1,385.5");
  });

  it("본문은 외화 칸만(문자열) — amount · fee · 결제 계좌 없음, 미리보기와 같은 몸통", async () => {
    mount(krwInvest);
    chooseSelect("trade.settlement", "fxCash.lineUSD");
    type(fieldControl("trade.quantity"), "10");
    type(fieldControl("trade.amountFx"), "1234.567");
    expect(fieldControl("trade.amountFx")!.value).toBe("1,234.56");
    type(fieldControl("trade.feeFx"), "1.23");
    await settle(() => lastPreviewArg()?.fxFee === "1.23");
    click(button("trade.actionBuy"));
    expect(st.mutate).toHaveBeenCalledTimes(1);
    const body = st.mutate.mock.calls[0]![0] as AssetTradeFormValues;
    expect(body).toMatchObject({
      assetRowId: 11,
      tradeType: "BUY",
      settlementCurrency: "USD",
      fxAmount: "1234.56",
      fxFee: "1.23",
      fxRate: "1385.5",
    });
    expect("amount" in body).toBe(false);
    expect("fee" in body).toBe(false);
    expect("settlementAssetRowId" in body).toBe(false);
    expect(lastPreviewArg()).toEqual(body);
  });

  it("미리보기 — 달러 예수금 전 → 후, 원화 환산 · 수수료, 마이너스는 critical 안내(막지 않는다)", async () => {
    mount(krwInvest);
    chooseSelect("trade.settlement", "fxCash.lineUSD");
    type(fieldControl("trade.quantity"), "10");
    type(fieldControl("trade.amountFx"), "1234.56");
    await settle(() => text().includes("$50.00 → −$1,185.79"));
    expect(text()).toContain("$50.00 → −$1,185.79");
    expect(text()).toContain("1,710,483");
    expect(text()).toContain("trade.feeKrwInline:");
    expect(text()).toContain("trade.insufficientFx");
    expect(text()).not.toContain("trade.fxLineCreated");
    // 원화 예수금 줄 대신 달러 예수금 줄
    expect(text()).not.toContain("trade.cashAfter");
  });

  it("줄이 없으면 환율을 비워 두고(직접 입력) 미리보기가 '줄이 새로 생겨요' 를 말한다", async () => {
    st.preview = { ...fxPreview, fxBefore: 0, fxLineCreated: true };
    mount({ ...krwInvest, fxCash: [] } as unknown as Asset);
    chooseSelect("trade.settlement", "fxCash.lineUSD");
    expect(fieldControl("form.exchangeRate")!.value).toBe("");
    type(fieldControl("trade.quantity"), "1");
    type(fieldControl("trade.amountFx"), "100");
    click(button("trade.actionBuy"));
    // 환율이 비면 저장하지 않는다 — 칸 오류
    expect(st.mutate).not.toHaveBeenCalled();
    expect(text()).toContain("form.exchangeRateRequired");
    type(fieldControl("form.exchangeRate"), "1390");
    await settle(() => lastPreviewArg()?.fxRate === "1390");
    expect(text()).toContain("trade.fxLineCreated");
    click(button("trade.actionBuy"));
    expect((st.mutate.mock.calls[0]![0] as AssetTradeFormValues).fxRate).toBe(
      "1390",
    );
  });

  it("결제 계좌를 고르면 원화 모드로 돌아가 settlementAssetRowId 만 싣는다", () => {
    mount(krwInvest);
    chooseSelect("trade.settlement", "fxCash.lineUSD");
    chooseSelect("trade.settlement", "통장");
    type(fieldControl("trade.quantity"), "1");
    type(fieldControl("trade.amount"), "30000");
    click(button("trade.actionBuy"));
    const body = st.mutate.mock.calls[0]![0] as AssetTradeFormValues;
    expect(body.settlementAssetRowId).toBe(7);
    expect(body.amount).toBe(30_000);
    expect("settlementCurrency" in body).toBe(false);
  });
});

describe("매도 — 받을 곳", () => {
  it("기본 받을 곳은 매수 결제의 기본과 같은 이름(증권계좌 예수금) — 같은 대상이다(QA, 앱과 같다)", () => {
    mount(krwInvest);
    const buyDefault = (fieldControl("trade.settlement")!.textContent ?? "")
      .replace(/\s+/g, " ")
      .trim();
    expect(buyDefault).toContain("trade.settlementCash");
    act(() => root.unmount());
    root = createRoot(container);
    mount(krwInvest, "SELL");
    const sellDefault = (fieldControl("trade.receiveTo")!.textContent ?? "")
      .replace(/\s+/g, " ")
      .trim();
    expect(sellDefault).toBe(buyDefault);
    expect(text()).toContain("trade.receiveCashHelp");
  });

  it("증권계좌 예수금 / 달러 예수금을 고르고, 달러면 외화 칸으로 판다", () => {
    st.preview = { ...fxPreview, fxDelta: 1233.33, fxAfter: 1283.33 };
    mount(krwInvest, "SELL");
    expect(fieldControl("trade.receiveTo")).not.toBeNull();
    chooseSelect("trade.receiveTo", "fxCash.lineUSD");
    type(fieldControl("trade.quantity"), "5");
    type(fieldControl("trade.amountFx"), "1234.56");
    click(button("trade.actionSell"));
    expect(st.mutate.mock.calls[0]![0]).toMatchObject({
      tradeType: "SELL",
      settlementCurrency: "USD",
      fxAmount: "1234.56",
      fxRate: "1385.5",
    });
  });

  it("매수에서 결제 계좌를 골라 두고 매도로 바꿔도 결제 계좌 id 를 싣지 않는다(AST_044 예방)", () => {
    mount(krwInvest);
    chooseSelect("trade.settlement", "통장");
    const sellChip = [
      ...document.querySelectorAll<HTMLElement>("[role=radio]"),
    ].find((b) => b.textContent === "trade.sell")!;
    click(sellChip);
    type(fieldControl("trade.quantity"), "1");
    type(fieldControl("trade.amount"), "30000");
    click(button("trade.actionSell"));
    const body = st.mutate.mock.calls[0]![0] as AssetTradeFormValues;
    expect(body.tradeType).toBe("SELL");
    expect("settlementAssetRowId" in body).toBe(false);
    expect("settlementCurrency" in body).toBe(false);
  });

  it("외화(USD) 투자 자산은 받을 곳 · 달러 결제가 없다", () => {
    mount(
      {
        ...krwInvest,
        currency: "USD",
        exchangeRate: 1380,
        fxCash: [],
      } as unknown as Asset,
      "SELL",
    );
    expect(fieldControl("trade.receiveTo")).toBeNull();
  });
});

// 칸 순서(안 B) — 결제 계좌(매수) · 받을 곳(매도)은 뒤 금액 칸의 단위(원 · 달러)를 정하므로 금액 칸들 앞, 수량 바로 뒤에 선다(앱과 같다).
// 네 꼴(원화 · 달러 예수금 결제 × 매수 · 매도) + 외화(USD) 계좌 매수 모두 수량 → 결제/받을 곳 → 거래대금 → 수수료 → (환율).
describe("칸 순서 — 결제 계좌 · 받을 곳이 금액 칸들 앞", () => {
  const control = (key: string) => {
    const el = fieldControl<HTMLElement>(key);
    if (!el) throw new Error(`칸이 없다: ${key}`);
    return el;
  };
  /** 칸들이 이 순서로 DOM 에 선다 */
  const expectOrder = (...keys: string[]) => {
    const els = keys.map(control);
    for (let i = 1; i < els.length; i++) {
      const follows =
        els[i - 1]!.compareDocumentPosition(els[i]!) &
        Node.DOCUMENT_POSITION_FOLLOWING;
      expect(follows, `${keys[i - 1]} → ${keys[i]}`).toBeTruthy();
    }
  };

  it("원화 결제 매수 — 수량 → 결제 계좌 → 거래대금 → 수수료", () => {
    mount(krwInvest);
    expectOrder(
      "trade.quantity",
      "trade.settlement",
      "trade.amount",
      "trade.fee",
    );
  });

  it("달러 예수금 결제 매수 — 수량 → 결제 계좌 → 거래대금($) → 수수료($) → 환율", () => {
    mount(krwInvest);
    chooseSelect("trade.settlement", "fxCash.lineUSD");
    expectOrder(
      "trade.quantity",
      "trade.settlement",
      "trade.amountFx",
      "trade.feeFx",
      "form.exchangeRate",
    );
  });

  it("원화로 받는 매도 — 수량 → 받을 곳 → 거래대금 → 수수료", () => {
    mount(krwInvest, "SELL");
    expectOrder(
      "trade.quantity",
      "trade.receiveTo",
      "trade.amount",
      "trade.fee",
    );
  });

  it("달러 예수금으로 받는 매도 — 수량 → 받을 곳 → 거래대금($) → 수수료($) → 환율", () => {
    mount(krwInvest, "SELL");
    chooseSelect("trade.receiveTo", "fxCash.lineUSD");
    expectOrder(
      "trade.quantity",
      "trade.receiveTo",
      "trade.amountFx",
      "trade.feeFx",
      "form.exchangeRate",
    );
  });

  it("외화(USD) 계좌 매수 — 받을 곳은 없고 결제 계좌가 거래대금 앞", () => {
    mount({
      ...krwInvest,
      currency: "USD",
      exchangeRate: 1380,
      fxCash: [],
    } as unknown as Asset);
    expect(fieldControl("trade.receiveTo")).toBeNull();
    expectOrder(
      "trade.quantity",
      "trade.settlement",
      "trade.amount",
      "trade.fee",
    );
  });
});

// 바뀌는 칸에 이미 적은 값은 지우지 않는다 — 되돌리면 다시 보이고, 숨은 동안에는 요청(미리보기 · 저장 본문)에 싣지 않는다
// (groo-design #332 field.md 「칸 순서 — 뒤 칸을 바꾸는 칸이 먼저」)
describe("숨은 칸의 값 — 남기되 싣지 않는다", () => {
  it("매수 — 원화 금액을 적고 달러 예수금으로 바꾸면 원화 값은 본문에 없고, 되돌리면 다시 보이며 달러 값이 빠진다", async () => {
    mount(krwInvest);
    type(fieldControl("trade.quantity"), "10");
    type(fieldControl("trade.amount"), "120000");
    type(fieldControl("trade.fee"), "300");
    chooseSelect("trade.settlement", "fxCash.lineUSD");
    type(fieldControl("trade.amountFx"), "82.76");
    type(fieldControl("trade.feeFx"), "0.2");
    await settle(() => lastPreviewArg()?.fxFee === "0.2");
    expect(lastPreviewArg()).toMatchObject({ fxAmount: "82.76" });
    expect("amount" in lastPreviewArg()!).toBe(false);
    expect("fee" in lastPreviewArg()!).toBe(false);
    click(button("trade.actionBuy"));
    const fxBody = st.mutate.mock.calls[0]![0] as AssetTradeFormValues;
    expect(fxBody).toMatchObject({
      settlementCurrency: "USD",
      fxAmount: "82.76",
      fxFee: "0.2",
    });
    expect("amount" in fxBody).toBe(false);
    expect("fee" in fxBody).toBe(false);

    chooseSelect("trade.settlement", "trade.settlementCash");
    // 원화 칸이 적어 둔 값 그대로 돌아온다
    expect(fieldControl("trade.amount")!.value).toContain("120,000");
    await settle(() => lastPreviewArg()?.amount === 120_000);
    expect(lastPreviewArg()).toMatchObject({ amount: 120_000, fee: 300 });
    // 미리보기 본문 = 저장 본문(위 시험) — 저장은 한 번만 누른다
    const krwBody = lastPreviewArg()!;
    expect(krwBody).toMatchObject({ amount: 120_000, fee: 300 });
    for (const k of ["settlementCurrency", "fxAmount", "fxFee", "fxRate"])
      expect(k in krwBody, k).toBe(false);
    // 달러 칸도 지우지 않았다 — 다시 고르면 그 값이 보인다
    chooseSelect("trade.settlement", "fxCash.lineUSD");
    expect(fieldControl("trade.amountFx")!.value).toBe("82.76");
  });

  it("매도 — 달러로 받다가 예수금으로 되돌리면 달러 값을 싣지 않는다", () => {
    st.preview = { ...fxPreview, fxDelta: 82.56, fxAfter: 132.56 };
    mount(krwInvest, "SELL");
    type(fieldControl("trade.quantity"), "5");
    chooseSelect("trade.receiveTo", "fxCash.lineUSD");
    type(fieldControl("trade.amountFx"), "82.76");
    chooseSelect("trade.receiveTo", "trade.settlementCash");
    type(fieldControl("trade.amount"), "360000");
    click(button("trade.actionSell"));
    const body = st.mutate.mock.calls[0]![0] as AssetTradeFormValues;
    expect(body).toMatchObject({ tradeType: "SELL", amount: 360_000 });
    for (const k of ["settlementCurrency", "fxAmount", "fxFee", "fxRate"])
      expect(k in body, k).toBe(false);
  });
});

// 미리보기만 실패했다 — 창의 일부 구역이고 성공해도 제목이 없다. 창 제목이 아니라 그 창에 초점을 둔다(result-section.md Behavior)
describe("미리보기를 다시 받은 뒤 초점", () => {
  it("창 제목이 아니라 창 표면", async () => {
    st.previewFailed = true;
    mount(krwInvest);
    act(() => button("다시 시도").focus());
    expect(document.activeElement?.textContent).toBe("다시 시도");
    st.previewFailed = false;
    mount(krwInvest);
    await act(() => new Promise((r) => setTimeout(r, 20)));
    expect(document.activeElement?.getAttribute("role")).toBe("dialog");
  });
});
