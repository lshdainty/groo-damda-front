// 통계 비교 — 카테고리별 증감 줄의 증감률 낭독(QA254). 보이는 "▲ 404.29%" 를 기호째 읽었다("위쪽 삼각형 404.29%"). ds 증감 줄
// (Delta)로 그려 읽기는 한 문장 — ko "404.29% 늘었어요" · en "Up 404.29%"(앱 PDelta 와 같은 글, delta-sentence.cases.json
// stats.categoryDelta). 지난 기간이 0 이면 비율이 없다 — "—" 는 보이기만 한다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import cases from "@/shared/ds/card/delta-sentence.cases.json";
import type { StatsModel } from "./stats-model";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const { i18n } = await import("@/shared/i18n/config");
const { CompareCategorySection } = await import("./stats-compare-parts");

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  await i18n.changeLanguage("ko");
});

const row = (id: number, name: string, prev: number, now: number) => ({
  groupRowId: id,
  name,
  icon: "tag",
  color: "#3B82F6",
  prev,
  now,
  diff: now - prev,
  pct: prev > 0 ? ((now - prev) / prev) * 100 : 0,
});
const ok = { isError: false, isLoading: false, data: {}, refetch: () => {} };
const model = (rows: ReturnType<typeof row>[]) =>
  ({
    rangeQ: ok,
    prevRangeQ: ok,
    deltaRows: rows,
    maxDelta: Math.max(1, ...rows.map((r) => Math.abs(r.diff))),
  }) as unknown as StatsModel;

/** 줄의 낭독 글(aria-hidden 을 뺀 글) — 줄 순서대로 */
const spoken = (el: Element): string => {
  if (el.getAttribute("aria-hidden") === "true") return "";
  return Array.from(el.childNodes)
    .map((n) =>
      n.nodeType === Node.TEXT_NODE
        ? (n.textContent ?? "")
        : n instanceof Element
          ? spoken(n)
          : "",
    )
    .join("");
};
const expected = (lang: string, key: string) =>
  cases.cases.find((c) => c.lang === lang && c.key === key)!.expected;

describe("카테고리별 증감 — 증감률은 Delta 문장으로 읽는다", () => {
  for (const lang of ["ko", "en"]) {
    it(`${lang} — 늘었어요 · 줄었어요 · 변화 없음 · 지난 기간 0`, async () => {
      await i18n.changeLanguage(lang);
      act(() =>
        root.render(
          <MemoryRouter>
            <CompareCategorySection
              m={model([
                row(1, "식비", 7_000, 35_300),
                row(2, "교통", 40_000, 30_000),
                row(3, "통신", 50_000, 50_000),
                row(4, "여가", 0, 20_000),
              ])}
              place="band"
            />
          </MemoryRouter>,
        ),
      );
      const items = Array.from(
        container.querySelectorAll('[role="list"] > *, ul > li'),
      );
      expect(items.length).toBeGreaterThanOrEqual(4);
      const text = container.textContent ?? "";
      expect(text).toContain("▲ 404.29%"); // 보이는 모습은 그대로 화살표
      const voice = spoken(container);
      expect(voice).not.toMatch(/[▲▼]/);
      expect(voice).not.toContain("—");
      expect(voice).toContain(expected(lang, "stats.categoryDelta.up"));
      expect(voice).toContain(expected(lang, "stats.categoryDelta.down"));
      expect(voice).toContain(expected(lang, "stats.categoryDelta.flat"));
    });
  }
});
