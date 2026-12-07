import { describe, expect, it } from "vitest";

import { subScreenHead } from "./sub-screen-head";

// 폰 하위 화면의 머리 경로 표 — 화면 조각이 실패해도 셸이 남기는 ← + 제목(디자인시스템 판정 안 A 2026-12-07)
describe("subScreenHead", () => {
  it.each([
    ["/desk/memo", "memo", "title", "/desk/more"],
    ["/desk/todo", "todo", "pageTitle", "/desk/more"],
    ["/desk/todo/night-sky", "constellation", "nightSky.title", "/desk/todo"],
    [
      "/desk/todo/night-sky/report",
      "constellation",
      "report.title",
      "/desk/todo/night-sky",
    ],
    ["/desk/dutch-pay", "dutchPay", "title", "/desk/more"],
    ["/desk/dutch-pay/", "dutchPay", "title", "/desk/more"],
    ["/desk/card-benefit", "card", "benefit.headerTitle", "/desk/more"],
    ["/desk/stocks", "stocks", "nav.title", "/desk/more"],
    ["/desk/stocks/toss", "stocks", "nav.title", "/desk/more"],
    [
      "/desk/stocks/toss/portfolio",
      "stocks",
      "portfolio.title",
      "/desk/stocks/toss",
    ],
    [
      "/desk/stocks/toss/BRK.B",
      "stocks",
      "detail.sheetTitle",
      "/desk/stocks/toss",
    ],
    ["/desk/settings", "settings", "page.title", "/desk/more"],
    ["/desk/notifications", "notification", "title", "/desk/more"],
    ["/desk/asset/12", "asset", "assetDetail.titleDefault", "/desk/asset"],
    ["/desk/stats/fixed", "stats", "fixed.bulk.title", "/desk/stats"],
  ])("%s → %s:%s · 뒤로 %s", (path, ns, key, back) => {
    expect(subScreenHead(path)).toEqual({ title: { ns, key }, back });
  });

  it("표에 없는 하위 화면은 제목을 지어내지 않는다 — ← 만, 상위는 주소 한 칸 위", () => {
    expect(subScreenHead("/desk/todo/somewhere")).toEqual({
      title: null,
      back: "/desk/todo",
    });
    expect(subScreenHead("/desk/stocks/toss/a/b")).toEqual({
      title: null,
      back: "/desk/stocks/toss/a",
    });
  });

  it.each([
    "/desk",
    "/desk/expense",
    "/desk/asset",
    "/desk/stats",
    "/desk/budget",
    "/desk/calendar",
    "/desk/more",
    "/desk/search",
  ])("%s — 탭 바 화면(셸 머리가 있다)은 남길 하위 머리가 없다", (path) => {
    expect(subScreenHead(path)).toBeNull();
  });
});
