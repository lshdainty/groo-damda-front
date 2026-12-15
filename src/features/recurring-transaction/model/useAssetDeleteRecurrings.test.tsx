// 자산 삭제 확인창이 보일 반복 — 이 자산을 쓰는 켜 둔 반복의 개수 · 이름(셋까지, 넘으면 "외 N개")과 확정 글.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RecurringTransaction } from "@/entities/recurring-transaction";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const api = vi.hoisted(() => ({ getActiveByAsset: vi.fn() }));
vi.mock("../api/recurringTransactionApi", () => ({
  recurringTransactionApi: api,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      o ? `${k}${JSON.stringify(o)}` : k,
    i18n: { language: "ko" },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

const { useAssetDeleteRecurrings } = await import("./useAssetDeleteRecurrings");

const rec = (rowId: number, merchant: string) =>
  ({
    rowId,
    merchant,
    description: null,
    categoryName: null,
  }) as unknown as RecurringTransaction;

let container: HTMLDivElement;
let root: Root;
type Notice = ReturnType<typeof useAssetDeleteRecurrings>;

/** 훅 값을 그대로 글로 그린다 — 렌더 중에 바깥 변수를 고치지 않는다(react-hooks/globals) */
function Probe({ assetId }: { assetId: number | null }) {
  const notice = useAssetDeleteRecurrings(assetId);
  return <pre>{JSON.stringify({ ...notice, sentence: notice.sentence })}</pre>;
}
const read = (): Notice => JSON.parse(container.textContent ?? "{}");

const mount = async (assetId: number | null) => {
  const client = new QueryClient();
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <Probe assetId={assetId} />
      </QueryClientProvider>,
    );
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
};

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  api.getActiveByAsset.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("useAssetDeleteRecurrings", () => {
  it("닫혀 있으면(null) 받지 않는다", async () => {
    await mount(null);
    expect(api.getActiveByAsset).not.toHaveBeenCalled();
    expect(read()).toEqual({
      pending: false,
      sentence: null,
      confirmLabel: undefined,
    });
  });

  it("쓰는 반복이 없으면 문장 · 확정 글을 바꾸지 않는다", async () => {
    api.getActiveByAsset.mockResolvedValue([]);
    await mount(163);
    expect(api.getActiveByAsset).toHaveBeenCalledWith(163, { silent: true });
    expect(read().pending).toBe(false);
    expect(read().sentence).toBeNull();
    expect(read().confirmLabel).toBeUndefined();
  });

  it("쓰는 반복이 있으면 개수 · 이름을 문장에 싣고 확정 글을 '삭제하고 일시정지' 로", async () => {
    api.getActiveByAsset.mockResolvedValue([
      rec(57, "통신비"),
      rec(58, "월세"),
    ]);
    await mount(163);
    expect(read().sentence).toBe(
      'assetDelete.stop{"count":2,"names":"\\"통신비\\", \\"월세\\""}',
    );
    expect(read().confirmLabel).toBe("assetDelete.confirm");
  });

  it("넷 이상이면 셋까지 이름, 나머지는 '외 N개'", async () => {
    api.getActiveByAsset.mockResolvedValue([
      rec(57, "가"),
      rec(58, "나"),
      rec(59, "다"),
      rec(60, "라"),
    ]);
    await mount(163);
    expect(read().sentence).toContain('"count":4');
    expect(read().sentence).toContain("assetDelete.more");
    expect(read().sentence).toContain('\\"count\\":1');
    expect(read().sentence).not.toContain("라");
  });

  it("못 받으면 '있으면 함께 일시정지돼요' 로 알리고 지우기는 막지 않는다", async () => {
    api.getActiveByAsset.mockRejectedValue(new Error("network"));
    await mount(163);
    expect(read().pending).toBe(false);
    expect(read().sentence).toBe("assetDelete.unknown");
    expect(read().confirmLabel).toBeUndefined();
  });
});
