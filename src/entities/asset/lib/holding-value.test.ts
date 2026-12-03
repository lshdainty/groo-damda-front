// 수동 보유 줄의 평가액 — 서버 규칙 `holdingValue ?? totalCost` 와 같은 식(QA: null 수동 줄이 "0원" 으로 찍혔다).
import { describe, expect, it } from "vitest";
import { manualHoldingValue } from "./holding-value";

describe("manualHoldingValue", () => {
  it("holdingValue 가 null 인 수동 줄(전량 매도 취소 · 매매로 생긴 줄)은 원가로 평가한다", () => {
    expect(manualHoldingValue({ holdingValue: null, totalCost: 500_000 })).toBe(
      500_000,
    );
    expect(manualHoldingValue({ totalCost: 500_000 })).toBe(500_000);
  });

  it("값이 있으면 그 값 — 0 도 사용자가 적은 값이라 원가로 바꾸지 않는다", () => {
    expect(
      manualHoldingValue({ holdingValue: 120_000, totalCost: 100_000 }),
    ).toBe(120_000);
    expect(manualHoldingValue({ holdingValue: 0, totalCost: 100_000 })).toBe(0);
  });

  it("둘 다 없으면 0", () => {
    expect(manualHoldingValue({ holdingValue: null, totalCost: null })).toBe(0);
    expect(manualHoldingValue({})).toBe(0);
  });
});
