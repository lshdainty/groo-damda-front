// 매매 하한(자산을 만든 시각, AST_046) — 하한 꼴 맞추기 · 올리기(같은 시각은 허용) · 날짜 칸 오류 글(화면이 직접 쓴다).
import type { TFunction } from "i18next";
import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "@/shared/i18n/config";
import {
  capToTradeNow,
  liftToTradeFloor,
  tradeDateErrorText,
  tradeFloorErrorText,
  tradeFloorKey,
} from "./trade-floor";

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

describe("tradeFloorKey", () => {
  it("사용자 시계 ISO 를 폼의 거래일시 꼴(분까지)로", () => {
    expect(tradeFloorKey("2026-12-03T19:13:00")).toBe("2026-12-03T19:13");
    expect(tradeFloorKey("2026-12-03T19:13")).toBe("2026-12-03T19:13");
  });
  it("없거나 꼴이 다르면 제한 없음(null)", () => {
    expect(tradeFloorKey(undefined)).toBeNull();
    expect(tradeFloorKey(null)).toBeNull();
    expect(tradeFloorKey("")).toBeNull();
    expect(tradeFloorKey("2026-12-03")).toBeNull();
  });
});

describe("liftToTradeFloor", () => {
  const floor = "2026-12-03T19:13";
  it("하한보다 이르면 하한으로 — 같은 날 이른 시각 · 이른 날 모두", () => {
    expect(liftToTradeFloor("2026-12-03T10:00", floor)).toBe(floor);
    expect(liftToTradeFloor("2026-12-03T19:12", floor)).toBe(floor);
    expect(liftToTradeFloor("2026-12-02T23:59", floor)).toBe(floor);
  });
  it("같은 시각은 허용 · 이후는 그대로", () => {
    expect(liftToTradeFloor(floor, floor)).toBe(floor);
    expect(liftToTradeFloor("2026-12-03T19:14", floor)).toBe(
      "2026-12-03T19:14",
    );
    expect(liftToTradeFloor("2026-12-04T00:00", floor)).toBe(
      "2026-12-04T00:00",
    );
  });
  it("하한이 없으면(OPENING · 옛 자산) 그대로", () => {
    expect(liftToTradeFloor("2020-01-01T00:00", null)).toBe("2020-01-01T00:00");
  });
});

describe("tradeFloorErrorText — AST_046 날짜 칸 오류 글은 화면이 직접 쓴다", () => {
  // 서버 문구 — 시각이 "2026-12-22 14:00" 꼴이다. 화면에 나오면 안 된다
  const serverMsg =
    "이 자산은 2026-12-22 14:00에 만들었어요. 그보다 이른 매매는 적을 수 없으니 거래 일시를 2026-12-22 14:00 이후로 골라주세요";
  const ast046 = {
    response: { data: { code: "AST_046", message: serverMsg } },
  };
  const now = new Date(2026, 11, 22, 15, 0);
  const tKo = i18n.getFixedT("ko", "asset") as unknown as TFunction;
  const tEn = i18n.getFixedT("en", "asset") as unknown as TFunction;

  it("하한이 올해 — ko 요일 · 시각, 연도 없음", () => {
    expect(tradeFloorErrorText(ast046, "2026-12-22T14:00", tKo, now)).toBe(
      "자산을 만든 12월 22일 (화) 오후 2:00 이후로 골라주세요.",
    );
  });
  it("하한이 다른 해 — ko 연도를 붙인다", () => {
    expect(tradeFloorErrorText(ast046, "2025-11-03T09:05", tKo, now)).toBe(
      "자산을 만든 2025년 11월 3일 (월) 오전 9:05 이후로 골라주세요.",
    );
  });
  it("하한이 올해 — en `E, MMM d 'at' h:mm a`", async () => {
    await i18n.changeLanguage("en");
    expect(tradeFloorErrorText(ast046, "2026-12-22T14:00", tEn, now)).toBe(
      "Pick a time on or after Tue, Dec 22 at 2:00\u00a0PM, when this asset was created.",
    );
  });
  it("하한이 다른 해 — en 연도를 붙인다", async () => {
    await i18n.changeLanguage("en");
    expect(tradeFloorErrorText(ast046, "2025-11-03T09:05", tEn, now)).toBe(
      "Pick a time on or after Mon, Nov 3, 2025 at 9:05\u00a0AM, when this asset was created.",
    );
  });
  it("하한이 없으면 고정 문구 — 서버 글로 되돌아가지 않는다", async () => {
    expect(tradeFloorErrorText(ast046, null, tKo, now)).toBe(
      "자산을 만든 때보다 이른 매매는 적을 수 없어요. 거래 일시를 확인해주세요.",
    );
    await i18n.changeLanguage("en");
    expect(tradeFloorErrorText(ast046, null, tEn, now)).toBe(
      "You can't record a trade before this asset was created. Check the trade date.",
    );
  });
  it("서버 문구(message)를 쓰지 않는다 — 문구가 없어도 · 있어도 같은 글", () => {
    const bare = { response: { data: { code: "AST_046" } } };
    for (const key of ["2026-12-22T14:00", null]) {
      const text = tradeFloorErrorText(ast046, key, tKo, now);
      expect(text).not.toContain("2026-12-22 14:00");
      expect(text).not.toBe(serverMsg);
      expect(tradeFloorErrorText(bare, key, tKo, now)).toBe(text);
    }
  });
  it("다른 코드 · 오류 없음은 null", () => {
    expect(
      tradeFloorErrorText(
        { response: { data: { code: "ASSET_012", message: "x" } } },
        "2026-12-22T14:00",
        tKo,
        now,
      ),
    ).toBeNull();
    expect(tradeFloorErrorText(new Error("net"), null, tKo, now)).toBeNull();
    expect(tradeFloorErrorText(null, null, tKo, now)).toBeNull();
  });
});

describe("tradeDateErrorText — 거래 일시 짝 아래 글(AST_046 · AST_047)", () => {
  const tKo = i18n.getFixedT("ko", "asset") as unknown as TFunction;
  const tEn = i18n.getFixedT("en", "asset") as unknown as TFunction;
  const error = (code: string) => ({
    response: { data: { code, message: "서버 글" } },
  });
  it("AST_047 — 하한과 상관없이 기기의 날짜와 시각을 보라고 한다", () => {
    for (const floor of [null, "2026-12-22T14:00"]) {
      expect(tradeDateErrorText(error("AST_047"), floor, tKo)).toBe(
        "지금보다 늦은 매매는 적을 수 없어요. 기기의 날짜와 시각을 확인해주세요.",
      );
      expect(tradeDateErrorText(error("AST_047"), floor, tEn)).toBe(
        "You can't record a trade in the future. Check your device's date and time.",
      );
    }
  });
  it("AST_046 은 하한 글 그대로 · 다른 오류는 없음(null)", () => {
    expect(tradeDateErrorText(error("AST_046"), null, tKo)).toBe(
      tradeFloorErrorText(error("AST_046"), null, tKo),
    );
    expect(tradeDateErrorText(error("ASSET_012"), null, tKo)).toBeNull();
    expect(tradeDateErrorText(null, null, tKo)).toBeNull();
  });
});

describe("capToTradeNow — 매매 일시는 지금까지만(QA 12-30 1번)", () => {
  const now = new Date(2026, 11, 3, 20, 30, 45);
  it("지금보다 늦으면 지금(분까지)으로 — 같은 날 나중 시각 · 다음 날 모두", () => {
    expect(capToTradeNow("2026-12-03T23:06", now)).toBe("2026-12-03T20:30");
    expect(capToTradeNow("2026-12-03T20:31", now)).toBe("2026-12-03T20:30");
    expect(capToTradeNow("2026-12-04T00:00", now)).toBe("2026-12-03T20:30");
  });
  it("지금 · 이전은 그대로", () => {
    expect(capToTradeNow("2026-12-03T20:30", now)).toBe("2026-12-03T20:30");
    expect(capToTradeNow("2026-12-03T10:00", now)).toBe("2026-12-03T10:00");
    expect(capToTradeNow("2026-12-02T23:59", now)).toBe("2026-12-02T23:59");
  });
});
