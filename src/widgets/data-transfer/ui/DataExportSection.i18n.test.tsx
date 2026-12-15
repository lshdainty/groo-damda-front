// 내보내기 미리보기의 화면 언어 — 탭 이름 · 표 머리는 서버가 준 키(type slug · columns)를 번역해 그린다.
// en 화면에 서버가 준 한국어 종류 이름 · 머리 글이 그대로 나오던 결함을 막는다.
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

// 서버가 내려주는 꼴 — 화면 글 없이 키(type · columns)만 온다
const EXPENSE = {
  type: "expense",
  columns: [
    "date",
    "type",
    "category",
    "asset",
    "amount",
    "description",
    "merchant",
    "paymentMethod",
    "refunded",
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
      "N",
    ],
  ],
  totalCount: 2,
};
const ASSET = {
  type: "asset",
  columns: [
    "assetName",
    "type",
    "balance",
    "currency",
    "institution",
    "memo",
    "includedInTotal",
    "amountHidden",
  ],
  rows: [],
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

async function openPreview(mobile: boolean) {
  await act(async () => {
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <DataExportSection mobile={mobile} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
  const previewBtn = [
    ...container.querySelectorAll('[data-slot="data-action-bar"] button'),
  ].find((b) => (b.textContent ?? "").trim() === "Preview")!;
  await act(async () => {
    previewBtn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

const tabNames = () =>
  [...container.querySelectorAll('[role="tab"]')]
    .map((el) => (el.textContent ?? "").trim())
    // 위쪽 "Export · Import" 전환 탭은 빼고 미리보기 탭만
    .filter((s) => s !== "Export" && s !== "Import");
// 미리보기 탭 묶음(탭 목록 · 표 칸들 · 바닥 글) — 바깥 "Export · Import" 칸과 섞이지 않게 목록 이름으로 찾는다
const previewTabs = () =>
  container
    .querySelector('[aria-label="Preview data type"]')
    ?.closest('[data-slot="tabs"]');
const headNames = () =>
  [
    ...(previewTabs()?.querySelectorAll(
      ':scope > [role="tabpanel"][data-state="active"] th',
    ) ?? []),
  ].map((el) => (el.textContent ?? "").trim());

describe("en 미리보기 — 탭 이름 · 표 머리에 한글이 없다", () => {
  for (const mobile of [false, true]) {
    it(`${mobile ? "375(폰)" : "데스크톱"} — 탭 이름은 데이터 종류 이름, 표 머리는 열 이름 번역`, async () => {
      state.preview = [EXPENSE, ASSET];
      await openPreview(mobile);

      expect(tabNames()).toEqual(["Transactions 2", "Assets & accounts 1"]);
      expect(headNames()).toEqual([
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
      // 가드 — 미리보기 구역(탭 · 표 · 바닥 글) 어디에도 한글이 없다
      const previewText = previewTabs()?.textContent ?? "";
      expect(previewText).toMatch(/Top\s1\srow/);
      expect(tabNames().join(" ")).not.toMatch(HANGUL);
      expect(headNames().join(" ")).not.toMatch(HANGUL);
      expect(previewText).not.toMatch(HANGUL);
    });
  }

  it("모든 열 키에 en · ko 이름이 있다(빠진 키는 키 글자 그대로 나와 들킨다)", () => {
    const keys = [
      ...new Set([
        ...EXPENSE.columns,
        ...ASSET.columns,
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
});
