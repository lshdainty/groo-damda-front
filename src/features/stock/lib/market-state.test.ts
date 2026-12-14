import { describe, expect, it } from "vitest";

import {
  clock12,
  marketLineOf,
  marketLookup,
  tradeClock,
} from "./market-state";
import type { MarketStatus } from "../api/securitiesApi";

// 시험 시계는 늘 `now` 를 넘겨 고정한다 — 벽시계를 타지 않는다(pinned-clock).
const KST = (iso: string) => new Date(`${iso}+09:00`);
const status = (over: Partial<MarketStatus>): MarketStatus => ({
  market: "KR",
  state: null,
  date: "2026-10-29",
  regularOpen: "2026-10-29T09:00:00+09:00",
  regularClose: "2026-10-29T15:30:00+09:00",
  nextBusinessDay: "2026-10-30",
  asOf: null,
  ...over,
});

describe("clock12 — 시각은 오전 · 오후 12시간, 초는 쓰지 않는다", () => {
  it("한국어: 13:00 → 오후 1:00", () => {
    expect(clock12("13:00")).toBe("오후 1:00");
    expect(clock12("22:30")).toBe("오후 10:30");
  });
  it("정오 · 자정", () => {
    expect(clock12("12:00")).toBe("오후 12:00");
    expect(clock12("00:00")).toBe("오전 12:00");
  });
  it("초가 딸려 와도 떼고 분까지(체결 시각 오후 12:59)", () => {
    expect(clock12("12:59:10")).toBe("오후 12:59");
  });
  it("읽지 못하면 그대로", () => {
    expect(clock12("장마감")).toBe("장마감");
  });
});

describe("marketLineOf — 서버 장 상태를 글로(두 증권사 같은 어휘)", () => {
  const at = KST("2026-10-29T13:05:00");
  it("REGULAR 만 열림 · 시각은 지금의 한국 시각(오전 · 오후 12시간)", () => {
    expect(marketLineOf(status({ state: "REGULAR" }), at)).toEqual({
      open: true,
      labelKey: "market.live",
      time: clock12("13:05"),
    });
  });
  it("자정을 넘기는 순간도 한국 시각으로 — UTC · 미국 현지로 읽지 않는다", () => {
    expect(
      marketLineOf(status({ state: "REGULAR" }), KST("2026-10-30T00:05:00"))
        ?.time,
    ).toBe(clock12("00:05"));
  });
  it("개장 전 — 정규장 시작을 알면 '개장 {시각}'(받은 순간의 한국 시각), 모르면 '개장 전'", () => {
    expect(
      marketLineOf(
        status({
          state: "BEFORE_OPEN",
          regularOpen: "2026-10-29T22:30:00+09:00",
        }),
        at,
      ),
    ).toEqual({ open: false, labelKey: "market.preopen", time: "오후 10:30" });
    expect(
      marketLineOf(
        status({ state: "BEFORE_OPEN", date: null, regularOpen: null }),
        at,
      )?.labelKey,
    ).toBe("market.state.BEFORE_OPEN");
  });
  it("CLOSED — 그날 정규장이 없다고 하면(장 일정은 받았는데 세션 없음) 휴장, 아니면 장마감", () => {
    expect(
      marketLineOf(status({ state: "CLOSED", regularOpen: null }), at)
        ?.labelKey,
    ).toBe("market.holiday");
    expect(marketLineOf(status({ state: "CLOSED" }), at)?.labelKey).toBe(
      "market.afterClose",
    );
    // 장 일정을 주지 않는 증권사(나무)는 날짜도 없다 — 휴장으로 지어내지 않는다
    expect(
      marketLineOf(
        status({ state: "CLOSED", date: null, regularOpen: null }),
        at,
      )?.labelKey,
    ).toBe("market.afterClose");
  });
  it("나머지 다섯은 그 상태의 글 · 닫힘 · 시각 없음", () => {
    for (const s of [
      "PRE",
      "AFTER",
      "DAYTIME",
      "SINGLE_PRICE",
      "HALTED",
    ] as const) {
      const m = marketLineOf(status({ state: s }), at);
      expect(m?.open).toBe(false);
      expect(m?.labelKey).toBe(`market.state.${s}`);
      expect(m?.time).toBeUndefined();
    }
  });
  it("상태를 모르면(null) 그리지 않는다", () => {
    expect(marketLineOf(status({ state: null }), at)).toBeNull();
    expect(marketLineOf(undefined, at)).toBeNull();
  });
});

describe("marketLookup — 장 상태를 모르면 지어내지 않는다(검수 H4)", () => {
  it("아직 못 받았다(로딩) → pending", () => {
    expect(marketLookup({ isError: false })).toEqual({ pending: true });
  });
  it("실패했고 받아 둔 값이 없다 → null(줄에서 뺀다) — 휴장이 아니다", () => {
    expect(marketLookup({ isError: true })).toBeNull();
  });
  it("받아 둔 값이 있으면 폴링 실패(isError)여도 그 값으로 판정한다", () => {
    expect(
      marketLookup({
        data: status({ state: "CLOSED" }),
        isError: true,
      }),
    ).toMatchObject({ labelKey: "market.afterClose" });
  });
});

describe("tradeClock — 체결 시각은 한국 시각(장 상태와 같은 기준) · 분까지", () => {
  it("+09:00 은 그대로 → 오후 12:59", () => {
    expect(tradeClock("2026-10-29T12:59:10+09:00")).toBe("오후 12:59");
  });
  it("거래소 현지 오프셋(-04:00)은 한국 시각으로 — 나무 미국 체결이 '오전 10:30' 으로 보이지 않는다", () => {
    expect(tradeClock("2026-10-29T10:30:05-04:00")).toBe("오후 11:30");
  });
  it("Z(UTC)도 한국 시각으로", () => {
    expect(tradeClock("2026-10-29T03:00:00Z")).toBe("오후 12:00");
  });
  it("오프셋이 없으면 쓰인 벽시계 그대로 · 읽지 못하면 원문 · 없으면 빈 글", () => {
    expect(tradeClock("2026-10-29T13:05:09")).toBe("오후 1:05");
    expect(tradeClock("장중")).toBe("장중");
    expect(tradeClock(null)).toBe("");
  });
});
