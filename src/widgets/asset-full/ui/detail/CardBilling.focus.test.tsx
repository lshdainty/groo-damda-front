// 카드 결제 — 다시 받은 뒤 초점(result-section.md Behavior). 회차가 없으면 맨 위의 이름 글, 회차가 있으면 맨 위가 날짜를 고르는
// 단추라 보이는 이름이 없어 main 이다
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Asset } from "@/entities/asset";
import type { CardDetail } from "./use-card-detail";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "ko" } }),
  Trans: () => null,
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("./CardOverlays", () => ({
  PeriodPicker: ({ children }: { children: React.ReactNode }) => children,
}));

const { CardBilling } = await import("./CardBilling");

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const show = (o: Record<string, unknown>) =>
  act(() =>
    root.render(
      <main tabIndex={-1}>
        <h1>카드 상세</h1>
        <CardBilling
          asset={{ rowId: 7 } as Asset}
          c={
            {
              billingQ: {
                data: undefined,
                isError: true,
                isFetching: false,
                isFetchedAfterMount: true,
                refetch: async () => {},
              },
              paymentDay: 25,
              ...o,
            } as unknown as CardDetail
          }
          onEdit={() => {}}
        />
      </main>,
    ),
  );
const retried = async (st: unknown) => {
  show({ billingFailed: true });
  const retry = Array.from(container.querySelectorAll("button")).find((b) =>
    b.textContent?.includes("다시 시도"),
  )!;
  act(() => retry.focus());
  expect(document.activeElement).toBe(retry);
  show({ st });
  await act(() => new Promise((r) => setTimeout(r, 20)));
  return document.activeElement;
};

describe("카드 결제를 다시 받은 뒤 초점", () => {
  it("회차가 없으면 맨 위의 이름 글로", async () => {
    expect((await retried(null))?.textContent).toBe("assetDetail.valueCard");
  });
  it("회차가 있으면 main — 날짜 단추 · 금액은 이름이 아니다", async () => {
    const at = await retried({
      label: "12월 25일",
      scheduled: true,
      amount: 30_000,
    });
    expect(at?.tagName).toBe("MAIN");
  });
});
