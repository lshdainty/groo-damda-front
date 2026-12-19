// 거래 기록 상세(I-17 50 · 10-25 줄 끝 ⋮ 원칙) — 줄 누름 = 들어가기(조회), 동작은 바닥 왼쪽 [거래 취소] 하나
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AssetTrade } from "@/entities/asset";
import { stripInvisibleBreaks } from "@/shared/lib/copy-clean";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
// 기본은 1280 이상 대화상자 쪽을 본다(시트는 같은 본문 · 같은 바닥 단추). 바닥 [거래 취소] 의 색은 두 폭 모두 본다
vi.mock("@/shared/ds/overlay", async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useWideSurface: () => wideSurface,
}));
let wideSurface = true;

const { TradeDetailSurface } = await import("./TradeDetailSurface");

const sell = {
  rowId: 2,
  tradeType: "SELL",
  holdingKey: "숲빛전자",
  quantity: "30",
  amount: 2_100_000,
  fee: 0,
  realizedPl: 250_000,
  tradeDate: "2026-10-09T10:00:00",
} as unknown as AssetTrade;

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  wideSurface = true;
  // 본문 스크롤 재기(use-body-scroll)가 ResizeObserver 를 쓴다 — jsdom 에 없다
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const mask = (s: string) => s;
const text = () => stripInvisibleBreaks(document.body.textContent ?? "");

describe("TradeDetailSurface", () => {
  it("종류 · 종목 · 수량 · 단가 · 금액 · 실현손익 · 일시를 키-값 줄로 보인다", () => {
    act(() =>
      root.render(
        <TradeDetailSurface
          trade={sell}
          mask={mask}
          onClose={() => {}}
          onCancelTrade={() => {}}
        />,
      ),
    );
    const t = text();
    expect(t).toContain("trade.sell");
    expect(t).toContain("숲빛전자");
    expect(t).toContain("70,000원"); // 단가 = 금액 ÷ 수량
    expect(t).toContain("2,100,000원");
    expect(t).toContain("+250,000원");
    // 거래 일시 — 요일 · 시각 12시간(다른 해면 앞에 "2026년 " 이 붙는다)
    expect(t).toContain("10월 9일 (금) 오전 10:00");
    expect(t).not.toContain("2026-10-09");
    // 수수료 0 은 줄을 그리지 않는다
    expect(t).not.toContain("trade.feeLabel");
  });

  it("동작은 [거래 취소] 하나 — ⋮ · 다른 단추가 없고, 누르면 확인으로 넘긴다", () => {
    const cancelled: number[] = [];
    act(() =>
      root.render(
        <TradeDetailSurface
          trade={sell}
          mask={mask}
          onClose={() => {}}
          onCancelTrade={() => cancelled.push(sell.rowId)}
        />,
      ),
    );
    const btn = [...document.body.querySelectorAll("button")].find(
      (b) => b.textContent === "trade.deleteAction",
    );
    expect(btn).toBeDefined();
    act(() => btn!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(cancelled).toEqual([2]);
    expect(document.body.querySelector("[aria-label*='ellipsis']")).toBeNull();
  });

  it("금액 가림을 따른다 — 단가 · 금액 · 실현손익이 마스크를 거친다", () => {
    act(() =>
      root.render(
        <TradeDetailSurface
          trade={sell}
          mask={() => "••••"}
          onClose={() => {}}
          onCancelTrade={() => {}}
        />,
      ),
    );
    expect(text()).not.toContain("2,100,000");
    expect(text()).toContain("••••");
  });

  // button.md "가장자리 맞춤" — flush 는 ghostColor 를 덮어(neutralSubtle) 빨강이 사라지므로 삭제(critical)에는 쓰지 않는다.
  // 1280 미만 시트에서 flush="left" 를 써 [거래 취소] 가 회색으로 보였다
  it.each([
    ["1280 이상 대화상자", true],
    ["1280 미만 시트", false],
  ])(
    "%s — [거래 취소] 는 ghost critical 빨간 글자, flush 가 없다",
    (_, wide) => {
      wideSurface = wide;
      act(() =>
        root.render(
          <TradeDetailSurface
            trade={sell}
            mask={mask}
            onClose={() => {}}
            onCancelTrade={() => {}}
          />,
        ),
      );
      const btn = [...document.body.querySelectorAll("button")].find(
        (b) => b.textContent === "trade.deleteAction",
      )!;
      const cls = btn.className.split(/\s+/);
      expect(cls).toContain("text-fg-critical");
      // flush 의 흔적 — 왼쪽 여백 0 · 텍스트 버튼 글자색(neutralSubtle → 누르면 fg-neutral)
      expect(cls).not.toContain("pl-0");
      expect(cls).not.toContain("text-fg-neutral-subtle");
      // 누름 · 호버 글자색 반응(텍스트 버튼) — ghost critical 은 글자색이 아니라 바탕으로 반응한다
      expect(cls.filter((c) => /^(hover|active):text-/.test(c))).toEqual([]);
    },
  );

  // button.md "모달 footer 는 small" · dialog.md 바닥 "Button small 36" — 시트는 large 48(bottom-sheet.md 바닥).
  // 화면은 1280 이상에서 크기를 주지 않고(size={undefined}) 바닥 부품(DialogFooter)이 small 을 넣는다 —
  // 코드만 읽으면 기본 medium 40 으로 보이는 자리라 실제로 그린 크기를 잠근다
  it.each([
    ["1280 이상 대화상자", "min-h-[36px]", true],
    ["1280 미만 시트", "min-h-[48px]", false],
  ])("%s — 바닥 [거래 취소] 의 높이는 %s", (_, height, wide) => {
    wideSurface = wide;
    act(() =>
      root.render(
        <TradeDetailSurface
          trade={sell}
          mask={mask}
          onClose={() => {}}
          onCancelTrade={() => {}}
        />,
      ),
    );
    const btn = [...document.body.querySelectorAll("button")].find(
      (b) => b.textContent === "trade.deleteAction",
    )!;
    expect(btn.className.split(/\s+/)).toContain(height);
  });

  it("종목 값 아래 작게 코드 — 이름과 다를 때만(QA A, 앱 거래 상세와 같은 자리)", () => {
    const coded = {
      ...sell,
      linked: false,
      holdingKey: "애플",
      tossSymbol: "AAPL",
      nameKr: "애플",
      nameEn: "Apple",
      holdingAlias: "내 애플",
    } as unknown as AssetTrade;
    act(() =>
      root.render(
        <TradeDetailSurface
          trade={coded}
          mask={mask}
          onClose={() => {}}
          onCancelTrade={() => {}}
        />,
      ),
    );
    const t = text();
    expect(t).toContain("내 애플");
    expect(t).toContain("AAPL");
    // 코드 없는 수동 거래는 보조 줄이 없다
    act(() =>
      root.render(
        <TradeDetailSurface
          trade={sell}
          mask={mask}
          onClose={() => {}}
          onCancelTrade={() => {}}
        />,
      ),
    );
    expect(text()).not.toContain("AAPL");
  });
});
