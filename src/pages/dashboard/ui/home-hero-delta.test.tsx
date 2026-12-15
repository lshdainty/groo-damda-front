// 홈 순자산 카드의 증감 — 보조 기술이 읽는 문장. 영어는 보이는 순서(▼ 11.78% vs. last month)와 같은 어순
// "Down 11.78% vs. last month" 로 읽는다(옛 "vs. last month 11.78% decreased"). 한국어는 자연스러운 어순 "지난달보다 11.78% 줄었어요"
// · 0 이면 "지난달과 같아요". 데스크톱이 보이는 변화액 "(₩114,000)" 은 따로 읽지 않고 문장 끝에 붙인다.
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

  it("한국어는 “지난달보다 11.78% 줄었어요” · 0 이면 “지난달과 같아요”", async () => {
    await renderHero("ko", data());
    expect(spoken()).toBe("지난달보다 11.78% 줄었어요");
    await renderHero(
      "ko",
      data({ changePercent: 11.78, changeAmount: 133_500 }),
    );
    expect(spoken()).toBe("지난달보다 11.78% 늘었어요");
    await renderHero("ko", data({ changePercent: 0, changeAmount: 0 }));
    expect(spoken()).toBe("지난달과 같아요");
  });

  /** 증감 줄에서 보조 기술이 읽는 조각 — aria-hidden 은 빼고, sr-only 문장 · 숨기지 않은 글은 하나씩 */
  const readPieces = () => {
    const line = container.querySelector("[data-slot=delta]")!.parentElement!;
    const pieces: string[] = [];
    const walk = (n: Node) => {
      if (n instanceof Element && n.getAttribute("aria-hidden") === "true")
        return;
      if (
        n instanceof Element &&
        (n.classList.contains("sr-only") || n.children.length === 0)
      ) {
        const t = n.textContent?.trim();
        if (t) pieces.push(t);
        return;
      }
      if (n.nodeType === Node.TEXT_NODE) {
        const t = n.textContent?.trim();
        if (t) pieces.push(t);
        return;
      }
      n.childNodes.forEach(walk);
    };
    walk(line);
    return pieces;
  };

  it("변화액(데스크톱) — 영어 “Up 4.56% vs. last month (₩114,000)” 한 문장, 금액 글은 따로 읽지 않는다", async () => {
    await renderHero(
      "en",
      data({
        changePercent: 4.56,
        changeAmount: 114_000,
        showChangeAmount: true,
      }),
    );
    expect(readPieces()).toEqual(["Up 4.56% vs. last month (₩114,000)"]);
    // 보이는 금액 글은 그대로
    expect(container.textContent).toContain("(₩114,000)");
  });

  it("변화액(데스크톱) — 한국어 “지난달보다 4.56% 늘었어요(114,000원)” 한 문장", async () => {
    await renderHero(
      "ko",
      data({
        changePercent: 4.56,
        changeAmount: 114_000,
        showChangeAmount: true,
      }),
    );
    expect(readPieces()).toEqual(["지난달보다 4.56% 늘었어요(114,000원)"]);
    expect(container.textContent).toContain("(114,000원)");
  });
});
