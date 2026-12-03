// 매매 하한(자산을 만든 시각, AST_046) — 하한 꼴 맞추기 · 올리기(같은 시각은 허용) · 서버 문구 꺼내기.
import { describe, expect, it } from "vitest";
import {
  liftToTradeFloor,
  tradeBeforeCreatedMessage,
  tradeFloorKey,
} from "./trade-floor";

describe("tradeFloorKey", () => {
  it("사용자 시계 ISO 를 폼의 거래일시 꼴(분까지)로", () => {
    expect(tradeFloorKey("2026-12-03T19:13:00")).toBe("2026-12-03T19:13");
    expect(tradeFloorKey("2026-12-03T19:13")).toBe("2026-12-03T19:13");
  });
  it("없거나 꼴이 다르면 제한 없음(null)", () => {
    expect(tradeFloorKey(undefined)).toBeNull();
    expect(tradeFloorKey(null)).toBeNull();
    expect(tradeFloorKey("")).toBeNull();
    expect(tradeFloorKey("2026-12-03")).toBeNull();
  });
});

describe("liftToTradeFloor", () => {
  const floor = "2026-12-03T19:13";
  it("하한보다 이르면 하한으로 — 같은 날 이른 시각 · 이른 날 모두", () => {
    expect(liftToTradeFloor("2026-12-03T10:00", floor)).toBe(floor);
    expect(liftToTradeFloor("2026-12-03T19:12", floor)).toBe(floor);
    expect(liftToTradeFloor("2026-12-02T23:59", floor)).toBe(floor);
  });
  it("같은 시각은 허용 · 이후는 그대로", () => {
    expect(liftToTradeFloor(floor, floor)).toBe(floor);
    expect(liftToTradeFloor("2026-12-03T19:14", floor)).toBe(
      "2026-12-03T19:14",
    );
    expect(liftToTradeFloor("2026-12-04T00:00", floor)).toBe(
      "2026-12-04T00:00",
    );
  });
  it("하한이 없으면(OPENING · 옛 자산) 그대로", () => {
    expect(liftToTradeFloor("2020-01-01T00:00", null)).toBe("2020-01-01T00:00");
  });
});

describe("tradeBeforeCreatedMessage", () => {
  const msg =
    "이 자산은 2026-12-03 19:13에 만들었어요. 그보다 이른 매매는 적을 수 없으니 거래일시를 2026-12-03 19:13 이후로 골라주세요";
  it("AST_046 이면 서버 문구 그대로", () => {
    expect(
      tradeBeforeCreatedMessage({
        response: { data: { code: "AST_046", message: msg } },
      }),
    ).toBe(msg);
  });
  it("다른 코드 · 문구 없음 · 오류 없음은 null", () => {
    expect(
      tradeBeforeCreatedMessage({
        response: { data: { code: "ASSET_012", message: "x" } },
      }),
    ).toBeNull();
    expect(
      tradeBeforeCreatedMessage({ response: { data: { code: "AST_046" } } }),
    ).toBeNull();
    expect(tradeBeforeCreatedMessage(new Error("net"))).toBeNull();
    expect(tradeBeforeCreatedMessage(null)).toBeNull();
  });
});
