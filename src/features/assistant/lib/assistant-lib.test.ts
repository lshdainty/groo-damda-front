// 담다 챗봇 설정의 글자 규칙 — 키 모양(백엔드 ModelKey.SHAPE 와 같다) · 하루 상한(글자 → 센트 정수, float 없음) · 시각(UTC → 로컬)
import { afterEach, describe, expect, it } from "vitest";
import { keyShapeProblem } from "./key-shape";
import { checkCost, dollars, fromCents, toCents } from "./cost-limit";
import { assistErrorCode } from "./error-code";
import { WriteUnconfirmedError } from "@/shared/api";

describe("keyShapeProblem — sk-ant-[A-Za-z0-9_-]{9,249}, 앞뒤 공백은 지운다", () => {
  it("맞는 키는 null(앞뒤 공백 · 줄바꿈은 지운다)", () => {
    expect(keyShapeProblem("sk-ant-api03-abcdefghij")).toBeNull();
    expect(keyShapeProblem("  sk-ant-api03-abcdefghij\n")).toBeNull();
    expect(keyShapeProblem("sk-ant-" + "a".repeat(249))).toBeNull();
    expect(keyShapeProblem("sk-ant-" + "a".repeat(9))).toBeNull();
  });
  it("앞머리가 다르거나 허용 밖 글자면 format", () => {
    expect(keyShapeProblem("sk-proj-abcdefghijklmn")).toBe("format");
    expect(keyShapeProblem("")).toBe("format");
    expect(keyShapeProblem("sk-ant-abc def ghijkl")).toBe("format");
    expect(keyShapeProblem("sk-ant-abc.defghijkl")).toBe("format");
  });
  it("앞머리는 맞는데 길이(16 ~ 256) 밖이면 length", () => {
    expect(keyShapeProblem("sk-ant-" + "a".repeat(8))).toBe("length");
    expect(keyShapeProblem("sk-ant-" + "a".repeat(250))).toBe("length");
  });
});

describe("하루 상한 — 글자로만 다룬다", () => {
  it("toCents 는 문자열 조립이라 오차가 없다", () => {
    expect(toCents("0.30")).toBe(30);
    expect(toCents("0.3")).toBe(30);
    expect(toCents("1.")).toBe(100);
    expect(toCents("0.07")).toBe(7);
    expect(toCents("1.234")).toBeNull();
    expect(toCents("-0.1")).toBeNull();
    expect(toCents("abc")).toBeNull();
    expect(toCents("")).toBeNull();
    expect(fromCents(7)).toBe("0.07");
    expect(fromCents(100)).toBe("1.00");
  });
  it("checkCost — 0.01 ~ 최대, 보낼 값은 둘째 자리 글자", () => {
    expect(checkCost("0.5", "1.00")).toEqual({ value: "0.50" });
    expect(checkCost("1.", "1.00")).toEqual({ value: "1.00" });
    expect(checkCost("0.01", "1.00")).toEqual({ value: "0.01" });
    expect(checkCost("0", "1.00")).toEqual({ problem: "range" });
    expect(checkCost("1.01", "1.00")).toEqual({ problem: "range" });
    expect(checkCost("0.001", "1.00")).toEqual({ problem: "format" });
    expect(checkCost("1,5", "1.00")).toEqual({ problem: "format" });
  });
  it("dollars — $ 와 둘째 자리", () => {
    expect(dollars("0.3")).toBe("$0.30");
    expect(dollars("1.00")).toBe("$1.00");
  });
});

describe("assistErrorCode — 오류 객체를 낱말로만 줄인다", () => {
  it("약속의 코드 · 확인 못 함 · 망 없음 · 그 밖", () => {
    expect(
      assistErrorCode({ response: { data: { code: "ASSIST_006" } } }),
    ).toBe("ASSIST_006");
    expect(assistErrorCode(new WriteUnconfirmedError(504, "save"))).toBe(
      "unconfirmed",
    );
    expect(assistErrorCode({ request: {}, response: undefined })).toBe(
      "network",
    );
    expect(
      assistErrorCode({ response: { data: { code: "EXPENSE_001" } } }),
    ).toBe("unknown");
  });

  describe("망 오류는 두 갈래 — 오프라인 · 연결 실패", () => {
    afterEach(() => {
      delete (navigator as { onLine?: boolean }).onLine;
    });

    it("기기가 오프라인이면 offline", () => {
      Object.defineProperty(navigator, "onLine", {
        configurable: true,
        get: () => false,
      });
      expect(assistErrorCode({ request: {}, response: undefined })).toBe(
        "offline",
      );
    });

    it("보낼 때 오프라인이었으면(sentOffline) offline", () => {
      expect(
        assistErrorCode({
          request: {},
          response: undefined,
          config: { sentOffline: true },
        }),
      ).toBe("offline");
    });

    it("온라인인데 연결만 못 했으면 network(서버에 연결하지 못했어요)", () => {
      expect(assistErrorCode({ request: {}, response: undefined })).toBe(
        "network",
      );
    });
  });
});
