// 홈 순자산 카드의 증감 — 보조 기술이 읽는 문장. 영어는 보이는 순서(▼ 11.78% vs. last month)와 같은 어순
// "Down 11.78% vs. last month" 로 읽는다(옛 "vs. last month 11.78% decreased"). 한국어 문장은 그대로다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import i18next from "i18next";
import { initReactI18next } from "react-i18next";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import enDashboard from "@/locales/en/dashboard.json";
import enDs from "@/locales/en/ds.json";
import koDashboard from "@/locales/ko/dashboard.json";
import koDs from "@/locales/ko/ds.json";

import { HeroCard, type HeroData } from "./home-parts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const data = (over: Partial<HeroData> = {}): HeroData => ({
  loading: false,
  label: "Net worth",
  netWorth: 1_000_000,
  totalAssets: 1_200_000,
  totalDebt: 200_000,
  hasLastMonth: true,
  changePercent: -11.78,
  changeAmount: -133_500,
  showChangeAmount: false,
  assetLabel: "Assets",
  debtLabel: "Debt",
  onHideSettings: () => {},
  ...over,
});

let container: HTMLDivElement;
let root: Root;

const renderHero = async (lng: "en" | "ko", d: HeroData) => {
  await i18next.use(initReactI18next).init({
    lng,
    fallbackLng: "ko",
    ns: ["dashboard", "ds"],
    defaultNS: "dashboard",
    keySeparator: false,
    interpolation: { escapeValue: false },
    resources: {
      en: { dashboard: enDashboard, ds: enDs },
      ko: { dashboard: koDashboard, ds: koDs },
    },
  });
  await i18next.changeLanguage(lng);
  await act(async () => root.render(<HeroCard data={d} />));
};

/** 증감이 읽히는 문장 — 화살표 · 값 · 기준 조각은 숨기고 이 한 문장만 읽는다 */
const spoken = () =>
  container.querySelector("[data-slot=delta] .sr-only")?.textContent ?? null;
const shown = () =>
  [
    container.querySelector("[data-slot=delta-value]")?.textContent,
    container.querySelector("[data-slot=delta-text]")?.textContent,
  ]
    .filter(Boolean)
    .join(" ");

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("홈 순자산 증감 낭독 — 영어는 보이는 순서대로", () => {
  it("줄면 “Down 11.78% vs. last month”", async () => {
    await renderHero("en", data());
    expect(shown()).toBe("▼ 11.78% vs. last month");
    expect(spoken()).toBe("Down 11.78% vs. last month");
  });

  it("늘면 “Up 11.78% vs. last month”", async () => {
    await renderHero(
      "en",
      data({ changePercent: 11.78, changeAmount: 133_500 }),
    );
    expect(shown()).toBe("▲ 11.78% vs. last month");
    expect(spoken()).toBe("Up 11.78% vs. last month");
  });

  it("변화가 0 이면 “No change vs. last month”(보이는 글은 “No change”)", async () => {
    await renderHero("en", data({ changePercent: 0, changeAmount: 0 }));
    expect(shown()).toBe("No change");
    expect(spoken()).toBe("No change vs. last month");
  });

  it("지난달 기록이 없으면 증감 없이 글 한 줄", async () => {
    await renderHero("en", data({ hasLastMonth: false }));
    expect(spoken()).toBeNull();
    expect(container.textContent).toContain("No record for last month");
  });

  it("한국어 문장은 그대로다 — “지난달보다 11.78% 줄었어요”", async () => {
    await renderHero("ko", data());
    expect(spoken()).toBe("지난달보다 11.78% 줄었어요");
    await renderHero(
      "ko",
      data({ changePercent: 11.78, changeAmount: 133_500 }),
    );
    expect(spoken()).toBe("지난달보다 11.78% 늘었어요");
    await renderHero("ko", data({ changePercent: 0, changeAmount: 0 }));
    expect(spoken()).toBe("지난달보다 변화가 없어요");
  });
});
