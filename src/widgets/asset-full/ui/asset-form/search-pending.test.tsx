// 서버 검색의 받는 중 — 종목 추가 · 카드 상품 고르기(searchable-list.md "서버 검색은 300ms 기다립니다" · "결과 없음")
//   · 받는 동안(치는 300ms · 한글 조합 · 질의) 0건 안내를 두지 않는다 — dev 실측: "'삼성'에 대한 검색 결과가 없어요" 가 2초 비쳤다
//   · 이전 결과가 있으면 그대로 둔다 · 처음 받는 것이면 0 ~ 1초 빈 자리(스켈레톤이 보이지 않게 높이만) → 1초부터 줄 스켈레톤
//   · 0건 안내는 응답이 실제로 0건일 때만
// react-query 는 진짜를 쓰고 API 만 바꾼다 — 응답은 시험이 손으로 놓아 준다(지연)
// 시계는 가짜다(vi.useFakeTimers) — 진짜 시계로 재면 바쁜 CI 에서 "250ms 마다 한 글자" 가 300ms 를 넘어 요청이 먼저 나갔다
//   (PR #706 CI). 300ms · 1초 · 5초의 경계를 재는 시험이라 실제 시간에 기대면 안 된다
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
/** 마지막으로 나간 요청 */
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
  vi.useFakeTimers();
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  installDomStubs();
  api.stock = [];
  api.card = [];
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.removeAttribute("style");
  // 남은 타이머(질의 gc · 기다림 시계)는 가짜 시계와 함께 버린다 — 다음 시험으로 넘어가지 않는다
  vi.useRealTimers();
});

const t = ((k: string, o?: { name?: string }) =>
  o?.name != null ? `${k}|${o.name}` : k) as AssetForm["t"];

function Form({ which }: { which: "stock" | "card" }) {
  const [holdings, setHoldings] = useState<unknown[]>([]);
  const [selectedCard, setSelectedCard] = useState<unknown>(undefined);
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
    issues: {},
    showErrors: false,
  } as unknown as AssetForm;
  return which === "stock" ? (
    <StockAddButton f={f} />
  ) : (
    <CardProductField f={f} />
  );
}

function draw(which: "stock" | "card") {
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

/**
 * 가짜 시계를 ms 만큼 돌린다 — 1ms 씩 act 하나로. act(async) 는 안에서 생긴 갱신을 끝날 때 한 번에 그리므로 한 번에 크게 돌리면
 * 300ms 에 보낸 검색어가 다 돈 뒤에야 그려져(그때서야 질의 · 기다림 시계가 선다) 시계가 밀린다. 1ms 씩이면 타이머가 부른 갱신을
 * 그 시각에 그린다
 */
const wait = async (ms: number) => {
  for (let i = 0; i < ms; i++) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
  }
  if (ms === 0) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
  }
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
const input = () =>
  document.body.querySelector<HTMLInputElement>("input[role=combobox]")!;
const empty = () =>
  document.body.querySelector("[data-slot=searchable-list-empty]");
const skeleton = () =>
  document.body.querySelector("[data-slot=searchable-list-skeleton]");
/** 줄 스켈레톤이 보이는지 — 0 ~ 1초는 "quiet"(보이지 않게 높이만), 1초부터 "waiting" */
const skeletonPhase = () =>
  skeleton()?.querySelector("[data-slot=skeleton]")?.getAttribute("data-wait");
const options = () => [
  ...document.body.querySelectorAll<HTMLElement>("[role=option]"),
];
const titles = () =>
  options().map(
    (o) =>
      o.querySelector("[data-slot=searchable-list-item-title]")?.textContent,
  );
const compose = (type: "compositionstart" | "compositionend") =>
  act(() => {
    input().dispatchEvent(
      new CompositionEvent(type, { bubbles: true, data: "" }),
    );
  });
/** 오래 걸림 글 — 5초부터 첫 스켈레톤 위에 */
const slowNote = () =>
  [...document.body.querySelectorAll("[data-slot=loading-region] > p")].find(
    (p) => p.textContent?.includes("평소보다 오래 걸리고 있어요"),
  );

describe("종목 추가 — 받는 동안 0건 안내가 비치지 않는다", () => {
  const open = () => {
    draw("stock");
    click(lastButton("holdings.addStock"));
  };

  it("치는 동안(300ms 전 — 아직 보내지 않았다)은 0건 안내 대신 빈 자리", () => {
    open();
    setInput(input(), "삼");
    expect(empty()).toBeNull();
    // 빈 자리 — 줄 스켈레톤은 두되 0 ~ 1초는 보이지 않는다(높이만 지킨다)
    expect(skeleton()).not.toBeNull();
    expect(skeletonPhase()).toBe("quiet");
    // 직접 추가 줄도 받은 뒤에 선다
    expect(options()).toHaveLength(0);
  });

  it("처음 받는 동안 — 보낸 뒤 1초까지 빈 자리, 1초가 넘으면 줄 스켈레톤 다섯 · 0건 안내는 없다", async () => {
    open();
    setInput(input(), "삼성");
    // 마지막 입력 뒤 300ms 에 보낸다 — 시계는 여기서부터(searchable-list.md 158행)
    await wait(320);
    expect(api.stock.map((r) => r.keyword)).toEqual(["삼성"]);
    expect(empty()).toBeNull();
    expect(skeletonPhase()).toBe("quiet");
    // 보낸 뒤 0.9초(입력 뒤 1.2초) — 아직 빈 자리. 입력 때부터 재면 여기서 스켈레톤이 나왔다
    await wait(880);
    expect(skeletonPhase()).toBe("quiet");
    // 보낸 뒤 1.1초
    await wait(200);
    expect(empty()).toBeNull();
    expect(skeletonPhase()).toBe("waiting");
    expect(
      document.body.querySelectorAll(
        "[data-slot=searchable-list-skeleton-row]",
      ),
    ).toHaveLength(5);
    await answer(api.stock, stockPage([stock("005930", "삼성전자")]));
    expect(skeleton()).toBeNull();
    expect(titles()).toEqual(["삼성전자", "holdings.addManual|삼성"]);
  });

  it("검색어를 바꿔 다시 받는 동안 이전 결과는 1초까지 — 1초가 넘으면 줄 스켈레톤(바로 보인다) · 0건 안내 없이", async () => {
    open();
    setInput(input(), "삼성");
    await wait(350);
    await answer(
      api.stock,
      stockPage([stock("005930", "삼성전자"), stock("006400", "삼성SDI")]),
    );
    expect(titles().slice(0, 2)).toEqual(["삼성전자", "삼성SDI"]);
    // 치는 300ms
    setInput(input(), "삼성전");
    expect(titles().slice(0, 2)).toEqual(["삼성전자", "삼성SDI"]);
    await wait(320);
    expect(latest(api.stock)?.keyword).toBe("삼성전");
    // 질의가 도는 동안 — 보낸 뒤 1초까지는 이전 결과(보낸 뒤 0.9초 · 입력 뒤 1.2초)
    await wait(880);
    expect(titles().slice(0, 2)).toEqual(["삼성전자", "삼성SDI"]);
    expect(skeleton()).toBeNull();
    // 보낸 뒤 1초가 넘으면 이전 결과 대신 줄 스켈레톤 — 이전 결과를 1초 둔 뒤라 빈 자리 없이 바로 보인다
    await wait(200);
    expect(options()).toHaveLength(0);
    expect(skeletonPhase()).toBe("waiting");
    expect(empty()).toBeNull();
    await answer(api.stock, stockPage([stock("005930", "삼성전자")]));
    expect(titles()).toEqual(["삼성전자", "holdings.addManual|삼성전"]);
  });

  it("치는 동안(아직 보내지 않았다)은 시계를 세지 않는다 — 1초 넘게 쳐도 빈 자리, 보낸 때부터 1초", async () => {
    open();
    // 250ms 마다 한 글자 — 1.25초 동안 한 번도 보내지 않는다
    for (const text of ["현", "현대", "현대자", "현대자동", "현대자동차"]) {
      setInput(input(), text);
      await wait(250);
    }
    expect(api.stock).toHaveLength(0);
    expect(skeletonPhase()).toBe("quiet");
    await wait(70);
    expect(api.stock.map((r) => r.keyword)).toEqual(["현대자동차"]);
    await wait(900);
    expect(skeletonPhase()).toBe("quiet");
    await wait(200);
    expect(skeletonPhase()).toBe("waiting");
  });

  it("보낸 질의가 도는 중에 더 쳐도 시계를 이어 간다 — 새 검색어를 보내면 처음부터", async () => {
    open();
    setInput(input(), "삼성");
    await wait(320);
    await wait(1100);
    expect(skeletonPhase()).toBe("waiting");
    // 받기 전에 더 친다 — 스켈레톤이 빈 자리로 돌아가지 않는다
    setInput(input(), "삼성전");
    expect(skeletonPhase()).toBe("waiting");
    await wait(320);
    expect(latest(api.stock)?.keyword).toBe("삼성전");
    // 새 요청 — 보낸 때부터 다시 1초
    expect(skeletonPhase()).toBe("quiet");
    await wait(900);
    expect(skeletonPhase()).toBe("quiet");
    await wait(200);
    expect(skeletonPhase()).toBe("waiting");
  });

  it("응답이 실제로 0건이면 그때 0건 안내", async () => {
    open();
    setInput(input(), "없는종목");
    await wait(350);
    expect(empty()).toBeNull();
    await answer(api.stock, stockPage([]));
    expect(empty()).not.toBeNull();
    expect(skeleton()).toBeNull();
    // 0건이어도 직접 추가 줄은 맨 아래
    expect(titles()).toEqual(["holdings.addManual|없는종목"]);
  });

  it("0건을 받은 뒤 더 치는 동안은 0건 안내를 거둔다 — 새 글자는 아직 묻지 않았다", async () => {
    open();
    setInput(input(), "없는");
    await wait(350);
    await answer(api.stock, stockPage([]));
    expect(empty()).not.toBeNull();
    setInput(input(), "없는종목");
    expect(empty()).toBeNull();
    await wait(350);
    expect(empty()).toBeNull();
    await answer(api.stock, stockPage([]));
    expect(empty()).not.toBeNull();
  });

  it("한글을 조합한 채 멈추면 300ms 뒤 조합 중인 글자 그대로 보내고 0건이면 0건 안내 — 조합 중은 받는 중이 아니다", async () => {
    open();
    compose("compositionstart");
    setInput(input(), "ㅋ");
    setInput(input(), "ㅋㅋ");
    setInput(input(), "ㅋㅋㅋ");
    // 300ms 전 — 아직 보내지 않았다
    await wait(150);
    expect(api.stock).toHaveLength(0);
    expect(empty()).toBeNull();
    await wait(250);
    expect(api.stock.map((r) => r.keyword)).toEqual(["ㅋㅋㅋ"]);
    await answer(api.stock, stockPage([]));
    // 조합은 아직 끝나지 않았다 — 그래도 받은 0건을 보인다
    expect(empty()).not.toBeNull();
    expect(skeleton()).toBeNull();
  });

  it("처음 받는 중이 보낸 뒤 5초가 넘으면 오래 걸림 글 한 줄 — 줄 스켈레톤은 그대로", async () => {
    open();
    setInput(input(), "삼성");
    await wait(320);
    expect(api.stock).toHaveLength(1);
    // 보낸 뒤 4.85초(입력 뒤 5.15초) — 아직 없다. 입력 때부터 재면 여기서 글이 나왔다
    await wait(4830);
    expect(slowNote()).toBeUndefined();
    await wait(300);
    expect(slowNote()).toBeDefined();
    expect(skeletonPhase()).toBe("slow");
    await answer(api.stock, stockPage([stock("005930", "삼성전자")]));
    expect(slowNote()).toBeUndefined();
  });

  it("실패하면 0건 안내가 아니라 실패 한 벌", async () => {
    open();
    setInput(input(), "삼성");
    await wait(350);
    await act(async () => {
      latest(api.stock)!.reject(new Error("서버 오류"));
      await Promise.resolve();
    });
    await wait(0);
    expect(
      document.body.querySelector("[data-slot=searchable-list-error]"),
    ).not.toBeNull();
    expect(empty()).toBeNull();
  });
});

describe("카드 상품 고르기 — 받는 동안 0건 안내가 비치지 않는다", () => {
  const open = async () => {
    draw("card");
    click(
      document.body.querySelector<HTMLButtonElement>(
        "button[aria-haspopup=dialog]",
      ),
    );
    // 처음 목록(검색어 없음)
    await answer(api.card, cardPage([card(1, "현대 ZERO")]));
  };

  it("0건을 받은 뒤 다른 글을 치고 받는 동안 — '{새 글}'에 대한 0건 안내가 비치지 않는다", async () => {
    await open();
    setInput(input(), "없는");
    await wait(350);
    await answer(api.card, cardPage([]));
    expect(empty()).not.toBeNull();
    // 치는 300ms — 묻지 않은 글로 0건 제목을 만들지 않는다
    setInput(input(), "없는카드");
    expect(empty()).toBeNull();
    // 질의가 도는 동안(이전 0건이 자리를 지키는 동안)도
    await wait(350);
    expect(latest(api.card)?.keyword).toBe("없는카드");
    expect(empty()).toBeNull();
    await answer(api.card, cardPage([]));
    expect(empty()).not.toBeNull();
  });

  it("검색어를 바꿔 받는 동안 1초까지는 이전 결과를 그대로 둔다", async () => {
    await open();
    setInput(input(), "현대");
    await wait(350);
    expect(titles()).toEqual(["현대 ZERO"]);
    expect(skeleton()).toBeNull();
    expect(empty()).toBeNull();
    await answer(api.card, cardPage([card(2, "현대 M")]));
    expect(titles()).toEqual(["현대 M"]);
  });
});
