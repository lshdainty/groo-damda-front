// 내보내기 미리보기의 화면 언어 — 탭 이름 · 표 머리 · 셀 값은 서버가 준 키(type slug · columns · 셀 키)를 번역해 그린다.
// en 화면에 서버가 준 한국어 종류 이름 · 머리 글 · 예/아니오가 그대로 나오던 결함을 막는다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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
import { EXPORT_CELL_KEYS } from "./export-cell";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const HANGUL = /[ㄱ-ㆎ가-힣]/;

const state = vi.hoisted(() => ({ preview: [] as unknown[] }));

vi.mock("@/features/export/api/exportApi", () => {
  class ExportStalledError extends Error {}
  return {
    ExportStalledError,
    fetchExportCounts: () =>
      Promise.resolve([
        { type: "expense", count: 2 },
        { type: "asset", count: 1 },
      ]),
    fetchExportPreview: () => Promise.resolve(state.preview),
    downloadExport: () => Promise.resolve(new Blob()),
  };
});
vi.mock("@/features/import/api/importApi", () => ({
  analyzeImport: () => Promise.resolve(null),
  executeImport: () => Promise.resolve(null),
}));
vi.mock("@/shared/lib/download", () => ({ downloadBlob: () => {} }));
vi.mock("@/shared/ds/snackbar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/ds/snackbar")>()),
  useSnackbar: () => ({ show: () => {}, dismiss: () => {} }),
}));

const { DataExportSection } = await import("./DataExportSection");

const col = (key: string, kind = "text") => ({ key, kind });

// 서버가 내려주는 꼴 — 화면 글 없이 키만 온다(열 키 · 셀 종류 · 셀 키). 사용자 글(Food · Lunch)은 그대로
const EXPENSE = {
  type: "expense",
  columns: [
    col("date"),
    col("type", "expenseType"),
    col("category"),
    col("asset"),
    col("amount"),
    col("description"),
    col("merchant"),
    col("paymentMethod", "paymentMethod"),
    col("refunded", "boolean"),
  ],
  rows: [
    [
      "2026-12-01 09:00",
      "EXPENSE",
      "Food",
      "Card",
      "12000",
      "Lunch",
      "Cafe",
      "CARD",
      "false",
    ],
  ],
  totalCount: 2,
};
const ASSET = {
  type: "asset",
  columns: [
    col("assetName"),
    col("type", "assetType"),
    col("balance"),
    col("currency"),
    col("institution"),
    col("memo"),
    col("includedInTotal", "boolean"),
    col("amountHidden", "boolean"),
  ],
  rows: [["Everyday", "CREDIT_CARD", "-5000", "KRW", "", "", "true", "false"]],
  totalCount: 1,
};

let container: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  await act(async () => {
    await i18n.changeLanguage("en");
  });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = (() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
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
afterAll(async () => {
  await i18n.changeLanguage("ko");
});

async function openPreview(mobile: boolean, lng: "en" | "ko" = "en") {
  await act(async () => {
    await i18n.changeLanguage(lng);
  });
  await act(async () => {
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <DataExportSection mobile={mobile} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
  const label = lng === "en" ? "Preview" : "미리보기";
  const previewBtn = [
    ...container.querySelectorAll('[data-slot="data-action-bar"] button'),
  ].find((b) => (b.textContent ?? "").trim() === label)!;
  await act(async () => {
    previewBtn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

// 미리보기 탭 묶음(탭 목록 · 표 칸들 · 바닥 글) — 바깥 "Export · Import" 칸과 섞이지 않게 목록 이름으로 찾는다
const previewTabs = (lng: "en" | "ko" = "en") =>
  container
    .querySelector(
      `[aria-label="${lng === "en" ? "Preview data type" : "미리보기 데이터 종류"}"]`,
    )
    ?.closest('[data-slot="tabs"]');
const tabNames = (lng: "en" | "ko" = "en") =>
  [...(previewTabs(lng)?.querySelectorAll('[role="tab"]') ?? [])].map((el) =>
    (el.textContent ?? "").trim(),
  );
const activeCells = (sel: "th" | "td", lng: "en" | "ko" = "en") =>
  [
    ...(previewTabs(lng)?.querySelectorAll(
      `:scope > [role="tabpanel"][data-state="active"] ${sel}`,
    ) ?? []),
  ].map((el) => (el.textContent ?? "").trim());

// 보고 있는 탭의 첫 목록 줄(767 이하) — 보이는 글(잇기 · 끊을 자리 글자를 걷는다)
const plain = (el: Element | null | undefined) =>
  el ? (el.textContent ?? "").replace(/[\u200B\u2060]/g, "").trim() : null;
const activeRow = (lng: "en" | "ko" = "en") => {
  const row = previewTabs(lng)?.querySelector(
    ':scope > [role="tabpanel"][data-state="active"] [data-section="export-preview-row"]',
  );
  return {
    title: plain(row?.querySelector('[data-slot="list-title"]')),
    tags: [
      ...(row?.querySelectorAll(
        '[data-slot="list-detail"] [data-slot="tag-group-item"]',
      ) ?? []),
    ].map((el) => plain(el)),
    suffix: plain(row?.querySelector('[data-slot="list-suffix"]')),
  };
};

async function showTab(name: string, lng: "en" | "ko" = "en") {
  const tab = [
    ...(previewTabs(lng)?.querySelectorAll('[role="tab"]') ?? []),
  ].find((el) => (el.textContent ?? "").trim().startsWith(name))!;
  await act(async () => {
    tab.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true, button: 0 }),
    );
    tab.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

describe("en 미리보기 — 탭 이름 · 표 머리 · 셀 값에 한글이 없다", () => {
  it("데스크톱 — 탭 · 머리 · 셀 키를 번역한다", async () => {
    state.preview = [EXPENSE, ASSET];
    await openPreview(false);

    expect(tabNames()).toEqual(["Transactions 2", "Assets & accounts 1"]);
    expect(activeCells("th")).toEqual([
      "Date",
      "Type",
      "Category",
      "Asset",
      "Amount",
      "Description",
      "Merchant",
      "Payment method",
      "Refunded",
    ]);
    // 셀 — 유형 · 결제수단 · 예/아니오는 번역, 사용자 글은 그대로
    expect(activeCells("td")).toEqual([
      "2026-12-01 09:00",
      "Expense",
      "Food",
      "Card",
      "12000",
      "Lunch",
      "Cafe",
      "Card",
      "No",
    ]);
    // 가드 — 미리보기 구역(탭 · 표 · 바닥 글) 어디에도 한글이 없다
    const previewText = previewTabs()?.textContent ?? "";
    expect(previewText).toMatch(/Top\s1\srow/);
    expect(previewText).not.toMatch(HANGUL);

    await showTab("Assets");
    expect(activeCells("td")).toEqual([
      "Everyday",
      "Credit card",
      "-5000",
      "KRW",
      "",
      "",
      "Yes",
      "No",
    ]);
    expect(previewTabs()?.textContent ?? "").not.toMatch(HANGUL);
  });

  it("375(폰) — 목록 줄의 제목 · 설명 · 뒤 금액도 번역한다", async () => {
    state.preview = [EXPENSE, ASSET];
    await openPreview(true);

    expect(tabNames()).toEqual(["Transactions 2", "Assets & accounts 1"]);
    expect(activeCells("th")).toEqual([]);
    expect(activeRow()).toEqual({
      title: "2026-12-01 09:00",
      tags: ["Expense", "Food", "Card", "Lunch", "Cafe", "Card", "No"],
      suffix: "12000",
    });
    const previewText = previewTabs()?.textContent ?? "";
    expect(previewText).toMatch(/Top\s1\srow/);
    expect(previewText).not.toMatch(HANGUL);

    // 자산 표는 금액 열이 없다 — 뒤 값 없이 첫 칸이 제목
    await showTab("Assets");
    expect(activeRow()).toEqual({
      title: "Everyday",
      tags: ["Credit card", "-5000", "KRW", "Yes", "No"],
      suffix: null,
    });
    expect(previewTabs()?.textContent ?? "").not.toMatch(HANGUL);
  });

  it("ko 미리보기 — 같은 키가 다른 화면과 같은 한국어 이름으로 나온다", async () => {
    state.preview = [EXPENSE, ASSET];
    await openPreview(false, "ko");

    expect(tabNames("ko")).toEqual(["거래 내역 2", "자산\u00a0· 계좌 1"]);
    expect(activeCells("th", "ko").slice(0, 2)).toEqual(["날짜", "유형"]);
    expect(activeCells("td", "ko")).toEqual([
      "2026-12-01 09:00",
      "지출",
      "Food",
      "Card",
      "12000",
      "Lunch",
      "Cafe",
      "카드",
      "아니오",
    ]);
  });

  it("모든 열 키에 en · ko 이름이 있다(빠진 키는 키 글자 그대로 나와 들킨다)", () => {
    const keys = [
      ...new Set([
        ...EXPENSE.columns.map((c) => c.key),
        ...ASSET.columns.map((c) => c.key),
        // 거래 내역 끝 두 열 — 이체 줄의 수수료 · 받는 금액(외화)
        "fee",
        "receivedAmount",
        "year",
        "month",
        "budgetAmount",
        "categoryName",
        "parentCategory",
        "sortOrder",
        "title",
        "content",
        "pinned",
        "createdAt",
        "start",
        "end",
        "allDay",
        "label",
        "calendar",
        "location",
        "status",
        "priority",
        "dueDate",
        "completedAt",
      ]),
    ];
    for (const k of keys) {
      const key = `section.column.${k}`;
      expect(i18n.exists(key, { ns: "export", lng: "en" }), key).toBe(true);
      expect(i18n.exists(key, { ns: "export", lng: "ko" }), key).toBe(true);
      expect(i18n.getFixedT("en", "export")(key)).not.toMatch(HANGUL);
    }
  });

  it("모든 셀 키(서버 enum 값 전부 · true · false)에 en · ko 이름이 있다", () => {
    // 서버 enum 값 전부 — ExpenseType · AssetType · 결제수단 · CalendarEventType · TodoType · TodoStatus · TodoPriority
    const SERVER_VALUES: Record<string, string[]> = {
      boolean: ["true", "false"],
      expenseType: ["INCOME", "EXPENSE", "TRANSFER"],
      assetType: [
        "BANK_ACCOUNT",
        "CREDIT_CARD",
        "CHECK_CARD",
        "CASH",
        "SAVINGS",
        "LOAN",
        "INVESTMENT",
      ],
      paymentMethod: ["CARD", "CASH", "TRANSFER", "OTHER"],
      eventType: ["PERSONAL", "WORK", "BIRTHDAY", "HOLIDAY"],
      todoType: ["TASK", "NOTE"],
      todoStatus: ["PENDING", "IN_PROGRESS", "COMPLETED"],
      todoPriority: ["HIGH", "MEDIUM", "LOW"],
    };
    for (const [kind, values] of Object.entries(SERVER_VALUES)) {
      for (const v of values) {
        const ref = EXPORT_CELL_KEYS[kind]?.[v];
        expect(ref, `${kind}.${v}`).toBeDefined();
        const [ns, key] = ref!;
        expect(i18n.exists(key, { ns, lng: "en" }), `${ns}:${key}`).toBe(true);
        expect(i18n.exists(key, { ns, lng: "ko" }), `${ns}:${key}`).toBe(true);
        expect(i18n.getFixedT("en", ns)(key)).not.toMatch(HANGUL);
      }
    }
  });
});
