import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * 더보기 · 설정 항목 설명과 통계 부제 — 디자인시스템 확정(2026-11-07 B4 9번).
 * 지금 있는 기능만 " · " 로 2~3개. 통계 부제는 실제 탭 이름 그대로("인사이트" 는 탭이 아니다).
 */
const rows = new Map<string, string>();
const en = new Map<string, string>();
for (const line of readFileSync("i18n/translations.csv", "utf-8").split("\n")) {
  const [ns, key, ko, e] = line.split(",");
  if (ns && key && ko !== undefined) rows.set(`${ns}:${key}`, ko);
  if (ns && key && e !== undefined) en.set(`${ns}:${key}`, e);
}

describe("항목 설명 글", () => {
  it.each([
    ["stats:page.subtitle", "카테고리\u00a0· 추이\u00a0· 비교"],
    ["more:desc.stats", "카테고리\u00a0· 추이\u00a0· 비교"],
    ["more:desc.accounts", "계좌\u00a0· 카드 관리"],
    ["settings:sections.accounts.desc", "계좌\u00a0· 카드 관리"],
    ["more:desc.budget", "월간 예산\u00a0· 카테고리별 한도"],
    ["settings:sections.budget.desc", "월간 예산\u00a0· 카테고리별 한도"],
    ["more:desc.notifications", "푸시\u00a0· 이메일\u00a0· 방해 금지"],
    [
      "stocks:search.hint",
      "종목 이름이나 코드 (국내 + 미국\u00a0· 중국\u00a0· 일본\u00a0· 홍콩\u00a0· 베트남)",
    ],
    ["asset:holdings.searchPlaceholder", "종목 이름이나 코드"],
  ])("%s", (id, ko) => {
    expect(rows.get(id)).toBe(ko);
  });
});

describe("통계 이름은 탭 이름과 같다", () => {
  it("더보기 · 부제 en 은 탭 이름(가운뎃점 목록이라 첫 낱말만 대문자 — Category · trends · compare)이고 '트렌드' 는 없다", () => {
    expect(en.get("more:desc.stats")).toBe(
      "Category\u00a0· trends\u00a0· compare",
    );
    expect(en.get("stats:page.subtitle")).toBe(
      "Category\u00a0· trends\u00a0· compare",
    );
    expect(en.get("stats:tab.category")).toBe("Category");
    expect(en.get("stats:tab.trend")).toBe("Trends");
    expect(en.get("stats:tab.compare")).toBe("Compare");
    expect([...rows.values()].some((v) => v.includes("트렌드"))).toBe(false);
  });
});
