#!/usr/bin/env node
/**
 * 줄바꿈 · 잇기 글의 읽는 이름 · 복사한 글 · 줄 모양을 크로미움과 WebKit 에서 잰다. 대상은 shared/ds/i18n.ts 의 withJoiners ·
 * withCommaBreaks 와 날짜 구간 DateRangeText(일정 상세 · 일정 줄 · 카드 이용 기간 · 주간 보고 머리 · 설명 문장 · 빠른 추가)다.
 * 메타 줄 구분(joinMeta — 앞 낱말 + NBSP + · + 공백, groo-design #325)도 잰다 — "·" 가 줄 첫머리에 오지 않는지 · 이름 · 복사가 원래 글인지.
 * Tag Group(줄바꿈 모드)에서 금액 낱말로 끝나는 항목 뒤 구분 "\u00a0·" 도 칸 폭을 1px 씩 넓히며 잰다 — 원자 상자와 "·" 사이에서 줄이
 * 바뀌지 않는지(ds 낱말 칸 nowrap, groo-design #326). 상자 + "·" 가 칸보다 넓은 상자 가장자리 폭은 뺀다.
 * jsdom 에는 접근성 이름 계산 · 줄 배치 · 클립보드가 없어 이 셋을 잴 수 없다. 그래서 진짜 엔진으로 잰다.
 *
 * 1. 이름 — 단추 · 제목(h2) · 목록 줄(li > button) · 링크에 글을 그린다. 엔진의 접근성 트리(page.accessibility.snapshot — 크로미움은
 *    CDP, WebKit 은 WebKit 의 트리)에서 이름을 읽어 원문과 정확히 같은지 본다. 띄어쓰기가 하나라도 끼면 실패다.
 * 2. 복사 — 문서에 copy 처리(shared/lib/copy-clean.ts)를 건다. 글을 고르고 키보드로 복사(⌘C) · 붙여넣기(⌘V)해, 붙은 글이 원문인지
 *    본다. 원문이면 U+200B · U+2060 도 0 이다(aria-hidden 은 복사를 막지 못한다).
 * 3. 줄 모양 — 칸 폭을 정해 그리고, 글자마다 Range.getClientRects 의 top 으로 줄을 가른다. 엔진마다 적어 둔 줄 목록과 같은지 본다.
 *    글꼴은 앱에 묶인 PretendardVariable.ttf 다(A11Y_TEXT_FONT, 없으면 옆 폴더 groo-damda-app 의 것). 줄 목록은 이 글꼴로 잰 값이다.
 *
 * 사용: node scripts/check-a11y-text.mjs            (크로미움 · WebKit)
 *       A11Y_TEXT_BROWSERS=chromium node scripts/check-a11y-text.mjs
 * Playwright 의 Chromium · WebKit 이 필요하다. 처음 한 번 `npx playwright install chromium webkit`.
 * 하나라도 어긋나면 어긋난 자리를 적고 1 로 끝난다.
 */
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, webkit } from "playwright";
import ts from "typescript";
import { createServer } from "vite";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// 옆 폴더 — 레포 체크아웃이면 ../groo-damda-app, 워크트리(.worktrees/<이름>)면 ../../groo-damda-app
const FONT_PATH =
  process.env.A11Y_TEXT_FONT ??
  ["..", "../.."]
    .map((up) =>
      resolve(ROOT, up, "groo-damda-app/assets/fonts/PretendardVariable.ttf"),
    )
    .find(existsSync);
if (!FONT_PATH || !existsSync(FONT_PATH)) {
  console.error(
    "글꼴이 없다 — A11Y_TEXT_FONT 로 PretendardVariable.ttf 경로를 준다",
  );
  process.exit(2);
}

// ── 잴 글 ──────────────────────────────────────────────

/**
 * 날짜 구간(ds DateRangeText — DESIGN.md 2859) — 글 → [앞말, 앞 날짜, 구간 기호, 뒤 날짜, 뒷말]. 앞말 · 뒷말은 일정 줄(event-line)의
 * "종일 · " · " · {캘린더}" 처럼 구간 밖 글이다. 영어 구간 기호(en dash)는 로케일 문구라 SSR 에서는 한국어로 그려진다 — 그린 뒤 기호만 바꾼다.
 * DateRangeText 가 없는 코드(고치기 전)에서는 그 자리들이 쓰던 길(맨 글 → withCommaBreaks)로 그린다 — 일정 상세는 예전부터 조각이었다.
 */
const DATES = new Map(
  [
    ["", "10월 25일 (토)", "~", "10월 27일 (월)", ""],
    ["", "Sun, Nov 29", "\u2013", "Wed, Dec 2", ""],
    ["", "2025년 12월 29일", "~", "2026년 1월 4일", ""],
    ["", "Dec 29, 2025", "\u2013", "Jan 4, 2026", ""],
    ["종일 · ", "11월 29일", "~", "12월 2일", " · 우리 가족 여행 공유 캘린더"],
    ["", "11월 29일", "~", "12월 2일", ""],
    ["", "10월 1일", "~", "10월 31일", ""],
    ["All day · ", "Nov 29", "\u2013", "Dec 2", " · Our family trip calendar"],
  ].map((p) => [p.join(""), p]),
);
const DATE_RANGE_TEXT = "10월 25일 (토)~10월 27일 (월)";

/**
 * 이름 · 복사 — (글, 기대 이름). 기대 이름을 적지 않으면 원문이다.
 * 두 쪽이 원자 상자인 구간(쉼표가 든 숫자 구간 · 날짜 구간)은 보이는 상자를 aria-hidden 으로 두고 원문 한 벌(sr-only · select-none)이
 * 이름을 맡는다(ds withReadableText) — 이름도 원문이다.
 */
const NAMES = [
  ["1,000,000원"],
  ["−₩42,000"],
  ["−₩1,234,567"],
  ["Balance −₩1,234,567 left"],
  ["이체 1,000,000원 10-20일"],
  ["11~20"],
  ["11–20"],
  ["D-1"],
  ["D-123"],
  ["6,172,701–6,172,800"],
  ["6,172,701~6,172,800"],
  ["1,231–1,240"],
  ["Rows 6,172,701–6,172,800 of 9,000,000"],
  // 양 끝에 통화 기호 · 단위가 붙은 숫자 구간(groo-design #320) — 금액 필터 칩 · 카드 카탈로그
  ["10,000원~50,000원"],
  ["₩10,000–₩50,000"],
  ["600~1,799원"],
  ["10,000원~50,000원 외 1"],
  // 숫자에 붙여 쓴 단위는 모두 같은 숫자 구간(디자인시스템 판정) — 같은 단위 · 꼬리 글 · 날짜 · 시각. 띄어 쓴 단위는 그대로
  ["50%~100%"],
  ["3개월~6개월간 할인"],
  ["1일~30일"],
  ["10–50 MB"],
  // 날짜 구간 — 영어 · 해 넘음 · 일정 줄(앞말 · 뒷말이 붙은 구간)
  ...[...DATES.keys()].map((text) => [text]),
];

/** 고르다 만 복사 — (글, 보이는 글 앞 몇 자까지, 기대 글) */
const PARTIAL_COPIES = [
  ["Rows 6,172,701–6,172,800 of 9,000,000", 24, "Rows 6,172,701–6,172,800"],
  ["Rows 6,172,701–6,172,800 of 9,000,000", 10, "Rows 6,172"],
  ["범위 6,172,701~6,172,800 건", 13, "범위 6,172,701~"],
  ["6,172,701–6,172,800", 9, "6,172,701"],
];

/** 이름을 재는 자리 — 내용으로 이름을 짓는 역할 */
const ROLES = {
  button: { wrap: (h) => `<button>${h}</button>`, role: "button" },
  heading: { wrap: (h) => `<h2>${h}</h2>`, role: "heading" },
  listRow: {
    wrap: (h) => `<ul><li><button>${h}</button></li></ul>`,
    role: "button",
  },
  link: { wrap: (h) => `<a href="#a">${h}</a>`, role: "link" },
};

/**
 * 줄 모양 — (글, 칸, 크로미움 줄, WebKit 줄). 칸은 폭(px — 블록 · 16px) · "tile"(ListTile 짜임 — inline-grid 40×40 · 14px 굵게) ·
 * "grid"(폭 300). 금액은 sign-joiner · text-run 시험 표, 구간은 table-pagination-range 시험 표(#319)와 같은 글 · 폭이다.
 * WebKit 줄을 적지 않으면 크로미움과 같다(글자 폭 · 칸 끝 끊기가 엔진마다 달라 다른 줄만 따로 적었다).
 */
const LINES = [
  ["−₩230,000", 40, ["−₩2", "30,", "000"], ["−₩23", "0,", "000"]],
  ["−₩230,000", 60, ["−₩230,", "000"]],
  ["Balance −₩1,234,567 left", 120, ["Balance", "−₩1,234,567", "left"]],
  ["Today +₩12,345 · 1.23%", 110, ["Today", "+₩12,345 ·", "1.23%"]],
  ["−$1,186", 40, ["−$1,", "186"]],
  ["$50.00 → −$1,186", 110, ["$50.00 →", "−$1,186"]],
  ["−1,000원 남음", 50, ["−1,", "000원", "남음"]],
  ["−₩1,000", 60, ["−₩1,", "000"]],
  ["−₩1,234,567", 60, ["−₩1,", "234,", "567"]],
  ["1,234,567원", 60, ["1,234,", "567원"]],
  ["이체 1,000,000원 10-20일", 60, ["이체", "1,000,", "000원", "10-20일"]],
  ["이체 1,000,000원 10-20일", 120, ["이체 1,000,000원", "10-20일"]],
  ["6,172,701–6,172,800", 200, ["6,172,701–6,172,800"]],
  ["6,172,701–6,172,800", 90, ["6,172,701–", "6,172,800"]],
  ["6,172,701–6,172,800", 60, ["6,172,", "701–", "6,172,", "800"]],
  ["6,172,701~6,172,800", 90, ["6,172,701~", "6,172,800"]],
  ["6,172,701~6,172,800", 60, ["6,172,", "701~", "6,172,", "800"]],
  ["1,231–1,240", 60, ["1,231–", "1,240"]],
  ["1,231~1,240", 60, ["1,231~", "1,240"]],
  ["11~20", 30, ["11~", "20"]],
  ["11~20", 20, ["11", "~", "20"], ["11~", "20"]],
  [
    "범위 6,172,701~6,172,800 건",
    90,
    ["범위", "6,172,701~", "6,172,800", "건"],
  ],
  [
    "Rows 6,172,701–6,172,800 of 9,000,000",
    120,
    ["Rows", "6,172,701–", "6,172,800", "of 9,000,000"],
  ],
  // 단위 붙은 구간 — 구간 기호 뒤가 쉼표 뒤보다 먼저(#320). 영어 "–₩" 의 – 는 구간 기호(부호 잇기가 아니다)
  ["10,000원~50,000원", 200, ["10,000원~50,000원"]],
  ["10,000원~50,000원", 90, ["10,000원~", "50,000원"]],
  ["10,000원~50,000원", 60, ["10,", "000원~", "50,", "000원"]],
  ["₩10,000–₩50,000", 90, ["₩10,000–", "₩50,000"]],
  ["₩10,000–₩50,000", 50, ["₩10,", "000–", "₩50,", "000"]],
  ["600~1,799원", 60, ["600~", "1,799원"]],
  // 구간 낱말 상자가 두 줄이면 폭이 칸 전체라 뒷말은 다음 줄이다(#319 "Rows … of" 와 같다)
  ["10,000원~50,000원 외 1", 100, ["10,000원~", "50,000원", "외 1"]],
  // 숫자에 붙여 쓴 단위(같은 단위) — 꼬리 글이 붙어도 띄어쓰기 → 기호 뒤 차례(#319)
  ["50%~100%", 50, ["50%~", "100%"]],
  ["3개월~6개월간 할인", 120, ["3개월~6개월간", "할인"]],
  ["3개월~6개월간 할인", 70, ["3개월~", "6개월간", "할인"]],
  ["기간 3개월~6개월간", 120, ["기간", "3개월~6개월간"]],
  ["1일~30일", 40, ["1일~", "30일"]],
  ["10시~12시", 50, ["10시~", "12시"]],
  // 띄어 쓴 단위는 단위 낱말이 따로 — 숫자 구간만 묶인다
  ["10–50 MB", 50, ["10–50", "MB"]],
  ["D-1", "tile", ["D-1"]],
  ["D-12", "tile", ["D-12"]],
  ["D-123", "tile", ["D-123"]],
  ["D-1", "grid", ["D-1"]],
  [DATE_RANGE_TEXT, 240, [DATE_RANGE_TEXT]],
  [DATE_RANGE_TEXT, 150, ["10월 25일 (토)~", "10월 27일 (월)"]],
  [DATE_RANGE_TEXT, 80, ["10월 25일", "(토)~", "10월 27일", "(월)"]],
  // 날짜 구간은 기호 뒤가 먼저 — 날짜 안 띄어쓰기는 덩어리가 칸보다 넓을 때만(2859). "~" · "–" 는 줄 첫머리에 오지 않는다
  ["Sun, Nov 29\u2013Wed, Dec 2", 150, ["Sun, Nov 29\u2013", "Wed, Dec 2"]],
  [
    "2025년 12월 29일~2026년 1월 4일",
    200,
    ["2025년 12월 29일~", "2026년 1월 4일"],
  ],
  ["Dec 29, 2025\u2013Jan 4, 2026", 140, ["Dec 29, 2025\u2013", "Jan 4, 2026"]],
  [
    "종일 · 11월 29일~12월 2일 · 우리 가족 여행 공유 캘린더",
    140,
    ["종일 · 11월 29일~", "12월 2일 · 우리 가족", "여행 공유 캘린더"],
  ],
  [
    "All day · Nov 29\u2013Dec 2 · Our family trip calendar",
    140,
    ["All day · Nov 29\u2013", "Dec 2 · Our family", "trip calendar"],
  ],
];

/**
 * 메타 줄 — (항목, 칸 폭, 크로미움 줄, WebKit 줄). 일정 줄 · 카테고리 "상위 · 하위" · 자산 "기관 · 이름"(groo-design #325 의 예).
 * ds joinMeta 로 잇는다 — 고치기 전 코드(joinMeta 가 없다)에서는 쓰던 길(" · " 손 잇기)로 잇는다. 칸 폭은 손 잇기에서 "·" 가 줄
 * 첫머리에 오는 폭이다. 줄 · 이름 · 복사는 NBSP 를 띄어쓰기로 보고 맞춘다(NBSP 는 띄어쓰기로 읽히고 브라우저는 띄어쓰기로 복사한다).
 * 어느 줄도 "·" 로 시작하지 않는다 — 앞 항목의 마지막 낱말이 "·" 와 함께 넘어간다("우리 가족" / "12 · 중요").
 */
const META = [
  // 일정 줄 — 캘린더 이름 "우리 가족 12" 의 "12" 가 "·" 와 함께 넘어간다(#325 의 예)
  [
    ["오전 9:00~오전 10:00", "우리 가족 12", "중요"],
    240,
    ["오전 9:00~오전 10:00 · 우리 가족", "12 · 중요"],
  ],
  [
    ["오전 9:00~오전 10:00", "우리 가족 12", "중요"],
    150,
    ["오전 9:00~오전", "10:00 · 우리 가족 12 ·", "중요"],
  ],
  [
    ["9:00 AM–10:00 AM", "Our family 12", "Important"],
    130,
    ["9:00 AM–10:00", "AM · Our family", "12 · Important"],
  ],
  // 카테고리 "상위 · 하위" · 자산 "기관 · 이름"
  [["반려동물 용품", "사료"], 90, ["반려동물", "용품 · 사료"]],
  [
    ["Woori Bank", "SUPER main account"],
    86,
    ["Woori", "Bank ·", "SUPER", "main", "account"],
  ],
];

/**
 * Tag Group(줄바꿈 모드) 금액 항목 뒤 구분 — 앞 항목 글(withCommaBreaks), 뒤 항목은 "실적 300,000원". 앞 항목이 금액 낱말로 끝나면 그
 * 원자 상자 뒤에 구분 "\u00a0·" 가 온다. 상자 뒤는 NBSP 가 와도 줄바꿈 자리라(CSS Text) 상자 부모가 normal 이면 "·" 가 다음 줄 맨 앞에
 * 온다 — ds 는 상자를 nowrap 칸으로 싸 막는다(groo-design #325 · #326). 칸 폭을 1px 씩 넓히며 어느 폭에서도 줄이 "·" 로 시작하지 않는지 본다.
 */
const TAG_AMOUNT = [
  "연회비 15,000원",
  "연회비 국내 10,000원 해외 12,000원",
  "Annual fee ₩15,000",
  "Annual fee 국내 10,000원 해외 12,000원",
  "국내전용 1,000,000,000원 해외겸용 3,000,000,000원",
  "쪽 1,231~1,240",
  // 날짜 구간(ds DateRangeText)으로 끝나는 항목 — [앞말, 앞 날짜, 뒤 날짜]. 뒤 날짜 상자 뒤에 구분이 붙는다
  ["", "10월 25일 (토)", "10월 27일 (월)"],
  ["이용 기간 ", "11월 29일", "12월 2일"],
  ["", "2025년 12월 29일", "2026년 1월 4일"],
];
const TAG_AMOUNT_WIDTHS = [40, 360];

/**
 * 구간 기호 — 어느 칸 폭에서도 "~" · "–" 가 줄 첫머리에 오지 않는다(groo-design #319 · #320 · DESIGN.md 2859). 앞쪽(금액 "10,000원~" ·
 * 날짜 "11월 29일~")이 칸보다 넓어 상자 안에서 꺾일 때 크로미움 keep-all 은 한글과 "~" 사이를 끊을 자리로 둬 기호가 혼자 다음 줄로 갔다 —
 * 기호를 앞 글자에 잇는다(ds withGluedMark). 빼는 것은 기호와 그 앞 끊을 수 없는 조각("000원~")만으로 칸보다 넓은 폭 하나다
 */
const RANGE_MARK_TEXTS = [
  "10,000원~50,000원",
  "한도 10,000,000원~50,000,000원",
  "3개월~6개월간 할인",
  "1일~30일",
  "₩10,000–₩50,000",
  "6,172,701–6,172,800",
  "11월 29일~12월 2일",
  "10월 1일~10월 31일",
  "2025년 12월 29일~2026년 1월 4일",
  "Dec 29, 2025\u2013Jan 4, 2026",
];
const RANGE_MARK_WIDTHS = [24, 240];

/**
 * 일정 줄 설명(eventLineDetailNode — 앱 코드 그대로) — "{앞말} · {날짜 구간} · {캘린더} · {라벨}". 구간 뒤 날짜 상자 뒤에 구분이 요소로
 * 이어진다(Tag Group 이 아니다). WebKit 은 상자 뒤 자리를 뒤 글의 white-space 로 정해, 구분 "\u00a0·" 가 맨 글이면 "·" 가 다음 줄 맨 앞에
 * 온다 — ds 구분 조각(MetaSeparator · joinMetaNodes)이 막는다(groo-design #326). [언어, 종일, 시작, 끝, 캘린더, 라벨]
 */
const EVENT_LINES = [
  [
    "ko",
    true,
    "2026-12-14T00:00:00",
    "2026-12-17T23:59:59",
    "우리 가족 여행",
    "중요",
  ],
  ["ko", false, "2026-12-15T15:00:00", "2026-12-16T11:00:00", "회사", null],
  ["en", true, "2026-12-13T00:00:00", "2027-01-04T23:59:59", "Personal", null],
  ["en", false, "2026-12-15T15:00:00", "2026-12-16T11:00:00", "Work", null],
];

// ── 마크업 — 앱 코드 그대로(vite 로 불러 react-dom/server 로 그린다) ──

const server = await createServer({
  root: ROOT,
  configFile: false,
  logLevel: "error",
  resolve: { alias: { "@": resolve(ROOT, "src") } },
  server: { middlewareMode: true, hmr: false },
  appType: "custom",
});
let ds;
let tagGroup;
let eventLine;
let i18nConfig;
try {
  ds = await server.ssrLoadModule("/src/shared/ds/i18n.ts");
  tagGroup = await server.ssrLoadModule("/src/shared/ds/tag-group/index.ts");
  eventLine = await server.ssrLoadModule(
    "/src/widgets/calendar/lib/event-line.ts",
  );
  // 일정 줄은 공용 날짜 모듈(shared/lib/date — joinDateTime)을 거쳐 앱 i18n 을 띄운다. ds 글은 한국어 원본이 기준이라 ko 로 두고,
  // 일정 줄만 그 줄의 언어로 바꿔 그린다(앱 화면처럼 구간 기호 · "at" 이 한 언어로 맞는다)
  i18nConfig = await server.ssrLoadModule("/src/shared/i18n/config.ts");
  await i18nConfig.i18n.changeLanguage("ko");
} finally {
  await server.close();
}
const require = createRequire(resolve(ROOT, "package.json"));
const { renderToStaticMarkup } = require("react-dom/server");
const { createElement } = require("react");
const draw = (node) =>
  renderToStaticMarkup(createElement("div", null, node))
    .replace(/^<div>/, "")
    .replace(/<\/div>$/, "");
const markup = (text) => {
  const date = DATES.get(text);
  if (!date) return draw(ds.withCommaBreaks(text));
  const [pre, start, sep, end, post] = date;
  if (!ds.DateRangeText) return draw(ds.withCommaBreaks(text));
  const range = draw(createElement(ds.DateRangeText, { start, end }));
  return `${pre}${sep === "~" ? range : range.replaceAll("~", sep)}${post}`;
};

/** 메타 줄 — List 설명처럼 withJoiners 로 그린다. joinMeta 가 없는 코드(고치기 전)는 손 잇기 " · " */
const metaMarkup = (parts) =>
  draw(ds.withJoiners(ds.joinMeta ? ds.joinMeta(parts) : parts.join(" · ")));

/** 일정 줄 설명 — 앱의 eventLineDetailNode 그대로(t 는 "종일" 한 낱말만 쓴다) */
const eventLineMarkup = ([
  lang,
  isAllDay,
  startDate,
  endDate,
  calendarName,
  labelName,
]) =>
  draw(
    eventLine.eventLineDetailNode(
      {
        id: 1,
        title: "",
        description: "",
        color: "",
        sourceType: "event",
        eventType: "PERSONAL",
        startDate,
        endDate,
        isAllDay,
        calendarRowId: 1,
        calendarName,
        calendarColor: null,
        labelRowId: null,
        labelName,
        labelColor: null,
        location: null,
        rrule: null,
        recurrenceId: null,
        reminders: [],
      },
      (key) => (key === "allDay" ? (lang === "ko" ? "종일" : "All day") : key),
      lang,
    ),
  );

/** Tag Group 금액 항목 — 앱의 Tag Group(줄바꿈 모드) 그대로 */
const tagAmountMarkup = (text) =>
  draw(
    createElement(
      tagGroup.TagGroup,
      { size: "t3" },
      createElement(
        tagGroup.TagGroupItem,
        { key: "a" },
        Array.isArray(text)
          ? [
              text[0] || null,
              createElement(ds.DateRangeText, {
                key: "r",
                start: text[1],
                end: text[2],
              }),
            ]
          : ds.withCommaBreaks(text),
      ),
      createElement(
        tagGroup.TagGroupItem,
        { key: "b" },
        ds.withCommaBreaks("실적 300,000원"),
      ),
    ),
  );

const copyClean = ts
  .transpileModule(
    readFileSync(resolve(ROOT, "src/shared/lib/copy-clean.ts"), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    },
  )
  .outputText.replace(/^export /gm, "");

// 앱 클래스 가운데 이 글들이 쓰는 것만 — 원자 상자(FIT_BOX · 낱말 칸 · DateRangeText) · Tag Group 줄바꿈 모드
const CSS = `
@font-face{font-family:P;src:url(/font.ttf)}
body{margin:0;font:400 16px P;word-break:keep-all;overflow-wrap:break-word}
p{margin:0}
.inline-block{display:inline-block}.max-w-full{max-width:100%}.min-w-0{min-width:0}
.break-keep{word-break:keep-all}
.whitespace-nowrap{white-space:nowrap}.whitespace-normal{white-space:normal}
.\\[overflow-wrap\\:break-word\\]{overflow-wrap:break-word}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border-width:0}
.select-none{-webkit-user-select:none;user-select:none}
.\\[overflow-wrap\\:anywhere\\]{overflow-wrap:anywhere}
.tile{display:inline-grid;place-items:center;width:40px;height:40px;font-size:14px;font-weight:700}
.grid{display:grid;width:300px}
`;
const PAGE = `<!doctype html><meta charset=utf-8><style>${CSS}</style><body><div id=stage></div>
<script>${copyClean};installCopyClean(document);</script></body>`;
const FONT = readFileSync(FONT_PATH);

/** 엔진 안에서 — [data-measure] 의 줄 목록(글자마다 top 으로 가른다, 잇기 · 끊기 글자는 뺀다) */
function linesIn() {
  const el = document.querySelector("[data-measure]");
  const rows = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    // 원문 한 벌(sr-only)은 보이는 줄이 아니다
    if (n.parentElement?.closest("[data-readable-text]")) continue;
    for (let i = 0; i < n.data.length; i++) {
      const ch = n.data[i];
      if (/[\u2060\u200b]/.test(ch)) continue;
      const range = document.createRange();
      range.setStart(n, i);
      range.setEnd(n, i + 1);
      const rect = [...range.getClientRects()].find(
        (r) => r.width > 0 || ch !== " ",
      );
      if (!rect) {
        rows.at(-1)?.chars.push(ch);
        continue;
      }
      const top = Math.round(rect.top);
      let row = rows.find((r) => Math.abs(r.top - top) < 4);
      if (!row) rows.push((row = { top, chars: [] }));
      row.chars.push(ch);
    }
  }
  return rows.sort((a, b) => a.top - b.top).map((r) => r.chars.join("").trim());
}

const findRole = (node, role) => {
  if (!node) return null;
  if (node.role === role) return node;
  for (const c of node.children ?? []) {
    const hit = findRole(c, role);
    if (hit) return hit;
  }
  return null;
};

const show = (s) =>
  JSON.stringify(s)
    ?.replace(/\u200b/g, "\\u200b")
    .replace(/\u2060/g, "\\u2060");

// ── 재기 ──────────────────────────────────────────────

const ENGINES = { chromium, webkit };
const wanted = (process.env.A11Y_TEXT_BROWSERS ?? "chromium,webkit").split(",");
const failures = [];
const passed = [];
let checks = 0;
/**
 * 칸 폭 훑기(브라우저 안) — [data-measure] 의 폭을 from~to 로 1px 씩 넓히며 보이는 줄(sr-only · 읽는 이름 한 벌 제외)이 "·" 로 시작하는
 * 폭과 "·" 가 칸 밖으로 넘치는 폭을 모은다. 원자 상자로 끝나는 항목은 구분 머리 "\u00a0·" 를 상자 안 끝에 둬 상자가 칸 폭을 다 써도
 * "·" 가 마지막 조각에 붙는다(groo-design #326, 디자인시스템 판정 "상자 안 끝 구분") — 상자 가장자리 예외는 없다. 빼는 것은 "·" 와 그
 * 앞 끊을 수 없는 조각("000원\u00a0·")만으로 칸보다 넓은 폭 하나다 — 어디에 둬도 한 줄에 들지 않는 자리(낱말 하나 + "·" > 칸)
 */
function lineStartSweep([from, to, marks = "·"]) {
  const el = document.querySelector("[data-measure]");
  const texts = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode())
    if (!n.parentElement?.closest(".sr-only, [data-readable-text]"))
      texts.push(n);
  // 끊을 수 없는 조각 — "·" 와 그 앞 마지막 끊을 자리(띄어쓰기 · U+200B 끊을 자리) 뒤부터의 글자 폭 합. 이것이 칸보다 넓으면 어디에
  // 둬도 한 줄에 들지 않는다(낱말 하나 + "·" 가 칸보다 넓은 자리 — 상자와 무관, 범위 밖)
  const flat = texts.flatMap((n) => [...n.data].map((ch, i) => ({ ch, n, i })));
  const tooWide = (n, i) => {
    let k = flat.findIndex((c) => c.n === n && c.i === i);
    let width = 0;
    for (; k >= 0; k--) {
      const c = flat[k];
      if (c.ch === " " || c.ch === "\u200b") break;
      const r = document.createRange();
      r.setStart(c.n, c.i);
      r.setEnd(c.n, c.i + 1);
      width += r.getBoundingClientRect().width;
    }
    return width > el.getBoundingClientRect().width;
  };
  const out = [];
  for (let w = from; w <= to; w++) {
    el.style.width = `${w}px`;
    const rows = [];
    for (const n of texts) {
      for (let i = 0; i < n.data.length; i++) {
        const ch = n.data[i];
        if (/[\u2060\u200b]/.test(ch)) continue;
        const range = document.createRange();
        range.setStart(n, i);
        range.setEnd(n, i + 1);
        const rect = [...range.getClientRects()].find((r) => r.width > 0);
        if (!rect) continue;
        const top = Math.round(rect.top);
        let row = rows.find((r) => Math.abs(r.top - top) < 4);
        if (!row) rows.push((row = { top, chars: [] }));
        row.chars.push({ ch, n, i });
      }
    }
    rows.sort((a, b) => a.top - b.top);
    // "·" 가 칸 밖으로 넘치지 않는다(상자 밖 구분은 상자가 칸 폭을 다 쓸 때 넘친다 — 구분 머리를 상자 안 끝에 둬 막는다)
    const right = el.getBoundingClientRect().right;
    const over = rows
      .flatMap((r) => r.chars)
      .filter((c) => {
        if (c.ch !== "·") return false;
        const range = document.createRange();
        range.setStart(c.n, c.i);
        range.setEnd(c.n, c.i + 1);
        return (
          range.getBoundingClientRect().right > right + 0.5 &&
          !tooWide(c.n, c.i)
        );
      });
    if (over.length > 0) {
      out.push(`${w}: "·" 넘침`);
      continue;
    }
    const heads = rows
      .map((r) => r.chars.find((c) => !/[\s\u00a0]/.test(c.ch)))
      .filter((c) => c !== undefined && marks.includes(c.ch));
    if (heads.length === 0 || heads.every((c) => tooWide(c.n, c.i))) continue;
    const lines = rows.map((r) =>
      r.chars
        .map((c) => c.ch)
        .join("")
        .replace(/\u00a0/g, " ")
        .trim(),
    );
    out.push(`${w}: ${lines.join(" / ")}`);
  }
  return out;
}

const expectEqual = (where, got, want) => {
  checks++;
  // 어디서 멈추는지 보려면 A11Y_TEXT_TRACE=1 — 잰 것을 바로바로 찍는다
  if (process.env.A11Y_TEXT_TRACE) console.error(`  · ${where}`);
  if (JSON.stringify(got) === JSON.stringify(want))
    passed.push(`${where} = ${show(got)}`);
  else failures.push(`${where}\n    받음 ${show(got)}\n    기대 ${show(want)}`);
};

for (const name of wanted) {
  const engine = ENGINES[name];
  if (!engine) throw new Error(`모르는 엔진: ${name}`);
  const browser = await engine.launch();
  try {
    const context = await browser.newContext();
    await context.route("http://a11y-text.test/**", (route) =>
      route.request().url().endsWith("/font.ttf")
        ? route.fulfill({ body: FONT, contentType: "font/ttf" })
        : route.fulfill({ body: PAGE, contentType: "text/html" }),
    );
    const page = await context.newPage();
    await page.goto("http://a11y-text.test/");
    await page.evaluate(async () => {
      await document.fonts.load("16px P");
      await document.fonts.load("700 14px P");
    });
    const stage = (html) =>
      page.evaluate((h) => {
        document.getElementById("stage").innerHTML = h;
      }, html);
    const label = `${name} ${browser.version()}`;

    // 1. 이름
    for (const [text, name = text] of NAMES) {
      for (const [roleName, { wrap, role }] of Object.entries(ROLES)) {
        await stage(wrap(markup(text)));
        const tree = await page.accessibility.snapshot({
          interestingOnly: false,
        });
        expectEqual(
          `[${label}] 이름 · ${roleName} · ${text}`,
          findRole(tree, role)?.name,
          name,
        );
      }
    }

    // 2. 복사 — 고르고 ⌘C, 칸에 ⌘V
    for (const [text] of NAMES) {
      await stage(
        `<p data-measure>${markup(text)}</p><textarea id=paste></textarea>`,
      );
      await page.evaluate(() => {
        const range = document.createRange();
        range.selectNodeContents(document.querySelector("[data-measure]"));
        const sel = getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      });
      await page.keyboard.press("Meta+c");
      await page.focus("#paste");
      await page.keyboard.press("Meta+v");
      expectEqual(
        `[${label}] 복사 · ${text}`,
        await page.inputValue("#paste"),
        text,
      );
    }

    // 2-1. 고르다 만 복사 — 구간 낱말까지만 · 구간 낱말 가운데서 끝 · 앞 말부터 금액까지. 원문 한 벌이 끼면 두 벌이 된다
    for (const [text, upto, want] of PARTIAL_COPIES) {
      await stage(
        `<p data-measure>${markup(text)}</p><textarea id=paste></textarea>`,
      );
      await page.evaluate((upto) => {
        // 보이는 글(원문 한 벌 · 끊을 자리 글자 제외)에서 upto 글자째까지 고른다
        const el = document.querySelector("[data-measure]");
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let left = upto;
        let end = null;
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          if (n.parentElement.closest("[data-readable-text]")) continue;
          for (let i = 0; i < n.data.length; i++) {
            if (/[\u2060\u200b]/.test(n.data[i])) continue;
            if (--left === 0) end = [n, i + 1];
          }
          if (end) break;
        }
        const range = document.createRange();
        range.setStart(el, 0);
        range.setEnd(end[0], end[1]);
        const sel = getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      }, upto);
      await page.keyboard.press("Meta+c");
      await page.focus("#paste");
      await page.keyboard.press("Meta+v");
      expectEqual(
        `[${label}] 고르다 만 복사 · ${text} · 앞 ${upto}자`,
        await page.inputValue("#paste"),
        want,
      );
    }

    // 3. 줄 모양
    for (const [text, box, chromiumLines, webkitLines] of LINES) {
      await stage(
        typeof box === "number"
          ? `<p data-measure style="width:${box}px">${markup(text)}</p>`
          : `<span class="${box}" data-measure>${markup(text)}</span>`,
      );
      expectEqual(
        `[${label}] 줄 · ${text} @${box}`,
        await page.evaluate(linesIn),
        name === "webkit" ? (webkitLines ?? chromiumLines) : chromiumLines,
      );
    }

    // 3-1. 메타 줄 — 줄 첫머리 "·" 없음 · 줄 모양 · 이름 · 복사(NBSP 는 띄어쓰기로 본다)
    const spaced = (v) => v?.replace(/\u00a0/g, " ");
    for (const [parts, width, chromiumLines, webkitLines] of META) {
      const text = parts.join(" · ");
      const html = metaMarkup(parts);
      await stage(`<p data-measure style="width:${width}px">${html}</p>`);
      const lines = (await page.evaluate(linesIn)).map(spaced);
      expectEqual(
        `[${label}] 메타 줄 · 줄 첫머리 "·" 없음 · ${text} @${width}`,
        lines.filter((l) => l.startsWith("·")),
        [],
      );
      expectEqual(
        `[${label}] 메타 줄 · 줄 · ${text} @${width}`,
        lines,
        name === "webkit" ? (webkitLines ?? chromiumLines) : chromiumLines,
      );
      await stage(ROLES.listRow.wrap(html));
      const tree = await page.accessibility.snapshot({
        interestingOnly: false,
      });
      expectEqual(
        `[${label}] 메타 줄 · 이름 · ${text}`,
        spaced(findRole(tree, "button")?.name),
        text,
      );
      await stage(`<p data-measure>${html}</p><textarea id=paste></textarea>`);
      await page.evaluate(() => {
        const range = document.createRange();
        range.selectNodeContents(document.querySelector("[data-measure]"));
        const sel = getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      });
      await page.keyboard.press("Meta+c");
      await page.focus("#paste");
      await page.keyboard.press("Meta+v");
      expectEqual(
        `[${label}] 메타 줄 · 복사 · ${text}`,
        spaced(await page.inputValue("#paste")),
        text,
      );
    }

    // 3-2. Tag Group 금액 항목 뒤 구분 — 어느 칸 폭에서도 줄이 "·" 로 시작하지 않는다(sr-only ", " 는 보이는 줄이 아니다)
    for (const text of TAG_AMOUNT) {
      await stage(
        `<div data-measure style="width:40px">${tagAmountMarkup(text)}</div>`,
      );
      const [from, to] = TAG_AMOUNT_WIDTHS;
      const bad = await page.evaluate(lineStartSweep, [from, to]);
      expectEqual(
        `[${label}] Tag Group 금액 항목 뒤 구분 · 줄 첫머리 "·" 없음 · ${Array.isArray(text) ? `${text[0]}${text[1]}~${text[2]}` : text} @${from}~${to}`,
        bad
          .slice(0, 3)
          .concat(bad.length > 3 ? [`… 모두 ${bad.length}폭`] : []),
        [],
      );
    }
    // 3-3. 일정 줄 설명 — 날짜 구간 상자 뒤 구분이 어느 칸 폭에서도 줄 첫머리에 오지 않는다
    for (const line of EVENT_LINES) {
      await i18nConfig.i18n.changeLanguage(line[0]);
      const html = eventLineMarkup(line);
      await i18nConfig.i18n.changeLanguage("ko");
      await stage(`<p data-measure style="width:40px;margin:0">${html}</p>`);
      const [from, to] = TAG_AMOUNT_WIDTHS;
      const bad = await page.evaluate(lineStartSweep, [from, to]);
      expectEqual(
        `[${label}] 일정 줄 날짜 구간 뒤 구분 · 줄 첫머리 "·" · 넘침 없음 · ${line[0]} ${line[2].slice(5, 10)}~${line[3].slice(5, 10)}${line[1] ? " 종일" : ""} @${from}~${to}`,
        bad
          .slice(0, 3)
          .concat(bad.length > 3 ? [`… 모두 ${bad.length}폭`] : []),
        [],
      );
    }

    // 3-4. 구간 기호 — 어느 칸 폭에서도 "~" · "–" 가 줄 첫머리에 오지 않는다(앞 글자에 잇는다)
    for (const text of RANGE_MARK_TEXTS) {
      await stage(`<p data-measure style="width:40px">${markup(text)}</p>`);
      const [from, to] = RANGE_MARK_WIDTHS;
      const bad = await page.evaluate(lineStartSweep, [from, to, "~\u2013"]);
      expectEqual(
        `[${label}] 구간 기호 · 줄 첫머리 "~" · "–" 없음 · ${text} @${from}~${to}`,
        bad
          .slice(0, 3)
          .concat(bad.length > 3 ? [`… 모두 ${bad.length}폭`] : []),
        [],
      );
    }

    // 4. 숨긴 원문은 보이지 않는다 — 원문 한 벌을 둔 그림과 뺀 그림이 픽셀까지 같은가(보통 · 확대 200% · 고대비 · 강제 색)
    const MODES = [
      ["보통", {}, 1],
      ["확대 200%", {}, 2],
      ["고대비(prefers-contrast: more)", { contrast: "more" }, 1],
      ...(name === "chromium"
        ? [["강제 색(forced-colors: active)", { forcedColors: "active" }, 1]]
        : []),
    ];
    for (const [text] of NAMES) {
      if (!markup(text).includes("data-readable-text")) continue;
      for (const [mode, media, zoom] of MODES) {
        await page.emulateMedia({
          contrast: null,
          forcedColors: null,
          ...media,
        });
        await stage(
          `<div style="padding:8px;zoom:${zoom}"><p data-measure style="width:90px">${markup(text)}</p></div>`,
        );
        const box = page.locator("#stage > div");
        const withText = await box.screenshot();
        await page.evaluate(() =>
          document
            .querySelectorAll("[data-readable-text]")
            .forEach((n) => n.remove()),
        );
        const withoutText = await box.screenshot();
        expectEqual(
          `[${label}] 숨긴 원문 · ${mode} · ${text}`,
          withText.equals(withoutText),
          true,
        );
      }
    }
    await page.emulateMedia({ contrast: null, forcedColors: null });
  } finally {
    await browser.close();
  }
}

if (process.env.A11Y_TEXT_VERBOSE)
  for (const p of passed) console.log(`  ✓ ${p}`);
if (failures.length) {
  console.error(`어긋남 ${failures.length} / ${checks}\n`);
  for (const f of failures) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`통과 ${checks} / ${checks} (${wanted.join(" · ")})`);
