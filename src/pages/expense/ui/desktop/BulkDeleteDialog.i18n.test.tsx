// 여러 거래 지우기 창의 en 글(디자인시스템 판정 2026-12-31) — 제목은 글자 200% 에서 낱말이 끊기지 않게 짧고, 설명이 거래임을 말한다
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterAll, expect, it } from "vitest";
import { i18n } from "@/shared/i18n/config";
import { BulkDeleteDialog } from "./BulkDeleteDialog";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
afterAll(async () => void (await i18n.changeLanguage("ko")));

it.each([
  ["en", 1, "Delete 1 item", "This transaction's ₩3,000 will be removed from"],
  ["en", 3, "Delete 3 items", "These transactions total ₩3,000, which will be"],
  ["ko", 3, "거래 3건을 삭제할까요?", "합계 3,000원이 December에서 빠져요."],
])("%s %i건", async (lang, count, title, message) => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  await i18n.changeLanguage(lang);
  const root = createRoot(document.createElement("div"));
  act(() =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <BulkDeleteDialog
            open
            count={count}
            sum={3000}
            monthLabel="December"
            closedSpan={null}
            onClose={() => {}}
            onConfirm={async () => {}}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  );
  const text = document
    .querySelector("[role=alertdialog]")!
    .textContent.replace(/[\u2060\u200b]/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/\+/g, "");
  expect(text).toContain(title);
  expect(text).toContain(message);
  act(() => root.unmount());
});
