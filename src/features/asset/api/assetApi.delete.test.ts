// 자산 삭제는 그 자산을 쓰는 켜 둔 반복도 함께 일시정지한다 — 확인창이 반복을 먼저 보인다.
// 서버는 `stopRecurrings` 없이 그런 반복이 있는 자산을 지우지 않는다(409).
import { beforeEach, describe, expect, it, vi } from "vitest";

const del = vi.hoisted(() => vi.fn());
vi.mock("@/shared/api", () => ({
  apiClient: { delete: del },
  NOT_A_SAVE: {},
}));

const { assetApi } = await import("./assetApi");

beforeEach(() => {
  del.mockReset().mockResolvedValue({ data: null });
});

describe("assetApi.deleteAsset", () => {
  it("반복도 일시정지를 싣고, 실패는 호출처가 알린다(silent)", async () => {
    await assetApi.deleteAsset(163, { silent: true });
    expect(del).toHaveBeenCalledWith("/v1/asset/163", {
      params: { stopRecurrings: true },
      silent: true,
    });
  });
});
