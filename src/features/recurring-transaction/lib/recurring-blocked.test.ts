// QA254 — 지운 계좌를 쓰는 켜 둔 반복은 서버가 실행하지 않아 다음 날짜가 지난 날로 멈춰 있다. 목록 줄 설명은 "다음 {날짜}" 조각을
// 빼고 주기부터 읽는다. 쉬는 중 · 끝남 · 지우지 않은 계좌는 그대로.
import { describe, expect, it } from "vitest";
import type { RecurringTransaction } from "@/entities/recurring-transaction";
import { rowDetailParts } from "./recurring-format";
import { isBlockedByDeletedAsset } from "./recurring-schedule";

const t = ((k: string) => k) as unknown as Parameters<typeof rowDetailParts>[1];
const rec = (o: Partial<RecurringTransaction>) =>
  ({
    expenseType: "TRANSFER",
    frequency: "MONTHLY",
    intervalValue: 1,
    dayOfMonth: 25,
    executionTime: "09:00:00",
    startDate: "2026-01-25",
    endDate: null,
    maxOccurrences: null,
    executedCount: 9,
    nextExecutionDate: "2026-10-25",
    isActive: "Y",
    assetDeleted: false,
    toAssetDeleted: false,
    ...o,
  }) as RecurringTransaction;

describe("isBlockedByDeletedAsset", () => {
  it("켜 둠 + 보내는 · 받는 계좌 지움이면 막힘", () => {
    expect(isBlockedByDeletedAsset(rec({ assetDeleted: true }))).toBe(true);
    expect(isBlockedByDeletedAsset(rec({ toAssetDeleted: true }))).toBe(true);
  });
  it("쉬는 중 · 끝남 · 지우지 않은 계좌는 막힘이 아니다", () => {
    expect(
      isBlockedByDeletedAsset(rec({ assetDeleted: true, isActive: "N" })),
    ).toBe(false);
    expect(
      isBlockedByDeletedAsset(
        rec({ assetDeleted: true, maxOccurrences: 9, executedCount: 9 }),
      ),
    ).toBe(false);
    expect(isBlockedByDeletedAsset(rec({}))).toBe(false);
  });
});

describe("rowDetailParts — 막힌 반복은 다음 날짜 조각이 없다", () => {
  it("막힘 — rowNext 없이 주기부터", () => {
    const parts = rowDetailParts(rec({ toAssetDeleted: true }), t);
    expect(parts.some((p) => p.startsWith("rowNext"))).toBe(false);
    expect(parts[0]).not.toBe("rowPaused");
  });
  it("지우지 않은 계좌 — rowNext 가 맨 앞", () => {
    expect(rowDetailParts(rec({}), t)[0]).toMatch(/^rowNext/);
  });
  it("쉬는 중 — rowPaused 가 맨 앞", () => {
    expect(
      rowDetailParts(rec({ assetDeleted: true, isActive: "N" }), t)[0],
    ).toBe("rowPaused");
  });
});
