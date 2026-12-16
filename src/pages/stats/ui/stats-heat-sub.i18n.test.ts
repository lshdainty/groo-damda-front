// 통계 열지도 시간대 구간 글(QA254) — en 은 다른 en 시각("10:07 PM")과 같은 대문자 AM/PM, 시각과 AM/PM 사이는 U+00A0
// (공용 joinDayPeriod). 앱 stats_model.dart heatSub 와 같은 글이다. ko "10~14시" 는 그대로. 진짜 번역(ko · en)으로 본다.
import { afterAll, describe, expect, it } from "vitest";
import { i18n } from "@/shared/i18n/config";
import { HEAT_ROWS, heatSubText } from "./stats-model";

const NB = " ";
const subs = (lang: "ko" | "en") => {
  const t = i18n.getFixedT(lang, "stats");
  return HEAT_ROWS.map((r) => heatSubText((k) => t(k), r.subKey));
};

afterAll(async () => {
  await i18n.changeLanguage("ko");
});

describe("열지도 시간대 구간 글", () => {
  it("en — 6–10 AM · 10 AM–2 PM … (대문자 · 시각과 AM/PM 사이 U+00A0)", () => {
    expect(subs("en")).toEqual([
      `6–10${NB}AM`,
      `10${NB}AM–2${NB}PM`,
      `2–6${NB}PM`,
      `6–10${NB}PM`,
      `10${NB}PM–2${NB}AM`,
      `2–6${NB}AM`,
    ]);
  });

  it("en 번역표에 소문자 am/pm · 붙여 쓴 10am 이 없다", () => {
    const t = i18n.getFixedT("en", "stats");
    for (const r of HEAT_ROWS)
      expect(t(r.subKey), r.subKey).not.toMatch(/\d\s?[ap]m\b/);
  });

  it("ko 는 그대로 — 06~10시 · 10~14시 …", () => {
    expect(subs("ko")).toEqual([
      "06~10시",
      "10~14시",
      "14~18시",
      "18~22시",
      "22~02시",
      "02~06시",
    ]);
  });
});
