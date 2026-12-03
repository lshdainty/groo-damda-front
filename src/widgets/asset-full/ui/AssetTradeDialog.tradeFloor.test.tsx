// 자산을 만든 시각보다 이른 매매 막기(사용자 결정 2026-12-03, 서버 AST_046).
//
// 잠그는 것: ① 폼을 열면 하한만 묻는 첫 미리보기(거래일시 없음)를 부른다 ② 날짜 고르기는 하한 날보다 이른 날을 막는다(그날은 된다)
// ③ 하한 날을 고르면 이른 시각은 하한 시각으로 오른다 · 시각 칸은 떠날 때 오른다 — 같은 시각은 그대로
// ④ AST_046(미리보기 · 저장)은 서버 문구를 날짜 칸 오류 글로 — 맨 위 Callout · 미리보기 실패 띠가 아니다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  Asset,
  AssetHolding,
  AssetTradeFormValues,
} from "@/entities/asset";
import { click, installDomStubs, setInput } from "./asset-form/test-helpers";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const MSG =
  "이 자산은 2026-12-02 19:13에 만들었어요. 그보다 이른 매매는 적을 수 없으니 거래일시를 2026-12-02 19:13 이후로 골라주세요";
const ast046 = { response: { data: { code: "AST_046", message: MSG } } };

const st = vi.hoisted(() => ({
  previewArgs: [] as unknown[],
  earliest: "2026-12-02T19:13:00" as string | null,
  previewError: null as unknown,
  saveError: null as unknown,
  reset: vi.fn(),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string) => k,
    i18n: { language: "ko" },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@/features/asset", () => ({
  useCreateTrade: () => ({
    mutate: vi.fn(),
    reset: st.reset,
    isPending: false,
    isError: st.saveError != null,
    error: st.saveError,
  }),
  useAssets: () => ({ data: { assets: [] } }),
  useTradePreview: (data: AssetTradeFormValues | null) => {
    st.previewArgs.push(data);
    if (data == null) return { data: undefined, isError: false, error: null };
    // 하한만 묻는 첫 미리보기 — 거래일시가 없다
    if (data.tradeDate == null)
      return {
        data: { cashDelta: 0, cashAfter: 0, earliestTradeAt: st.earliest },
        isError: false,
        error: null,
      };
    return st.previewError
      ? {
          data: undefined,
          isError: true,
          error: st.previewError,
          refetch: vi.fn(),
        }
      : {
          data: { cashDelta: 0, cashAfter: 0, earliestTradeAt: st.earliest },
          isError: false,
          error: null,
        };
  },
}));

const { AssetTradeDialog } = await import("./AssetTradeDialog");

const asset = {
  rowId: 11,
  assetName: "증권 계좌",
  assetType: "INVESTMENT",
  currency: "KRW",
  exchangeRate: 1,
} as unknown as Asset;
const holding = {
  rowId: 1,
  linked: false,
  holdingName: "가상 종목",
  holdingType: "STOCK",
  quantity: "10",
  avgPrice: "1000",
} as unknown as AssetHolding;

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  installDomStubs();
  // 지금 = 2026-12-03 20:30(폼의 기본 거래일시), 자산을 만든 시각 = 전날 19:13
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 3, 20, 30));
  st.previewArgs = [];
  st.earliest = "2026-12-02T19:13:00";
  st.previewError = null;
  st.saveError = null;
  st.reset.mockClear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  document.body.removeAttribute("style");
  vi.useRealTimers();
  await new Promise((r) => setTimeout(r, 50));
});

const mount = () =>
  act(() =>
    root.render(
      <AssetTradeDialog asset={asset} holding={holding} onClose={vi.fn()} />,
    ),
  );
const timeInput = () =>
  document.body.querySelector<HTMLInputElement>("input[type=time]")!;
const setTime = (v: string) => setInput(timeInput(), v);
const leaveTime = () =>
  act(() => {
    timeInput().dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  });
const openDate = () =>
  click(
    document.body.querySelector<HTMLElement>(
      'button[aria-label^="trade.date"]',
    ),
  );
const day = (key: string) =>
  document.body.querySelector<HTMLButtonElement>(`button[data-date="${key}"]`);
const done = () =>
  click(
    [...document.body.querySelectorAll<HTMLButtonElement>("button")].find(
      (b) => b.textContent === "savingGoal.done",
    ),
  );
const dateError = () =>
  document.body.querySelector("[data-slot=picker-row-error]")?.textContent ??
  null;

describe("매매 하한 — 날짜 · 시각 고르기", () => {
  it("폼을 열면 하한만 묻는 첫 미리보기를 부른다 — 거래일시 없이(서버의 지금)", () => {
    mount();
    const probe = st.previewArgs.find(
      (a) => a != null && (a as AssetTradeFormValues).tradeDate == null,
    ) as AssetTradeFormValues | undefined;
    expect(probe).toMatchObject({
      assetRowId: 11,
      tradeType: "BUY",
      holdingKey: "가상 종목",
      linked: false,
    });
  });

  it("하한 날보다 이른 날은 막히고 하한 날 · 그 뒤는 된다", () => {
    mount();
    openDate();
    expect(day("2026-12-01")?.getAttribute("aria-disabled")).toBe("true");
    expect(day("2026-12-02")?.getAttribute("aria-disabled")).toBeNull();
    expect(day("2026-12-03")?.getAttribute("aria-disabled")).toBeNull();
  });

  it("하한 날을 고르면 하한보다 이른 시각은 하한 시각으로 오른다", () => {
    mount();
    setTime("10:00");
    expect(timeInput().value).toBe("10:00"); // 오늘 10:00 은 하한(전날 19:13) 뒤라 그대로
    openDate();
    click(day("2026-12-02"));
    done();
    expect(timeInput().value).toBe("19:13");
    expect(timeInput().min).toBe("19:13");
  });

  it("하한 날의 시각 칸 — 이른 시각은 칸을 떠날 때 하한으로, 같은 시각 · 뒤는 그대로", () => {
    mount();
    openDate();
    click(day("2026-12-02"));
    done();
    setTime("08:00");
    expect(timeInput().value).toBe("08:00"); // 치는 중에는 올리지 않는다
    leaveTime();
    expect(timeInput().value).toBe("19:13");
    setTime("19:13");
    leaveTime();
    expect(timeInput().value).toBe("19:13");
    setTime("19:14");
    leaveTime();
    expect(timeInput().value).toBe("19:14");
  });

  it("하한이 없으면(기초 보유 · 옛 자산) 막지 않는다", () => {
    st.earliest = null;
    mount();
    openDate();
    expect(day("2026-12-01")?.getAttribute("aria-disabled")).toBeNull();
    expect(timeInput().min).toBe("");
  });
});

describe("AST_046 — 날짜 칸 오류 글", () => {
  it("미리보기가 AST_046 이면 서버 문구를 날짜 칸 아래에 — 미리보기 실패 띠가 아니다", async () => {
    st.previewError = ast046;
    mount();
    // 입력을 다 채우면 손을 멈춘 뒤(350ms) 거래일시를 실은 미리보기가 간다
    const inputs = [
      ...document.body.querySelectorAll<HTMLInputElement>(
        "[data-slot=text-input-value]",
      ),
    ];
    setInput(inputs[0]!, "3");
    setInput(inputs[1]!, "30000");
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400));
    });
    expect(dateError()).toBe(MSG);
    expect(document.body.textContent).not.toContain("query.failedNamed");
  });

  it("저장이 AST_046 이면 서버 문구를 날짜 칸 아래에 — 맨 위 Callout 은 없다", () => {
    st.saveError = ast046;
    mount();
    expect(dateError()).toBe(MSG);
    expect(document.querySelector('[role="alert"]')).toBeNull();
  });

  it("거래일시를 바꾸면 저장 때 받은 AST_046 을 걷는다", () => {
    st.saveError = ast046;
    mount();
    setTime("21:00");
    expect(st.reset).toHaveBeenCalled();
  });

  it("다른 저장 실패는 종전대로 맨 위 Callout — 날짜 칸 오류 없음", () => {
    st.saveError = { response: { data: { code: "ASSET_012", message: "x" } } };
    mount();
    expect(dateError()).toBeNull();
    expect(document.querySelector('[role="alert"]')?.textContent).toBe(
      "trade.saveInsufficientQty",
    );
  });
});
