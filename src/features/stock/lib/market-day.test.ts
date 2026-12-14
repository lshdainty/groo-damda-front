import { describe, expect, it } from "vitest";

import { dateKeyIn, todayKeyIn } from "./market-day";

const KST = (iso: string) => new Date(`${iso}+09:00`);

describe("미국 종목 — 오늘은 미국 현지 날짜(1d 봉은 현지 자정 고정)", () => {
  const NY = "America/New_York";
  it("한국 3/26 01:00 은 뉴욕 3/25 — 한국 날짜로 가르지 않는다", () => {
    expect(todayKeyIn(NY, KST("2026-03-26T01:00:00"))).toBe("2026-03-25");
  });
  it("봉 시각이 한국 오프셋이어도 뉴욕 날짜로 읽는다(+09:00 로 와도 같은 순간)", () => {
    // 뉴욕 3/25 자정(EDT) = 한국 3/25 13:00
    expect(dateKeyIn("2026-03-25T13:00:00+09:00", NY)).toBe("2026-03-25");
  });
});

describe("dateKeyIn · todayKeyIn", () => {
  it("오프셋 없는 글은 쓰인 날짜 그대로", () => {
    expect(dateKeyIn("2026-10-29T00:00:00", "America/New_York")).toBe(
      "2026-10-29",
    );
  });
  it("오프셋이 있으면 그 순간의 tz 날짜", () => {
    expect(dateKeyIn("2026-10-28T23:30:00Z", "Asia/Seoul")).toBe("2026-10-29");
  });
  it("todayKeyIn 은 tz 별로 다르다", () => {
    const now = KST("2026-10-29T03:00:00");
    expect(todayKeyIn("Asia/Seoul", now)).toBe("2026-10-29");
    expect(todayKeyIn("America/New_York", now)).toBe("2026-10-28");
  });
});
