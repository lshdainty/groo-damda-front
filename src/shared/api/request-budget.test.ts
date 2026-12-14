// 불러오기 요청 제한 10초 · 다시 시도는 그 안에서 — skeleton.md "요청 제한 10초" (03E-021)
import {
  AxiosError,
  AxiosHeaders,
  isCancel,
  type InternalAxiosRequestConfig,
} from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  beginAttempt,
  endChain,
  resetBudget,
  retryDelay,
} from "./request-budget";
import { retryOnlyServerErrors } from "./retry";

const config = (
  extra: Partial<InternalAxiosRequestConfig> = {},
): InternalAxiosRequestConfig => ({
  method: "get",
  baseURL: "/api",
  url: "/v1/expense",
  params: { month: "2026-10" },
  headers: new AxiosHeaders(),
  ...extra,
});

const failure = (cfg: InternalAxiosRequestConfig, status?: number) =>
  new AxiosError(
    status ? "http" : "Network Error",
    status ? String(status) : "ERR_NETWORK",
    cfg,
    {},
    status
      ? { status, statusText: "", data: {}, headers: {}, config: cfg }
      : undefined,
  );

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-10-22T00:00:00Z"));
  resetBudget();
});
afterEach(() => vi.useRealTimers());

describe("읽기 요청 제한 10초", () => {
  it("읽기는 첫 시도에 10초를 받는다", () => {
    const cfg = config();
    beginAttempt(cfg);
    expect(cfg.timeout).toBe(10_000);
  });

  it("다시 시도는 처음부터 이어 센다 — 1초 뒤 시도는 남은 9초(1초 실패 + 1초 간격 뒤 8초)", () => {
    const first = config();
    beginAttempt(first);
    vi.advanceTimersByTime(1_000);
    expect(retryOnlyServerErrors(0, failure(first, 503))).toBe(true);
    expect(retryDelay(0)).toBe(1_000);
    vi.advanceTimersByTime(1_000); // 1초 기다린 뒤 두 번째 시도
    const second = config();
    beginAttempt(second);
    expect(second.timeout).toBe(8_000);
    // 두 번째도 실패 → 2초 뒤 세 번째(마지막)
    expect(retryOnlyServerErrors(1, failure(second, 503))).toBe(true);
    expect(retryDelay(1)).toBe(2_000);
    vi.advanceTimersByTime(2_000);
    const third = config();
    beginAttempt(third);
    expect(third.timeout).toBe(6_000);
    // 다시 시도는 2번까지
    expect(retryOnlyServerErrors(2, failure(third, 503))).toBe(false);
  });

  it("간격까지 더해 10초를 넘기게 되면 다시 하지 않는다", () => {
    const cfg = config();
    beginAttempt(cfg);
    vi.advanceTimersByTime(8_500);
    // 8.5초 + 1초 간격 = 9.5초 → 한 번 더 할 수 있다
    expect(retryOnlyServerErrors(0, failure(cfg))).toBe(true);
    vi.advanceTimersByTime(500);
    // 9초 + 1초 간격 = 10초 → 넘겼다
    expect(retryOnlyServerErrors(0, failure(cfg))).toBe(false);
  });

  it("10초에 끊긴 요청(timeout)은 다시 하지 않는다", () => {
    const cfg = config();
    beginAttempt(cfg);
    vi.advanceTimersByTime(10_000);
    expect(retryOnlyServerErrors(0, failure(cfg))).toBe(false);
  });

  it("4xx 는 바로 실패, 5xx 는 다시 시도", () => {
    const cfg = config();
    beginAttempt(cfg);
    expect(retryOnlyServerErrors(0, failure(cfg, 404))).toBe(false);
    expect(retryOnlyServerErrors(0, failure(cfg, 500))).toBe(true);
  });

  it("쓰기 · 파일 받기 · 직접 준 timeout 은 제한을 걸지 않는다", () => {
    for (const extra of [
      { method: "post" },
      { method: "delete" },
      { responseType: "blob" as const },
      { timeout: 60_000 },
    ]) {
      const cfg = config(extra);
      const before = cfg.timeout;
      beginAttempt(cfg);
      expect(cfg.timeout, JSON.stringify(extra)).toBe(before);
    }
    // 제한이 없는 요청은 종전처럼 한 번만 다시
    const download = config({ responseType: "blob" });
    beginAttempt(download);
    expect(retryOnlyServerErrors(0, failure(download, 500))).toBe(true);
    expect(retryOnlyServerErrors(1, failure(download, 500))).toBe(false);
  });

  it("끝난 불러오기는 잊는다 — 곧바로 다시 불러와도 새로 10초", () => {
    const first = config();
    beginAttempt(first);
    vi.advanceTimersByTime(3_000);
    endChain(first);
    const again = config();
    beginAttempt(again);
    expect(again.timeout).toBe(10_000);
  });

  it("실패 뒤 한참 지나 사용자가 다시 부르면 새 불러오기다", () => {
    const first = config();
    beginAttempt(first);
    vi.advanceTimersByTime(4_000);
    vi.advanceTimersByTime(60_000);
    const again = config();
    beginAttempt(again);
    expect(again.timeout).toBe(10_000);
  });
});

describe("증권 읽기도 10초 한도를 받는다(앱과 같다)", () => {
  it("/v1/securities · 증권사 고유(toss · namu) GET 도 첫 시도 10초", () => {
    for (const url of [
      "/v1/securities/quote",
      "/v1/toss/rankings",
      "/v1/namu/kr/etf/components",
    ]) {
      const cfg = config({ url });
      beginAttempt(cfg);
      expect(cfg.timeout, url).toBe(10_000);
    }
  });
});

describe("실제 경로(apiClient + 가짜 adapter) — axios 가 합쳐 넘기는 기본 timeout 0 에서도 걸린다", () => {
  it("GET 은 10000 을 받고, 4xx 로 끝나면 기억을 지운다", async () => {
    const { apiClient } = await import("./base");
    const seen: (number | undefined)[] = [];
    let status = 503;
    const original = apiClient.defaults.adapter;
    apiClient.defaults.adapter = async (cfg) => {
      seen.push(cfg.timeout);
      const response = {
        status,
        statusText: "",
        // 서버 껍데기 — 쓰기는 껍데기가 아니면 "확인하지 못함" 으로 바뀐다
        data: status >= 400 ? {} : { success: true, data: null },
        headers: {},
        config: cfg,
      };
      if (status >= 400)
        throw new AxiosError("http", String(status), cfg, {}, response);
      return response;
    };
    try {
      // 기본값이 합쳐진 config 의 timeout 은 0 — 그래도 10000 이 걸린다
      const firstError = await apiClient.get("/v1/real").catch((e) => e);
      expect(seen[0]).toBe(10_000);
      // 전역 retry 가 "다시 한다" 고 답한 다음 시도만 이어 센다
      expect(retryOnlyServerErrors(0, firstError)).toBe(true);
      // 1.5초 뒤 다시 시도 — 남은 시간
      vi.advanceTimersByTime(1_500);
      await expect(apiClient.get("/v1/real")).rejects.toBeTruthy();
      expect(seen[1]).toBe(8_500);
      // 쓰기 · 파일 받기는 제한 없음(기본값 0 그대로)
      status = 200;
      await apiClient.post("/v1/real", {});
      await apiClient.get("/v1/file", { responseType: "blob" });
      expect(seen[2]).toBeFalsy();
      expect(seen[3]).toBeFalsy();
      // 4xx 로 끝난 요청은 잊는다 — 곧 다시 불러와도 새로 10초
      status = 404;
      await expect(apiClient.get("/v1/gone")).rejects.toBeTruthy();
      const err = new AxiosError(
        "http",
        "404",
        { ...config({ url: "/v1/gone" }), baseURL: apiClient.defaults.baseURL },
        {},
        {
          status: 404,
          statusText: "",
          data: {},
          headers: {},
          config: config({ url: "/v1/gone" }),
        },
      );
      expect(retryOnlyServerErrors(0, err)).toBe(false);
      status = 200;
      await apiClient.get("/v1/gone");
      expect(seen[seen.length - 1]).toBe(10_000);
    } finally {
      apiClient.defaults.adapter = original;
    }
  });
});

describe("이어 세기는 다시 시도하는 시도에만(실제 경로)", () => {
  const install = async () => {
    const { apiClient } = await import("./base");
    const seen: number[] = [];
    const original = apiClient.defaults.adapter;
    apiClient.defaults.adapter = async (cfg) => {
      seen.push(cfg.timeout ?? 0);
      // 요청이 한도만큼 걸린 뒤 실패한다
      vi.advanceTimersByTime(cfg.timeout ?? 0);
      const response = {
        status: 503,
        statusText: "",
        data: {},
        headers: {},
        config: cfg,
      };
      throw new AxiosError("http", "503", cfg, {}, response);
    };
    return {
      apiClient,
      seen,
      restore: () => (apiClient.defaults.adapter = original),
    };
  };

  it("retry:false 쿼리(증권 폴링 등)가 실패하고 곧바로 다시 불러와도 새로 10초", async () => {
    const { apiClient, seen, restore } = await install();
    try {
      await apiClient.get("/v1/securities/quote").catch(() => {}); // 전역 retry 를 거치지 않는다
      // 10초 timeout 으로 끝난 직후(2.5초 안) 같은 요청이 다시 온다
      await apiClient.get("/v1/securities/quote").catch(() => {});
      expect(seen).toEqual([10_000, 10_000]);
    } finally {
      restore();
    }
  });

  it("사용자가 '다시 시도' 를 눌러 다시 부르면 처음부터 센다", async () => {
    const { apiClient, seen, restore } = await install();
    try {
      const err = await apiClient.get("/v1/real").catch((e) => e);
      // 10초가 지났으니 자동 다시 시도는 포기한다
      expect(retryOnlyServerErrors(0, err)).toBe(false);
      await apiClient.get("/v1/real").catch(() => {});
      expect(seen).toEqual([10_000, 10_000]);
    } finally {
      restore();
    }
  });
});

describe("오프라인 — 연결이 없다고 확실하면 약 3초 망을 기다리다 실패(react-query paused 대신)", () => {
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

  it("온라인이면 기다리지 않는다", async () => {
    const cfg = config();
    await expect(beginAttempt(cfg)).resolves.toBeUndefined();
    expect(cfg.timeout).toBe(10_000);
  });

  it("3초가 지나도 오프라인이면 망 오류(ERR_NETWORK)로 끊는다 — 다시 하지 않는다", async () => {
    online = false;
    const cfg = config();
    let settled = false;
    const attempt = beginAttempt(cfg)
      .catch((e: unknown) => e)
      .finally(() => (settled = true));
    await vi.advanceTimersByTimeAsync(2_999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const error = await attempt;
    expect(error).toBeInstanceOf(AxiosError);
    expect((error as AxiosError).code).toBe(AxiosError.ERR_NETWORK);
    expect(retryOnlyServerErrors(0, error)).toBe(false);
  });

  it("3초 안에 망이 돌아오면 그때 남은 시간(10초 한도)으로 보낸다", async () => {
    online = false;
    const cfg = config();
    const attempt = beginAttempt(cfg);
    await vi.advanceTimersByTimeAsync(2_000);
    online = true;
    window.dispatchEvent(new Event("online"));
    await expect(attempt).resolves.toBeUndefined();
    expect(cfg.timeout).toBe(8_000);
  });

  it("오프라인이면 다시 시도도 처음 요청부터 3초 안에서만", async () => {
    const first = config();
    await beginAttempt(first);
    vi.advanceTimersByTime(1_500);
    online = false;
    // 1.5초에 망이 끊겨 떨어짐 + 1초 = 2.5초 < 3초 → 한 번 더
    expect(retryOnlyServerErrors(0, failure(first))).toBe(true);
    vi.advanceTimersByTime(1_000);
    const second = config();
    const attempt = beginAttempt(second).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(500); // 처음부터 3초
    expect(((await attempt) as AxiosError).code).toBe(AxiosError.ERR_NETWORK);
    // 3초 + 2초 간격 — 오프라인 한도를 넘긴다
    expect(retryOnlyServerErrors(1, failure(second))).toBe(false);
  });

  it("온라인이면 다시 시도 한도는 그대로 10초", () => {
    const cfg = config();
    void beginAttempt(cfg);
    vi.advanceTimersByTime(5_000);
    expect(retryOnlyServerErrors(0, failure(cfg))).toBe(true);
  });

  it("요청이 취소되면 기다림도 그친다", async () => {
    online = false;
    const controller = new AbortController();
    const attempt = beginAttempt(config({ signal: controller.signal })).catch(
      (e: unknown) => e,
    );
    controller.abort();
    const error = await attempt;
    expect(isCancel(error)).toBe(true);
    expect((error as AxiosError).code).toBe(AxiosError.ERR_CANCELED);
  });

  it("쓰기 · 파일 받기는 기다리지 않는다(제한 밖) — 오프라인이면 보내지 않고 바로 망 오류(QA 2026-12-06 8.9초 매달림)", async () => {
    online = false;
    for (const extra of [
      { method: "post" },
      { method: "put" },
      { method: "patch" },
      { method: "delete" },
      { responseType: "blob" as const },
    ]) {
      // 시계를 돌리지 않아도 이미 거절 — 3초를 기다리지 않는다
      const error = await beginAttempt(config(extra)).catch((e: unknown) => e);
      expect((error as AxiosError).code, JSON.stringify(extra)).toBe(
        AxiosError.ERR_NETWORK,
      );
      // 브라우저가 보내지 못했을 때와 같은 꼴 — 요청 객체는 있고 응답이 없다
      expect((error as AxiosError).request).toBeDefined();
      expect((error as AxiosError).response).toBeUndefined();
    }
  });

  it("온라인이면 쓰기 · 파일 받기는 그대로 바로 보낸다", async () => {
    online = true;
    for (const extra of [{ method: "post" }, { responseType: "blob" as const }])
      await expect(beginAttempt(config(extra))).resolves.toBeUndefined();
  });
});
