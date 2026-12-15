// 외화 예수금(2-C) 문자열 금액 규칙 — 음수 · 센트 · 서버가 8 · 6자리로 준 값 · 원화 환산(HALF_UP 1회, 서버 FxCashRules.toKrw 와 같은 식).
import { describe, expect, it } from "vitest";
import {
  decimalScale,
  decimalSign,
  formatFxAmount,
  formatFxRate,
  fxAmountInputText,
  fxRateInputText,
  fxToKrw,
  normalizeQty,
  normalizeSignedAmount,
  sanitizeAmountText,
} from "./holding-format";

describe("normalizeSignedAmount — 부호를 지키는 정규화", () => {
  it("normalizeQty 는 음수를 버리지만 이건 지킨다", () => {
    expect(normalizeQty("-10.5")).toBeNull();
    expect(normalizeSignedAmount("-10.5")).toBe("-10.5");
  });
  it("서버가 8자리로 준 값의 끝 0 · 앞 0 을 뗀다(숫자 · 글 모두)", () => {
    expect(normalizeSignedAmount("1234.56000000")).toBe("1234.56");
    expect(normalizeSignedAmount(1234.56)).toBe("1234.56");
    expect(normalizeSignedAmount("007.50")).toBe("7.5");
    expect(normalizeSignedAmount("1385.500000")).toBe("1385.5");
  });
  it("쓰는 중 상태를 정리한다 — '12.' · '.5' · '-.5' · '-0'", () => {
    expect(normalizeSignedAmount("12.")).toBe("12");
    expect(normalizeSignedAmount(".5")).toBe("0.5");
    expect(normalizeSignedAmount("-.5")).toBe("-0.5");
    expect(normalizeSignedAmount("-0")).toBe("0");
    expect(normalizeSignedAmount("-0.00")).toBe("0");
  });
  it("수가 아니면 null — 빈 글 · '-' · 두 점", () => {
    expect(normalizeSignedAmount("")).toBeNull();
    expect(normalizeSignedAmount("-")).toBeNull();
    expect(normalizeSignedAmount("1.2.3")).toBeNull();
    expect(normalizeSignedAmount(null)).toBeNull();
  });
  it("자릿수 · 부호를 숫자로 바꾸지 않고 잰다", () => {
    expect(decimalScale("1234.560")).toBe(2);
    expect(decimalScale("10")).toBe(0);
    expect(decimalSign("-0.01")).toBe(-1);
    expect(decimalSign("0.00")).toBe(0);
    expect(decimalSign("x")).toBeNull();
  });
});

describe("sanitizeAmountText — 칸 입력 정리", () => {
  it("센트(2자리)에서 자르고 숫자 · 점 하나만", () => {
    expect(sanitizeAmountText("1,234.567", 2)).toBe("1234.56");
    expect(sanitizeAmountText("12a.3.4", 2)).toBe("12.34");
  });
  it("부호는 받지 않는다 — 음수는 칸 앞 부호 단추가 든다", () => {
    expect(sanitizeAmountText("-10.5", 2)).toBe("10.5");
    expect(sanitizeAmountText("−3", 2)).toBe("3");
    expect(sanitizeAmountText("-", 2)).toBe("");
  });
  it("환율은 6자리까지", () => {
    expect(sanitizeAmountText("1385.1234567", 6)).toBe("1385.123456");
  });
});

describe("fxToKrw — 금액 × 환율, 원 단위 HALF_UP 1회", () => {
  it("1234.56 × 1385.5 = 1,710,482.88 → 1,710,483 (서버 시험 값과 같다)", () => {
    expect(fxToKrw("1234.56", "1385.5")).toBe(1_710_483);
    expect(fxToKrw(1234.56, "1385.500000")).toBe(1_710_483);
  });
  it("double 이면 어긋나는 값도 정확히 — 0.5 는 0 에서 먼 쪽", () => {
    // 1.005 × 1000 = 1004.9999… (double) — 십진으로는 1005
    expect(fxToKrw("1.005", "1000")).toBe(1005);
    expect(fxToKrw("0.5", "1")).toBe(1);
    expect(fxToKrw("-0.5", "1")).toBe(-1);
    expect(fxToKrw("-10.5", "1300")).toBe(-13_650);
  });
  it("칸이 덜 찼으면 null", () => {
    expect(fxToKrw("", "1300")).toBeNull();
    expect(fxToKrw("10", "")).toBeNull();
  });
});

describe("formatFxAmount — 통화 자릿수(센트)를 늘 보인다", () => {
  it("$ + 쉼표 + 센트, 서버 8자리 값도 그대로", () => {
    expect(formatFxAmount("1234.56000000", "USD")).toBe("$1,234.56");
    expect(formatFxAmount(50, "USD")).toBe("$50.00");
    expect(formatFxAmount("0", "USD")).toBe("$0.00");
    expect(formatFxAmount("1234567.5", "USD")).toBe("$1,234,567.50");
  });
  it("음수는 U+2212 가 기호 앞 — 부호와 기호 사이는 U+2060 으로 잇는다(줄이 그 사이에서 꺾이지 않게)", () => {
    expect(formatFxAmount(-1185.79, "USD")).toBe("−\u2060$1,185.79");
    expect(formatFxAmount("-10.5", "USD")).not.toContain("-");
  });
  it("자릿수보다 길면 HALF_UP · sign always 는 양수에 +", () => {
    expect(formatFxAmount("1.005", "USD")).toBe("$1.01");
    expect(formatFxAmount("12.5", "USD", { sign: "always" })).toBe(
      "+\u2060$12.50",
    );
  });
  it("환율 · 입력 칸 글", () => {
    expect(formatFxRate(1385.5)).toBe("1,385.5");
    expect(formatFxRate("1385.500000")).toBe("1,385.5");
    expect(fxRateInputText("1385.500000")).toBe("1385.5");
    expect(fxAmountInputText("1234.56000000")).toBe("1234.56");
    expect(fxAmountInputText(null)).toBe("");
  });
});

describe("fxAmountInputText — 편집 칸의 처음 값은 앱과 같은 규칙(끝 0 을 뗀다)", () => {
  // 앱: 서버 값을 decimalStringFromJson 이 끝 0 을 뗀 글로 들고, 편집 칸은 그 글을 그대로 연다(investment_add_dialog _FxCashEditRow)
  it("서버 8자리 꼴 123.40000000 → 123.4 (센트 두 자리로 늘리지 않는다)", () => {
    expect(fxAmountInputText("123.40000000")).toBe("123.4");
    expect(fxAmountInputText(123.4)).toBe("123.4");
    expect(fxAmountInputText("50")).toBe("50");
    expect(fxAmountInputText(-50)).toBe("-50");
  });
  it("0 은 앱처럼 '0'", () => {
    expect(fxAmountInputText("0.00000000")).toBe("0");
    expect(fxAmountInputText(0)).toBe("0");
    expect(fxAmountInputText("-0.00")).toBe("0");
  });
  it("음수는 '-' 를 단 글 — 칸은 부호 단추 − 와 절댓값으로 보인다", () => {
    expect(fxAmountInputText("-50.25000000")).toBe("-50.25");
  });
  it("표시용 formatFxAmount 는 그대로 센트 두 자리", () => {
    expect(formatFxAmount("123.40000000", "USD")).toBe("$123.40");
    expect(formatFxAmount("1234.5", "USD")).toBe("$1,234.50");
    expect(formatFxAmount("0", "USD")).toBe("$0.00");
  });
});
