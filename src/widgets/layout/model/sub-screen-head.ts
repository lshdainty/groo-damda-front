/**
 * 폰 하위 화면의 머리(← + 제목)를 셸이 대신 그릴 때 읽는 경로 표 — 화면 코드 조각이 실패해 화면이 제 머리를 그리지 못할 때
 * (오프라인에서 받아 둔 적 없는 화면을 연 때) 셸이 이 표로 머리를 남기고 그 아래 본문 자리에 실패를 보인다
 * (groo-design result-section.md "셸 안 화면 오류는 본문 자리에 — 앱 틀은 남깁니다", 디자인시스템 판정 안 A 2026-12-07).
 *
 * 하위 화면 = 폰(768 미만)에서 탭 바 · 전역 머리 없이 화면이 제 ← 머리를 그리는 주소(shell.ts isFullscreenPath).
 * 제목은 그 화면이 머리에 쓰는 키 그대로다(ns · key) — 평소 머리와 글이 같다. 뒤로(back)도 그 화면의 TopNavigationBackButton
 * fallbackHref 그대로다(앞 화면이 있으면 직전 화면, 없으면 이 주소). 표에 없는 하위 화면은 제목을 지어내지 않는다 — ← 만 두고,
 * 뒤로 갈 상위는 주소 한 칸 위다.
 */
import { NIGHT_SKY_PATH, REPORT_PATH } from "@/shared/config/routes";
import { FIXED_BULK_PATH } from "@/shared/lib/groo/fixed-bulk-path";

import { isFullscreenPath } from "./shell";

export interface SubScreenHead {
  /** 머리 제목 — 표에 없으면 null(← 만) */
  title: { ns: string; key: string } | null;
  /** 앞 화면이 없을 때 갈 상위 화면 주소(TopNavigationBackButton fallbackHref) */
  back: string;
}

type Row = {
  match: RegExp;
  title: { ns: string; key: string };
  back: (m: RegExpMatchArray) => string;
};

const MORE = () => "/desk/more";

/** 하위 화면 경로 표 — 위에서부터 먼저 맞는 줄. 화면 파일은 제 머리를 그리는 곳 */
const SUB_SCREENS: Row[] = [
  // pages/memo/ui/MemoMobile.tsx
  {
    match: /^\/desk\/memo$/,
    title: { ns: "memo", key: "title" },
    back: MORE,
  },
  // pages/todo/ui/TodoPage.tsx
  {
    match: /^\/desk\/todo$/,
    title: { ns: "todo", key: "pageTitle" },
    back: MORE,
  },
  // pages/night-sky/ui/NightSkyPage.tsx
  {
    match: new RegExp(`^${NIGHT_SKY_PATH}$`),
    title: { ns: "constellation", key: "nightSky.title" },
    back: () => "/desk/todo",
  },
  // pages/night-sky/ui/ForestReportPage.tsx
  {
    match: new RegExp(`^${REPORT_PATH}$`),
    title: { ns: "constellation", key: "report.title" },
    back: () => NIGHT_SKY_PATH,
  },
  // pages/dutch-pay/ui/DutchMobile.tsx
  {
    match: /^\/desk\/dutch-pay$/,
    title: { ns: "dutchPay", key: "title" },
    back: MORE,
  },
  // pages/card-benefit/ui/CardBenefitPage.tsx
  {
    match: /^\/desk\/card-benefit$/,
    title: { ns: "card", key: "benefit.headerTitle" },
    back: MORE,
  },
  // pages/stocks/ui/StocksPage.tsx · TossStocksView · NamuStocksView
  {
    match: /^\/desk\/stocks(?:\/[^/]+)?$/,
    title: { ns: "stocks", key: "nav.title" },
    back: MORE,
  },
  // pages/stocks/ui/detail/PortfolioMobile.tsx — 정적 주소가 종목 상세보다 먼저
  {
    match: /^\/desk\/stocks\/([^/]+)\/portfolio$/,
    title: { ns: "stocks", key: "portfolio.title" },
    back: (m) => `/desk/stocks/${m[1]}`,
  },
  // pages/stocks/ui/detail/StockDetailView.tsx
  {
    match: /^\/desk\/stocks\/([^/]+)\/[^/]+$/,
    title: { ns: "stocks", key: "detail.sheetTitle" },
    back: (m) => `/desk/stocks/${m[1]}`,
  },
  // pages/settings/ui/SettingsMobileMenu.tsx
  {
    match: /^\/desk\/settings$/,
    title: { ns: "settings", key: "page.title" },
    back: MORE,
  },
  // pages/notifications/ui/NotificationsPage.tsx
  {
    match: /^\/desk\/notifications$/,
    title: { ns: "notification", key: "title" },
    back: MORE,
  },
  // pages/asset-detail/ui/AssetDetailPage.tsx — 자산을 받기 전 제목(자산 이름은 화면이 받아야 안다)
  {
    match: /^\/desk\/asset\/[^/]+$/,
    title: { ns: "asset", key: "assetDetail.titleDefault" },
    back: () => "/desk/asset",
  },
  // features/expense/ui/FixedBulk.tsx(통계 화면이 연다)
  {
    match: new RegExp(`^${FIXED_BULK_PATH}$`),
    title: { ns: "stats", key: "fixed.bulk.title" },
    back: () => "/desk/stats",
  },
];

/** 주소 한 칸 위 — 표에 없는 하위 화면의 상위 */
const parentOf = (pathname: string) =>
  pathname.slice(0, pathname.lastIndexOf("/")) || "/desk";

/** 폰 하위 화면이면 셸이 남길 머리, 아니면(탭 바 화면) null */
export function subScreenHead(pathname: string): SubScreenHead | null {
  if (!isFullscreenPath(pathname)) return null;
  const path =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;
  for (const row of SUB_SCREENS) {
    const m = path.match(row.match);
    if (m) return { title: row.title, back: row.back(m) };
  }
  return { title: null, back: parentOf(path) };
}
