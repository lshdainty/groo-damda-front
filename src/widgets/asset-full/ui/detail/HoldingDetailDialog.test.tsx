// 보유 종목 줄 → 보유 상세(groo-design #328 bottom-sheet.md "보유 상세 — 바닥 [매도] · [매수]").
// 줄: 매매 단추 없이 끝 꺾쇠, 누르면 보유 상세. 머리 = 종목 이름 + 줄의 메타 줄, 본문 = 평가액 · (오늘) · 수량 · 매수원가(값 없는 줄은 뺀다),
// 바닥 = [매도] brandSolid 왼쪽 · [매수] criticalSolid 오른쪽 large 반씩(1280 이상 Dialog 에서도). [매도] · [매수] 는 같은 표면 안
// 다음 단계로 매매 폼(누른 쪽을 고른 채), ← 로 보유 상세 — 초점은 새 단계 제목, 돌아오면 누른 단추.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Asset, AssetHolding } from "@/entities/asset";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const st = vi.hoisted(() => ({ holdings: [] as unknown[] }));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      o ? `${k}(${Object.values(o).join("|")})` : k,
    i18n: { language: "ko" },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@/features/asset", () => ({
  holdingsOf: () => st.holdings,
  useAssetTrades: () => ({ data: [], isLoading: false, isError: false }),
  useDeleteTrade: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/features/subscription/model/useSubscription", () => ({
  useMyFeatures: () => ({
    data: { features: ["SECURITIES"], connectedBrokers: ["TOSS"] },
  }),
}));
// 시세는 가짜로만 — 005930 70,000원(전일 69,000원). 나무 · 토스 호출 없음
vi.mock("@/features/stock/model/useLivePrices", () => ({
  useLivePrices: () => ({
    quoteOf: (s: string) =>
      s === "005930" ? { price: 70_000, currency: "KRW" } : undefined,
    unitKrw: (s: string) => (s === "005930" ? 70_000 : null),
    prevUnitKrw: (s: string) => (s === "005930" ? 69_000 : null),
    currencyOf: () => undefined,
    failed: false,
    failedShows: null,
    retrying: false,
    retry: vi.fn(),
  }),
}));
vi.mock("@/shared/ds/snackbar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/ds/snackbar")>()),
  useSnackbar: () => ({ show: vi.fn(), dismiss: vi.fn() }),
}));
// 매매 폼 자체는 AssetTradeStep.*.test 가 본다 — 여기서는 단계가 바뀌는 길만(고른 종류 · ← · 쓴 값)
const step = vi.hoisted(() => ({ dirty: false }));
vi.mock("../AssetTradeStep", async () => {
  const { ResponsiveDialogBody } = await import("@/shared/ds/dialog");
  const { useEffect } = await import("react");
  return {
    AssetTradeStep: ({
      defaultType,
      onStateChange,
    }: {
      defaultType: string;
      onStateChange: (s: { dirty: boolean; busy: boolean }) => void;
    }) => {
      useEffect(() => {
        onStateChange({ dirty: step.dirty, busy: false });
      }, [onStateChange]);
      return (
        <ResponsiveDialogBody>
          <p data-trade-type={defaultType}>{defaultType}</p>
        </ResponsiveDialogBody>
      );
    },
  };
});

const { HoldingsSection } = await import("./HoldingsSection");

const asset = {
  rowId: 9,
  assetName: "연금 증권",
  assetType: "INVESTMENT",
  isAmountHidden: "N",
  currency: "KRW",
} as unknown as Asset;

const manual: AssetHolding = {
  rowId: 2,
  holdingType: "STOCK",
  linked: false,
  holdingName: "가람전자",
  quantity: "3",
  holdingValue: 210_000,
  totalCost: 200_000,
  nameKr: null,
  nameEn: null,
};
const manualNoQty: AssetHolding = {
  ...manual,
  rowId: 3,
  holdingName: "빈수량",
  quantity: "0",
  totalCost: null,
};
const linked: AssetHolding = {
  rowId: 1,
  holdingType: "STOCK",
  linked: true,
  tossSymbol: "005930",
  quantity: "10",
  holdingName: null,
  totalCost: 650_000,
  nameKr: "숲빛전자",
  nameEn: "Forest Electronics",
};

function setWide(wide: boolean) {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.matchMedia = ((query: string) => ({
    matches: wide && query.includes("min-width: 1280px"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  step.dirty = false;
  setWide(false);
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

const rowOf = (name: string) =>
  [...container.querySelectorAll("button")].find((b) =>
    b.textContent?.includes(name),
  )!;
const surface = () =>
  document.querySelector<HTMLElement>(
    "[data-slot=bottom-sheet-content], [data-slot=dialog-content]",
  );
const kvLabels = () =>
  [...(surface()?.querySelectorAll("[data-slot=list-title]") ?? [])].map(
    (e) => e.textContent,
  );
const footerButtons = () =>
  [
    ...(surface()?.querySelectorAll("[data-holding-trade]") ?? []),
  ] as HTMLButtonElement[];
const open = (name: string) => act(() => rowOf(name).click());

describe("보유 종목 줄", () => {
  it("매매 단추 없이 누르는 줄 + 끝 꺾쇠", () => {
    st.holdings = [manual];
    act(() => root.render(<HoldingsSection asset={asset} />));
    expect(container.textContent).not.toContain("trade.entryBuy");
    expect(container.textContent).not.toContain("trade.entrySell");
    const row = rowOf("가람전자").closest("li")!;
    expect(row.querySelector("svg[class*=chevron-right]")).not.toBeNull();
  });

  // list.md 150 · 177 — 값과 꺾쇠가 뒤 붙이개 바로 아래 따로 서야 좁은 줄(줄 안 폭 < 16em)에서 값만 본문 아래로 내려가고
  // 꺾쇠는 줄 끝에 남는다. 한 요소로 싸면 ds 가 둘을 가르지 못해 값까지 줄 끝에 남는다(이름 칸이 눌린다)
  it("값과 꺾쇠는 뒤 붙이개 바로 아래 따로 — 좁은 줄에서 값만 내려간다", () => {
    st.holdings = [manual];
    act(() => root.render(<HoldingsSection asset={asset} />));
    const suffix = rowOf("가람전자")
      .closest("li")!
      .querySelector<HTMLElement>("[data-slot=list-suffix]")!;
    const kids = Array.from(suffix.children);
    expect(kids).toHaveLength(2);
    expect(kids[0]!.tagName).toBe("SPAN");
    expect(kids[0]!.textContent?.replace(/\u200B/g, "")).toMatch(/\d,\d{3}/);
    expect(kids[1]!.tagName.toLowerCase()).toBe("svg");
  });
});

describe("보유 상세", () => {
  it("직접 입력 — 제목 이름 · 설명 메타 줄 · 평가액 · 수량 · 매수원가, 오늘 없음", () => {
    st.holdings = [manual];
    act(() => root.render(<HoldingsSection asset={asset} />));
    open("가람전자");
    expect(
      surface()?.querySelector("[data-slot=bottom-sheet-title]")?.textContent,
    ).toBe("가람전자");
    expect(
      surface()?.querySelector("[data-slot=bottom-sheet-description]")
        ?.textContent,
    ).toContain("holdings.manualSub");
    expect(kvLabels()).toEqual([
      "holdings.detailValuation",
      "trade.quantity",
      "holdings.totalCost",
    ]);
    expect(surface()?.querySelector("[data-slot=delta]")).toBeNull();
  });

  it("수량 0 · 매수원가 없음 — 그 줄을 뺀다", () => {
    st.holdings = [manualNoQty];
    act(() => root.render(<HoldingsSection asset={asset} />));
    open("빈수량");
    expect(kvLabels()).toEqual(["holdings.detailValuation"]);
  });

  it("시세를 받는 연동 종목 — 평가액 아래 오늘 증감 줄", () => {
    st.holdings = [linked];
    act(() => root.render(<HoldingsSection asset={asset} />));
    open("숲빛전자");
    expect(kvLabels()).toEqual([
      "holdings.detailValuation",
      "holdings.detailToday",
      "trade.quantity",
      "holdings.totalCost",
    ]);
    expect(surface()?.querySelector("[data-slot=delta]")).not.toBeNull();
  });

  for (const wide of [false, true]) {
    it(`바닥 [매도] brandSolid 왼쪽 · [매수] criticalSolid 오른쪽, large 반씩(${wide ? "Dialog" : "시트"})`, () => {
      setWide(wide);
      st.holdings = [manual];
      act(() => root.render(<HoldingsSection asset={asset} />));
      open("가람전자");
      const [sell, buy] = footerButtons() as [
        HTMLButtonElement,
        HTMLButtonElement,
      ];
      expect(sell.textContent).toBe("trade.entrySell");
      expect(buy.textContent).toBe("trade.entryBuy");
      expect(sell.className).toContain("bg-bg-brand-solid");
      expect(buy.className).toContain("bg-bg-critical-solid");
      for (const b of [sell, buy]) {
        // large 48 — Dialog 바닥이 small 로 바꾸지 않는다
        expect(b.className).toContain("min-h-[48px]");
        expect(b.getAttribute("data-fit")).toBeNull();
      }
      // 한 짝 버튼(반씩 · 사이 8) 안 — Dialog 바닥의 "small 오른쪽 모음" 이 아니다(시트 바닥은 그 자체가 짝 버튼)
      const pair = wide
        ? "[data-slot=responsive-pair]"
        : "[data-slot=bottom-sheet-footer]";
      expect(sell.closest(pair)).not.toBeNull();
      expect(sell.closest(pair)).toBe(buy.closest(pair));
    });
  }

  for (const [label, type] of [
    ["trade.entrySell", "SELL"],
    ["trade.entryBuy", "BUY"],
  ] as const) {
    it(`[${label}] — 같은 표면 안 매매 단계(${type} 고른 채), 초점은 제목 · ← 로 돌아오면 누른 단추`, () => {
      st.holdings = [manual];
      act(() => root.render(<HoldingsSection asset={asset} />));
      open("가람전자");
      const before = surface();
      const btn = footerButtons().find((b) => b.textContent === label)!;
      act(() => btn.click());
      // 새 표면이 아니라 같은 표면의 다음 단계
      expect(surface()).toBe(before);
      expect(document.querySelectorAll("[role=dialog]")).toHaveLength(1);
      expect(surface()?.querySelector("[data-trade-type]")?.textContent).toBe(
        type,
      );
      expect(document.activeElement?.getAttribute("data-slot")).toBe(
        "bottom-sheet-title",
      );

      act(() =>
        surface()!
          .querySelector<HTMLButtonElement>("[data-slot=bottom-sheet-back]")!
          .click(),
      );
      expect(surface()?.querySelector("[data-trade-type]")).toBeNull();
      expect(kvLabels()).toContain("holdings.detailValuation");
      expect(document.activeElement?.textContent).toBe(label);
    });
  }

  it("매매 단계에 쓴 값이 있으면 ← 전에 묻는다 — 남기로 하면 단계에 남는다", () => {
    step.dirty = true;
    st.holdings = [manual];
    act(() => root.render(<HoldingsSection asset={asset} />));
    open("가람전자");
    act(() =>
      footerButtons()
        .find((b) => b.textContent === "trade.entryBuy")!
        .click(),
    );
    act(() =>
      surface()!
        .querySelector<HTMLButtonElement>("[data-slot=bottom-sheet-back]")!
        .click(),
    );
    const alert = document.querySelector("[role=alertdialog]");
    expect(alert).not.toBeNull();
    expect(surface()?.querySelector("[data-trade-type]")?.textContent).toBe(
      "BUY",
    );
  });
});
