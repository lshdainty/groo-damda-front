// 검색 시트 결과 자리의 끝 흐림 — 결과가 있을 때만(searchable-list.md "끝 흐림은 결과에만", groo-design #288)
//   · 결과 · 받는 동안 남긴 이전 결과 · 줄 스켈레톤 — 결과 자리에 줄이 있으니 Scroll Fog overlayBody 를 건다
//   · 0건 · 실패 — 이어질 목록이 없다. 흐림 없이 같은 자리에서 스크롤만 한다
//     (iPhone Safari 실측: 키보드를 올린 채 0건이 되면 결과 자리가 짧아져 "직접 추가" 줄이 아래 흐림 80 에 덮여 아주 흐렸다)
//   · 흐림만 걷는다 — 상자 · 안쪽 여백(위 20 · 아래 80)은 그대로라 안내 · 직접 추가 줄의 자리가 바뀌지 않는다
// 흐림은 스크롤 상자의 mask-image 로 건다(use-scroll-fog.ts). jsdom 은 토큰 CSS 를 읽지 않으므로 body 에 토큰을 둔다.
// react-query 는 진짜를 쓰고 API 만 바꾼다 — 응답은 시험이 손으로 놓아 준다
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { waitUntil } from "@/shared/lib/wait-until.test-utils";

import { click, installDomStubs, lastButton, setInput } from "./test-helpers";
import type { AssetForm } from "./use-asset-form";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

type Pending = {
  keyword: string;
  resolve: (v: unknown) => void;
  reject: (e: unknown) => void;
};
const api = vi.hoisted(() => ({
  stock: [] as Pending[],
  card: [] as Pending[],
}));
const latest = (list: Pending[]): Pending | undefined => list[list.length - 1];
const deferred = (list: Pending[], keyword: string) =>
  new Promise((resolve, reject) => list.push({ keyword, resolve, reject }));

vi.mock("@/features/stock/api/stockApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/stock/api/stockApi")>()),
  stockApi: {
    searchStocks: (keyword: string) => deferred(api.stock, keyword),
  },
}));
vi.mock("@/features/card-catalog/api/cardCatalogApi", () => ({
  cardCatalogApi: {
    search: (p?: { keyword?: string }) => deferred(api.card, p?.keyword ?? ""),
  },
}));

const { StockAddButton } = await import("./StockAddButton");
const { CardProductField } = await import("./CardProductField");
const { InstitutionField } = await import("./InstitutionField");

const TOKEN = "linear-gradient(#00000000 0%, #00000080 50%, #000000ff 100%)";

const stock = (symbol: string, nameKr: string) => ({
  rowId: Number(symbol),
  countryCode: "KR",
  marketCode: "KOSPI",
  symbol,
  nameKr,
  nameEn: null,
  securityType: "STOCK",
  currency: "KRW",
});
const stockPage = (content: unknown[]) => ({
  content,
  meta: {
    page: 0,
    size: 8,
    totalElements: content.length,
    totalPages: 1,
    first: true,
    last: true,
  },
});
const card = (rowId: number, cardName: string) => ({
  rowId,
  externalCardId: rowId,
  company: { rowId: 1, name: "현대카드", nameEng: "", logoUrl: null },
  cardName,
  cardType: "CREDIT",
  benefitType: "DISCOUNT",
  isDiscontinued: "N",
  onlyOnline: "N",
  launchDate: null,
  imgUrl: null,
  annualFee: null,
});
const cardPage = (content: unknown[]) => ({
  content,
  meta: { page: 0, size: 40, totalElements: content.length },
});

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  installDomStubs();
  api.stock = [];
  api.card = [];
  // 화면에서는 groo-tokens.css 가 준다 — 시트는 body 에 붙으므로 body 에 둔다
  document.body.style.setProperty("--gradient-fade-mask", TOKEN);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  document.body.removeAttribute("style");
  await new Promise((r) => setTimeout(r, 30));
});

const t = ((k: string, o?: { name?: string }) =>
  o?.name != null ? `${k}|${o.name}` : k) as AssetForm["t"];

type Which = "stock" | "card" | "institution";

function Form({ which }: { which: Which }) {
  const [holdings, setHoldings] = useState<unknown[]>([]);
  const [selectedCard, setSelectedCard] = useState<unknown>(undefined);
  const [brand, setBrand] = useState("");
  const f = {
    t,
    i18n: { language: "ko" },
    holdings,
    setHoldings,
    liveEnabled: true,
    manualHoldingType: "STOCK",
    cardType: "CREDIT",
    selectedCard,
    setSelectedCard,
    editingGroup: "bank",
    brand,
    setBrand,
    issues: {},
    showErrors: false,
  } as unknown as AssetForm;
  if (which === "stock") return <StockAddButton f={f} />;
  if (which === "card") return <CardProductField f={f} />;
  return <InstitutionField f={f} />;
}

function draw(which: Which) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <Form which={which} />
      </QueryClientProvider>,
    ),
  );
}

const wait = (ms: number) =>
  act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
/** 검색은 마지막 입력 뒤 300ms 에 나간다 — 정해 둔 350ms 대신 그 검색어의 요청이 나갈 때까지 본다
 *  (덜 기다리면 아래 answer 가 앞 검색어의 요청에 답해 버린다) */
const sent = async (list: Pending[], keyword: string) => {
  await waitUntil(() => latest(list)?.keyword === keyword);
  expect(latest(list)?.keyword).toBe(keyword);
};
const answer = async (list: Pending[], body: unknown) => {
  const last = latest(list);
  if (!last) throw new Error("나간 요청이 없다");
  await act(async () => {
    last.resolve(body);
    await Promise.resolve();
  });
  await wait(0);
};
const fail = async (list: Pending[]) => {
  await act(async () => {
    latest(list)!.reject(new Error("서버 오류"));
    await Promise.resolve();
  });
  await wait(0);
};
const input = () =>
  document.body.querySelector<HTMLInputElement>("input[role=combobox]")!;
/** 결과 자리 — 검색칸 아래 스크롤 상자(Scroll Fog overlayBody) */
const results = () => {
  const boxes = document.body.querySelectorAll<HTMLElement>(
    "[data-slot=scroll-fog]",
  );
  expect(boxes).toHaveLength(1);
  return boxes[0]!;
};
/** 흐림이 걸렸는지 — 스크롤 상자의 마스크 */
const fogged = (el: HTMLElement) =>
  el.style.getPropertyValue("mask-image") !== "" &&
  el.style.getPropertyValue("-webkit-mask-image") !== "";
const content = (el: HTMLElement) =>
  el.querySelector<HTMLElement>("[data-slot=scroll-fog-content]")!;
const empty = () =>
  document.body.querySelector("[data-slot=searchable-list-empty]");
const skeleton = () =>
  document.body.querySelector("[data-slot=searchable-list-skeleton]");
const skeletonPhase = () =>
  skeleton()?.querySelector("[data-slot=skeleton]")?.getAttribute("data-wait");
const titles = () =>
  [...document.body.querySelectorAll<HTMLElement>("[role=option]")].map(
    (o) =>
      o.querySelector("[data-slot=searchable-list-item-title]")?.textContent,
  );

/** 흐림만 걷고 자리는 그대로 — 같은 overlayBody 상자 · 스크롤 여유 · 안쪽 여백(위 20 · 아래 80) */
function expectSamePlace(el: HTMLElement) {
  expect(el.dataset.use).toBe("overlayBody");
  expect(el.className).toContain("overflow-y-auto");
  expect(el.className).toContain("scroll-pt-[20px]");
  expect(el.className).toContain("scroll-pb-[80px]");
  expect(content(el).className).toContain("pt-[20px]");
  expect(content(el).className).toContain("pb-[80px]");
}

describe("종목 추가 — 끝 흐림은 결과가 있을 때만", () => {
  const open = () => {
    draw("stock");
    click(lastButton("holdings.addStock"));
  };

  it("결과가 오면 흐림을 건다", async () => {
    open();
    setInput(input(), "삼성");
    await sent(api.stock, "삼성");
    await answer(api.stock, stockPage([stock("005930", "삼성전자")]));
    expect(titles()).toEqual(["삼성전자", "holdings.addManual|삼성"]);
    expect(fogged(results())).toBe(true);
    expect(results().dataset.fog).toBeUndefined();
  });

  it("처음 받는 동안 — 빈 자리(quiet) · 줄 스켈레톤(waiting) 모두 흐림을 건다", async () => {
    open();
    setInput(input(), "삼성");
    expect(skeletonPhase()).toBe("quiet");
    expect(fogged(results())).toBe(true);
    // 보낸 뒤(300ms) 1초 — 정해 둔 1420ms 대신 waiting 이 설 때까지 본다. 1초 전에 서지 않았는지는 걸린 시간의 아래 한도로
    // (기계가 바빠 늦어지는 것은 시간을 늘릴 뿐이라 아래 한도는 흔들리지 않는다)
    const typedAt = performance.now();
    await waitUntil(() => skeletonPhase() === "waiting");
    expect(performance.now() - typedAt).toBeGreaterThanOrEqual(1250);
    expect(skeletonPhase()).toBe("waiting");
    expect(fogged(results())).toBe(true);
  });

  it("검색어를 바꿔 받는 동안 남긴 이전 결과에도 흐림을 건다", async () => {
    open();
    setInput(input(), "삼성");
    await sent(api.stock, "삼성");
    await answer(api.stock, stockPage([stock("005930", "삼성전자")]));
    setInput(input(), "삼성전");
    await sent(api.stock, "삼성전");
    // 이전 결과가 서 있는 동안(보낸 뒤 1초 안)
    expect(titles()[0]).toBe("삼성전자");
    expect(skeleton()).toBeNull();
    expect(fogged(results())).toBe(true);
  });

  it("0건이면 흐림을 걷는다 — 안내와 그 아래 직접 추가 줄은 흐림 없이 같은 자리에서 스크롤만", async () => {
    open();
    setInput(input(), "zzz");
    await sent(api.stock, "zzz");
    await answer(api.stock, stockPage([]));
    expect(empty()).not.toBeNull();
    expect(titles()).toEqual(["holdings.addManual|zzz"]);
    const box = results();
    expect(fogged(box)).toBe(false);
    expect(box.dataset.fog).toBe("off");
    // 안내 · 직접 추가 줄은 그 상자 안(검색칸 아래 같은 자리)
    expect(box.contains(empty())).toBe(true);
    expect(box.querySelector("[role=option]")).not.toBeNull();
    expectSamePlace(box);
  });

  it("결과 → 0건 → 결과 — 상자를 바꿔 끼우지 않고 흐림만 걷었다 건다", async () => {
    open();
    setInput(input(), "삼성");
    await sent(api.stock, "삼성");
    await answer(api.stock, stockPage([stock("005930", "삼성전자")]));
    const box = results();
    expect(fogged(box)).toBe(true);
    setInput(input(), "zzz");
    await sent(api.stock, "zzz");
    await answer(api.stock, stockPage([]));
    expect(results()).toBe(box);
    expect(fogged(box)).toBe(false);
    setInput(input(), "삼성");
    // 앞에서 받은 검색어 — 300ms 뒤 캐시의 결과가 다시 선다(옛 350ms 고정 대기)
    await waitUntil(() => titles()[0] === "삼성전자");
    expect(titles()[0]).toBe("삼성전자");
    expect(results()).toBe(box);
    expect(fogged(box)).toBe(true);
  });

  it("실패하면 흐림을 걷는다", async () => {
    open();
    setInput(input(), "삼성");
    await sent(api.stock, "삼성");
    await fail(api.stock);
    expect(
      document.body.querySelector("[data-slot=searchable-list-error]"),
    ).not.toBeNull();
    const box = results();
    expect(fogged(box)).toBe(false);
    expectSamePlace(box);
  });
});

describe("카드 상품 고르기 — 끝 흐림은 결과가 있을 때만", () => {
  const open = async () => {
    draw("card");
    click(
      document.body.querySelector<HTMLButtonElement>(
        "button[aria-haspopup=dialog]",
      ),
    );
  };

  it("처음 받는 동안(스켈레톤)과 결과에는 흐림, 0건 · 실패에는 없다", async () => {
    await open();
    expect(skeleton()).not.toBeNull();
    expect(fogged(results())).toBe(true);
    await answer(api.card, cardPage([card(1, "현대 ZERO")]));
    expect(titles()).toEqual(["현대 ZERO"]);
    expect(fogged(results())).toBe(true);

    setInput(input(), "zzz");
    await sent(api.card, "zzz");
    await answer(api.card, cardPage([]));
    expect(empty()).not.toBeNull();
    expect(fogged(results())).toBe(false);
    expectSamePlace(results());

    setInput(input(), "현대");
    await sent(api.card, "현대");
    await fail(api.card);
    expect(
      document.body.querySelector("[data-slot=searchable-list-error]"),
    ).not.toBeNull();
    expect(fogged(results())).toBe(false);
  });
});

describe("기관 고르기 — 끝 흐림은 결과가 있을 때만", () => {
  it("목록 · 걸러진 결과에는 흐림, 0건에는 없다", () => {
    draw("institution");
    click(
      document.body.querySelector<HTMLButtonElement>(
        "button[aria-haspopup=dialog]",
      ),
    );
    expect(titles().length).toBeGreaterThan(0);
    expect(fogged(results())).toBe(true);
    setInput(input(), "zzz");
    expect(empty()).not.toBeNull();
    expect(fogged(results())).toBe(false);
    expectSamePlace(results());
    setInput(input(), "");
    expect(fogged(results())).toBe(true);
  });
});
