import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loadChunk, OfflineChunkError } from "./lazy-chunk";

/*
 * QA 2026-12-06 — 오프라인에서 받아 둔 적 없는 화면(통계 · 더치페이)으로 옮기면 8.9초 동안 아무 표시가 없었다. 조각 import() 를
 * 그대로 보내 크롬이 살아 있던 연결을 붙잡고 늦게 떨어진 것이다. 오프라인이면 보내지 않고 곧장 거절한다.
 */
describe("loadChunk — 지연 청크 받기", () => {
  let online = true;
  beforeEach(() => {
    online = true;
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      get: () => online,
    });
  });
  afterEach(() => {
    delete (navigator as { onLine?: boolean }).onLine;
  });

  it("오프라인이면 import() 를 부르지 않고 곧장 ChunkLoadError 로 거절한다", async () => {
    online = false;
    // 크롬이 연결을 붙잡은 모습 — 보냈다면 끝나지 않는다
    const load = vi.fn(() => new Promise<never>(() => {}));
    const settled = vi.fn();
    const pending = loadChunk(load).catch((e: unknown) => {
      settled(e);
    });
    await pending;
    expect(load).not.toHaveBeenCalled();
    const error = settled.mock.calls[0]?.[0] as Error;
    expect(error).toBeInstanceOf(OfflineChunkError);
    expect(error.name).toBe("ChunkLoadError");
  });

  it("온라인이면 그대로 받는다(새 배포 404 는 import() 가 거절하고 경계가 한 번 새로 고친다)", async () => {
    const mod = { default: () => null };
    const load = vi.fn(() => Promise.resolve(mod));
    await expect(loadChunk(load)).resolves.toBe(mod);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
