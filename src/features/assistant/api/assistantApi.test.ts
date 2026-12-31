// 챗봇 설정 쓰기가 보낸 뒤 응답 없이 끊기면 "됐는지 모름" 이다 — 실제 apiClient 의 공용 판정으로 본다.
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@/shared/api";
import { assistErrorCode } from "../lib/error-code";
import { assistantApi } from "./assistantApi";

const originalAdapter = apiClient.defaults.adapter;
let status: number | null;

beforeEach(() => {
  status = null;
  apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    // 계정을 묻는 요청은 답한다 — 쓰기만 끊는다
    if ((config.method ?? "get") === "get")
      return {
        data: { success: true, data: { rowId: 1 } },
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      };
    throw new AxiosError(
      "x",
      "ERR_NETWORK",
      config,
      {},
      status == null
        ? undefined
        : { data: "", status, statusText: "", headers: {}, config },
    );
  };
});
afterEach(() => {
  apiClient.defaults.adapter = originalAdapter;
  vi.restoreAllMocks();
});

const codeOf = (request: Promise<unknown>) =>
  request.then(() => "ok", assistErrorCode);

const writes: [string, () => Promise<unknown>][] = [
  ["켜기", () => assistantApi.updateSettings({ enabled: true })],
  ["끄기", () => assistantApi.updateSettings({ enabled: false })],
  ["동의", () => assistantApi.updateSettings({ consent: true })],
  ["상한", () => assistantApi.updateSettings({ dailyCostLimit: "0.50" })],
  ["키 넣기", () => assistantApi.putKey("k")],
  ["키 지우기", () => assistantApi.deleteKey()],
];

describe("챗봇 설정 쓰기의 실패 가르기", () => {
  it.each(writes)(
    "%s — 보낸 뒤 응답 없이 끊기면 됐는지 모른다",
    async (_n, w) => {
      expect(await codeOf(w())).toBe("unconfirmed");
    },
  );

  it.each(writes)("%s — 502 · 504 도 됐는지 모른다", async (_n, w) => {
    for (status of [502, 504]) expect(await codeOf(w())).toBe("unconfirmed");
  });

  it.each(writes)("%s — 503 은 실패다", async (_n, w) => {
    status = 503;
    expect(await codeOf(w())).toBe("unknown");
  });

  it.each(writes)("%s — 보낼 때 오프라인이었으면 실패다", async (_n, w) => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    expect(await codeOf(w())).toBe("offline");
  });
});
