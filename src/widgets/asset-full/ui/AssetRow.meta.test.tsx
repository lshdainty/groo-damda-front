// 자산 줄 설명(Tag Group truncate) — 이름 항목(기관 · 보유 종목 이름 · 메모)만 말줄임으로 줄고, 상태 글은 줄지 않는다
// (tag-group.md:62 "말줄임으로 줄이는 것은 이름 항목뿐" · groo-design#344). 보유가 없을 때의 "보유 종목 없음"/"No holdings" 는
// 상태 글이라 shrink 0(FIXED) — 자리가 모자라면 "No holdi…" 로 잘리지 않고 항목째 다음 줄로 넘어간다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Asset, AssetHolding } from "@/entities/asset";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: { name?: string; n?: number }) =>
      k === "holdings.emptySub"
        ? "No holdings"
        : k === "holdings.firstAndMore"
          ? `${o?.name} +${o?.n}`
          : k,
    i18n: { language: "en" },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

const { AssetRow } = await import("./AssetRow");

const invest = (holdings: AssetHolding[] = []): Asset =>
  ({
    rowId: 7,
    userRowId: 1,
    assetName: "토스증권",
    assetType: "INVESTMENT",
    balance: 0,
    cashBalance: 0,
    holdingBalance: 0,
    currency: "KRW",
    exchangeRate: 1,
    color: null,
    institution: "토스",
    memo: null,
    sortOrder: 0,
    isIncludedInTotal: "Y",
    isAmountHidden: "N",
    cardCatalog: null,
    holdings,
  }) as Asset;

const holding = {
  linked: false,
  holdingName: "삼성전자",
  nameKr: "삼성전자",
  nameEn: "삼성전자",
} as unknown as AssetHolding;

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

const render = (asset: Asset) =>
  act(() =>
    root.render(
      <AssetRow
        asset={asset}
        card="asset.investments"
        onOpenDetail={() => {}}
      />,
    ),
  );

/** 글을 담은 항목과 그 항목이 든 칸(RUN · FIXED) */
function itemOf(text: string) {
  const item = Array.from(
    container.querySelectorAll<HTMLElement>("[data-slot=tag-group-item]"),
  ).find((e) => e.textContent?.includes(text));
  return {
    item,
    cell: item?.closest<HTMLElement>(
      "[data-slot=tag-group-run], [data-slot=tag-group-fixed]",
    ),
  };
}

describe("자산 줄 설명 — 상태 글은 줄지 않는다(tag-group.md:62)", () => {
  it("상태 글은 잘리지 않고 넘어감 — 보유 종목 없음은 shrink 0 칸(FIXED)이고 기관 이름만 줄어드는 칸(RUN)이다", () => {
    render(invest());
    const status = itemOf("No holdings");
    expect(status.item?.style.flexShrink).toBe("0");
    expect(status.cell?.dataset.slot).toBe("tag-group-fixed");
    // FIXED 는 줄지 않는다 — 자리가 모자라면 묶음의 flex-wrap 으로 항목째 다음 줄로 간다
    expect(status.cell?.className).toContain("flex-none");
    expect(
      container.querySelector("[data-slot=tag-group]")?.className,
    ).toContain("flex-wrap");

    const inst = itemOf("토스");
    expect(inst.item?.style.flexShrink).toBe("2");
    expect(inst.cell?.dataset.slot).toBe("tag-group-run");
  });

  it("보유 종목 이름은 이름 항목이라 그대로 줄어든다(shrink 1 · RUN)", () => {
    render(invest([holding]));
    const name = itemOf("삼성전자");
    expect(name.item?.style.flexShrink).toBe("1");
    expect(name.cell?.dataset.slot).toBe("tag-group-run");
  });
});
