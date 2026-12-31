// 자산 상세 최근 거래 제목 옆의 수 — 거래와 이체를 둘 다 받은 뒤에만 붙인다(앱과 같다). 한쪽만 받고 세면 모자란 수를 말한다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Asset } from "@/entities/asset";
import { stripInvisibleBreaks } from "@/shared/lib/copy-clean";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const LOADING = { data: undefined, isLoading: true, isError: false };
const FAILED = { data: undefined, isLoading: false, isError: true };
const got = (data: unknown) => ({ data, isLoading: false, isError: false });
const state = vi.hoisted(() => ({
  expenses: {} as object,
  transfers: {} as object,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
  Trans: ({ children }: { children?: React.ReactNode }) => children ?? null,
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("react-router-dom", () => ({ useNavigate: () => () => {} }));
vi.mock("@/features/asset", () => ({
  useAssetTransfers: () => state.transfers,
  useInvestValuationState: () => ({ map: new Map() }),
  holdingsOf: () => [],
}));
vi.mock("@/features/expense", () => ({
  useSearchExpenses: () => state.expenses,
}));
vi.mock("./LedgerGroups", () => ({ LedgerGroups: () => null }));

const { RecentSection } = await import("./RecentSection");
const { useAssetDetailModel } = await import("./use-asset-detail");

// 이번 달 1일 0시 — 언제 돌려도 지나간 이번 달이다
const now = new Date();
const at = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01T00:00:00`;
const expenses = (n: number) =>
  got(Array.from({ length: n }, (_, i) => ({ rowId: i, expenseDate: at })));
const transfers = (n: number) =>
  got({
    transfers: Array.from({ length: n }, (_, i) => ({
      rowId: i,
      fromAssetRowId: 9,
      toAssetRowId: 4,
      transferDate: at,
    })),
  });

const account = {
  rowId: 9,
  assetName: "계좌",
  assetType: "BANK_ACCOUNT",
  balance: 0,
  currency: "KRW",
} as Asset;
const checkCard = {
  ...account,
  assetType: "CHECK_CARD",
  paymentAssetRowId: 4,
} as Asset;

function Probe({ asset }: { asset: Asset }) {
  return (
    <RecentSection
      asset={asset}
      model={useAssetDetailModel(asset)}
      onExpense={() => {}}
      onTransfer={() => {}}
    />
  );
}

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

const title = (asset: Asset) => {
  act(() => root.render(<Probe asset={asset} />));
  const id = container
    .querySelector("[data-slot=asset-detail-recent]")!
    .getAttribute("aria-labelledby")!;
  return stripInvisibleBreaks(
    document.getElementById(id)!.textContent ?? "",
  ).replace(/\u00a0/g, " ");
};

describe.each([
  ["계좌", account, "assetDetail.recentTx", 12],
  ["연결 계좌형 체크카드", checkCard, "assetDetail.monthTx", 17],
])("%s — 제목 옆의 수", (_, asset, name, all) => {
  it.each([
    ["이체를 받는 중", expenses(7), LOADING],
    ["이체를 못 받음", expenses(7), FAILED],
    ["거래를 받는 중", LOADING, transfers(3)],
    ["거래를 못 받음", FAILED, transfers(3)],
    ["둘 다 없음", expenses(0), transfers(0)],
  ])("%s — 이름만", (_label, e, tr) => {
    state.expenses = e;
    state.transfers = tr;
    expect(title(asset)).toBe(name);
  });

  it("둘 다 받으면 보이는 줄 수", () => {
    state.expenses = expenses(7);
    state.transfers = transfers(3);
    expect(title(asset)).toBe(`${name} · 10`);
    state.expenses = expenses(12);
    state.transfers = transfers(5);
    expect(title(asset)).toBe(`${name} · ${all}`);
  });
});
