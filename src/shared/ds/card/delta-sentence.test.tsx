// 증감 낭독 문장 — 웹 · 앱이 같은 목록(delta-sentence.cases.json, 앱 test/fixtures/delta_sentence_cases.json)으로 맞춘다.
// 한국어는 자연스러운 어순 "지난달보다 11.78% 줄었어요" · "지난달과 같아요"(보이는 순서와 달라도 된다), 영어만 보이는 순서
// "Down 11.78% vs. last month". 변화액은 문장 끝 괄호("지난달보다 4.56% 늘었어요(114,000원)") — 따로 한 번 더 읽지 않는다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import i18next from "i18next";
import { initReactI18next } from "react-i18next";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import enDs from "@/locales/en/ds.json";
import koDs from "@/locales/ko/ds.json";

import { Delta, type DeltaDirection } from "./card";
import fixture from "./delta-sentence.cases.json";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

type Case = {
  key: string;
  lang: "ko" | "en";
  direction: DeltaDirection;
  value?: string;
  text?: string;
  basis?: string;
  amount?: string;
  expected: string;
};

let container: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  await i18next.use(initReactI18next).init({
    lng: "ko",
    fallbackLng: "ko",
    ns: ["ds"],
    defaultNS: "ds",
    keySeparator: false,
    interpolation: { escapeValue: false },
    resources: { en: { ds: enDs }, ko: { ds: koDs } },
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("증감 낭독 — 웹 · 앱 같은 목록", () => {
  for (const c of fixture.cases as Case[]) {
    it(`${c.lang} ${c.key} → “${c.expected}”`, async () => {
      await i18next.changeLanguage(c.lang);
      await act(async () =>
        root.render(
          <Delta
            direction={c.direction}
            value={c.value}
            text={c.text}
            basis={c.basis}
            // 웹 금액 글에는 잇기 글자(U+2060)가 없다 — 부호 뒤 잇기는 그리는 자리의 aria-hidden 상자(ds withJoiners)가 맡는다.
            // 같은 목록을 쓰는 앱은 글에 U+2060 을 넣어 두므로(앱 꼴 입력) 웹에 넣을 때는 뺀다
            amount={c.amount?.replace(/\u2060/g, "")}
          />,
        ),
      );
      expect(
        container.querySelector("[data-slot=delta] .sr-only")!.textContent,
      ).toBe(c.expected);
    });
  }

  it("값 뒤 괄호로 보이는 변화액(amountShown) — 보이는 글은 그대로 숨기고 읽기는 문장 끝 한 번", async () => {
    await i18next.changeLanguage("ko");
    await act(async () =>
      root.render(
        <Delta
          direction="up"
          value="4.56%"
          amount="111,950원"
          amountShown
          text="지난달 대비"
          basis="지난달"
        />,
      ),
    );
    const value = container.querySelector("[data-slot=delta-value]")!;
    expect(value.textContent).toBe("▲ 4.56% (111,950원)");
    expect(value.getAttribute("aria-hidden")).toBe("true");
    expect(
      container.querySelector("[data-slot=delta] .sr-only")!.textContent,
    ).toBe("지난달보다 4.56% 늘었어요(111,950원)");
  });
});
