// 숫자 칸의 쓰는 동안 쉼표(groo-design input.md 「숫자 · 금액」) — 보유 수량 · 외화 금액 · 환율. 상태는 쉼표 없는 글, 보일 때만 찍는다.
import { describe, expect, it } from "vitest";
import {
  decimalCaretCount,
  decimalCaretIndex,
  groupDecimalInput,
  normalizeSignedAmount,
  sanitizeAmountText,
  sanitizeQty,
} from "./holding-format";

describe("groupDecimalInput — 정수 부분에만 쉼표", () => {
  it.each([
    ["1234.56", "1,234.56"],
    ["0.05", "0.05"],
    ["1385.5", "1,385.5"],
    ["-1234.5", "-1,234.5"],
    ["1234567", "1,234,567"],
    ["0.00012345", "0.00012345"],
    // 쓰는 중 상태는 그대로
    ["", ""],
    ["-", "-"],
    ["1234.", "1,234."],
    [".5", ".5"],
    ["-.5", "-.5"],
  ])("%s → %s", (raw, shown) => {
    expect(groupDecimalInput(raw)).toBe(shown);
  });

  it("쉼표 찍힌 글을 다시 정리하면 쉼표 없는 글 — 저장 본문에 쉼표가 실리지 않는다", () => {
    expect(sanitizeQty(groupDecimalInput("1234.5"))).toBe("1234.5");
    expect(sanitizeAmountText(groupDecimalInput("-1234.56"), 2, true)).toBe(
      "-1234.56",
    );
    expect(sanitizeAmountText(groupDecimalInput("1385.5"), 6)).toBe("1385.5");
    expect(normalizeSignedAmount("-1,234.56")).toBe("-1234.56");
  });
});

describe("캐럿 — 쉼표가 끼어도 친 자리에 남는다", () => {
  it("캐럿 앞 뜻 있는 글자(숫자 · 점 · 부호)만 센다", () => {
    expect(decimalCaretCount("-1,234.5", 4)).toBe(3); // "-1," → - 1 (쉼표 뺌) + 2
    expect(decimalCaretCount("12345", 3)).toBe(3);
  });

  it("쉼표를 찍은 뒤 같은 글자 수를 지난 자리로", () => {
    // "12345" 의 3 뒤 → "12,345" 의 "12,3" 뒤(4)
    expect(decimalCaretIndex("12,345", 3)).toBe(4);
    // 부호 포함: "-1234.5" 의 "-12" 뒤 → "-1,234.5" 의 "-1,2" 뒤(4)
    expect(decimalCaretIndex("-1,234.5", 3)).toBe(4);
    expect(decimalCaretIndex("1,234", 0)).toBe(0);
    expect(decimalCaretIndex("1,234", 99)).toBe(5);
  });
});
