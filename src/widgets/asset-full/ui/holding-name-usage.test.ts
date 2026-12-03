import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 종목 이름은 한 길로만 고른다(2026-12-03) — 보유 응답의 nameKr · nameEn 을 `holdingNameOf` · `pickHoldingName` 이 언어에 맞춰 고른다.
 *
 * 예전 길(`useStockSymbolName` — 종목마다 /stocks?q= 를 불러 한글 이름만)은 걷었다. 누가 다시 들이거나, 이름을 쓰는 자리가
 * 고르기 함수를 건너뛰고 `nameKr` · `tossSymbol` 을 직접 쓰면 여기서 빨개진다.
 */
const SRC = join(__dirname, "../../..");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === "locales" ? [] : sources(p);
    return /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

/**
 * 종목 이름을 그리는 자리 — 투자 상세 줄 · 목록 줄 · 매매 · 거래 기록 · 편집 폼 · 종목 추가 검색,
 * 증권 화면의 종목 검색 · 관심 종목 · 종목 상세 머리
 */
const NAME_SITES = [
  "widgets/asset-full/ui/detail/HoldingsSection.tsx",
  "widgets/asset-full/ui/detail/trade-label.ts",
  "widgets/asset-full/ui/AssetRow.tsx",
  "widgets/asset-full/ui/AssetTradeDialog.tsx",
  "widgets/asset-full/ui/asset-form/HoldingsEditor.tsx",
  "widgets/asset-full/ui/asset-form/StockAddButton.tsx",
  "features/stock/ui/phone/stock-search.tsx",
  "features/stock/ui/phone/watch-groups.tsx",
  "pages/stocks/ui/detail/StockDetailView.tsx",
];

describe("종목 이름 고르기 — 한 길", () => {
  it("useStockSymbolName 참조 0 — 시험 파일 포함", () => {
    const hits = sources(SRC)
      .filter((p) => !p.endsWith("holding-name-usage.test.ts"))
      .filter((p) => readFileSync(p, "utf8").includes("useStockSymbolName"))
      .map((p) => relative(SRC, p));
    expect(hits).toEqual([]);
  });

  it.each(NAME_SITES)("%s 는 고르기 함수를 거친다", (site) => {
    const code = readFileSync(join(SRC, site), "utf8");
    expect(code).toMatch(/\b(holdingNameOf|pickHoldingName)\(/);
    // 마스터 이름을 직접 집어 쓰지 않는다 — 언어를 건너뛴다
    expect(code).not.toMatch(/\??\.nameKr\s*\?\?/);
    // 줄 제목 · 이름 자리에 한글 이름을 그대로 꽂지 않는다
    expect(code).not.toMatch(/\b(title|name)=\{[\w?.]*\.nameKr\}/);
    expect(code).not.toMatch(/\bholdingName:\s*[\w?.]*\.nameKr\b/);
  });
});
