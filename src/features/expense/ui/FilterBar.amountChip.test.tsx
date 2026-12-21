// 금액 필터 칩 — 금액 구간("10,000원~50,000원" · "₩10,000–₩50,000")은 단위 붙은 숫자 구간이라 ds 글 함수가 묶는다(groo-design #320).
// 기호 뒤가 끊을 자리이고, 쉼표가 든 구간이라 보이는 상자는 aria-hidden · 이름은 원문 한 벌이다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { i18n } from "@/shared/i18n/config";
import { DEFAULT_FILTER } from "../model/filter";
import { FilterBar } from "./FilterBar";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let container: HTMLDivElement;
let root: Root;
let lang: string;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  lang = i18n.language;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  await i18n.changeLanguage(lang);
});

const draw = () =>
  act(() =>
    root.render(
      <FilterBar
        value={{
          ...DEFAULT_FILTER,
          amountRanges: [{ min: "10000", max: "50000" }],
        }}
        onChange={() => {}}
        categories={[]}
        assets={[]}
        wide
        viewPeriod={{ preset: "month", start: "2026-12-01", end: "2026-12-31" }}
        onClearAsset={() => {}}
        onClearAll={() => {}}
      />,
    ),
  );

/** 금액 구간 칩 — 원문 한 벌을 가진 칩 */
const amountChip = () =>
  [...container.querySelectorAll("button")].find((b) =>
    b.querySelector("[data-readable-text]"),
  );

describe("금액 필터 칩 — 단위 붙은 숫자 구간(groo-design #320)", () => {
  it.each([
    ["ko", "10,000원~50,000원"],
    ["en", "₩10,000\u2013₩50,000"],
  ])("%s — 기호 뒤 끊을 자리 · 이름은 원문 한 벌 %s", async (lng, text) => {
    await i18n.changeLanguage(lng);
    draw();
    const chip = amountChip();
    expect(chip).toBeDefined();
    expect(chip!.querySelector("[data-readable-text]")!.textContent).toBe(text);
    const point = chip!.querySelector("[data-range-break]")!;
    expect(point.getAttribute("aria-hidden")).toBe("true");
    expect(
      point.closest("[data-visual-text]")!.getAttribute("aria-hidden"),
    ).toBe("true");
    // 잇기 글자는 한국어 "원" 과 "~" 사이 하나뿐이다(기호가 줄 첫머리로 가지 않게 — ds withGluedMark). 영어 "–₩" 의 – 는 구간
    // 기호라 부호 잇기(빼기 U+2212 뒤 통화 기호)가 아니다
    const joiners = [...chip!.querySelectorAll("[data-joiner]")];
    expect(joiners.map((j) => j.nextSibling?.nodeValue)).toEqual(
      lng === "ko" ? ["~"] : [],
    );
  });
});
