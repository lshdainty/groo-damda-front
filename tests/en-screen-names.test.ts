// 영어 화면 이름과 화면 글 대소문자 — groo-design Writing(#297, 사용자 결정).
// (a) 한 화면은 어디서나 같은 이름 — 메뉴(전체 화면) · 설정 목록 · 화면 제목 · 하위 머리가 같은 키 값을 쓴다.
//     영어 이름은 동사(Manage …)가 아니라 그 화면이 다루는 것의 명사다.
// (b) 영어 화면 글은 문장 꼴(Sentence case) — 첫 낱말과 고유명사만 대문자, 낱말마다 대문자(Title Case) 금지.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { documentTitleKey, screenTitleKey } from "@/widgets/layout/model/shell";

// namespace,key,ko,en — 쉼표가 든 값은 큰따옴표로 감싼다
const parse = (line: string): string[] => {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (c === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === "," && !quoted) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out;
};

const en = new Map<string, string>();
/** ko 값 — en 만 바꾸고 ko 는 그대로인 자리(파일 크기 "10MB")를 함께 지킨다 */
const ko = new Map<string, string>();
for (const line of readFileSync(
  path.join(__dirname, "../i18n/translations.csv"),
  "utf8",
)
  .split("\n")
  .slice(1)) {
  const [ns, key, koValue, value] = parse(line);
  if (ns && key && value !== undefined) en.set(`${ns}:${key}`, value.trim());
  if (ns && key && koValue !== undefined)
    ko.set(`${ns}:${key}`, koValue.trim());
}

/**
 * 화면 → 그 화면을 부르는 자리의 키. 메뉴(사이드바 · 폰 탭 바 · 전체 화면) · 설정 목록 · 화면 제목(폰 · 1280 ·
 * 문서 제목) · 하위 머리 경로 표(src/widgets/layout/model/sub-screen-head.ts) · 금액 가리기 카드 · 들어가는 줄.
 * ko 이름이 둘인 화면(카테고리 / 카테고리 관리 …)도 en 은 하나다.
 */
const SCREENS: Record<string, string[]> = {
  Home: ["layout:home"],
  Ledger: [
    "layout:expense",
    "more:item.expense",
    "expense:title",
    "settings:hideAmounts.page.ledger",
  ],
  Assets: ["layout:asset", "more:item.asset", "asset:assets"],
  Stats: ["layout:stats", "more:item.stats", "stats:page.title"],
  Budget: ["layout:budget", "more:item.budget", "budget:pageTitle"],
  Stocks: ["layout:stocks", "more:item.stocks", "stocks:nav.title"],
  "Portfolio breakdown": ["stocks:portfolio.title"],
  "Stock details": ["stocks:detail.sheetTitle", "layout:stockDetail"],
  "Asset details": ["asset:assetDetail.titleDefault", "layout:assetDetail"],
  Calendar: ["layout:calendar", "more:item.calendar"],
  "To-dos": [
    "layout:todoNav",
    "more:item.todo",
    "todo:pageTitle",
    "dashboard:todo.label",
  ],
  "Night sky": ["constellation:nightSky.title", "layout:nightSky"],
  "Observation report": ["constellation:report.title", "layout:forestReport"],
  Memos: ["layout:memo", "more:item.memo", "memo:title"],
  "Dutch pay": ["layout:dutchPay", "more:item.dutchPay", "dutchPay:title"],
  "Card benefits": [
    "layout:cardBenefit",
    "more:item.cardBenefit",
    "card:benefit.headerTitle",
  ],
  More: ["layout:all"],
  Search: ["layout:search"],
  Notifications: ["notification:title", "layout:notifications"],
  Settings: ["more:item.settings", "settings:page.title", "layout:settings"],
  Categories: [
    "more:item.categories",
    "settings:sections.categories.label",
    "expense:categories",
  ],
  "Accounts & cards": [
    "more:item.accounts",
    "settings:sections.accounts.label",
    "asset:manager.title",
    "settings:hideAmounts.card.asset.manage",
  ],
  "Budget settings": [
    "settings:sections.budget.label",
    "budget:manager.title",
    "settings:hideAmounts.card.budget.manage",
  ],
  "Saving goals": [
    "more:item.savingGoal",
    "settings:sections.goals.label",
    "asset:savingGoals",
  ],
  Recurring: ["more:item.recurring", "settings:sections.recurring.label"],
  Presets: [
    "more:item.presets",
    "settings:sections.presets.label",
    "expense:presets",
  ],
  "To-do tags": ["settings:sections.todoTags.label", "todo:tags.title"],
  "Memo tags": ["settings:sections.memoTags.label", "memo:tags.title"],
  "Calendar labels": [
    "settings:sections.calendarLabels.label",
    "calendar:labelsSection.title",
  ],
  Calendars: [
    "settings:sections.calendarShare.label",
    "calendar:shareSection.title",
    "calendar:manageShare",
  ],
  "Display settings": [
    "more:item.appearance",
    "settings:sections.appearance.label",
  ],
  "Notification settings": [
    "more:item.notifications",
    "settings:sections.notifications.label",
    "notification:prefs.title",
  ],
  "Damda chatbot": [
    "assistant:name",
    "settings:sections.assistant.label",
    "assistant:settings.section",
  ],
  "Data export": ["more:item.dataExport", "settings:sections.data.label"],
  Account: ["more:item.account", "settings:sections.account.label"],
  "Amount hiding": ["settings:hideAmounts.label"],
  "Signed-in devices": [
    "settings:account.devices.label",
    "settings:sections.devices.label",
  ],
  Subscription: ["subscription:title"],
  "Securities links": ["settings:account.securities.label"],
  "Privacy policy": ["settings:sections.privacy.label"],
  "User guide": ["settings:sections.guide.label"],
  "App download": ["more:item.appDownload"],
  "Fixed item cleanup": ["stats:fixed.bulk.title", "stats:fixed.manage"],
};

describe("같은 화면 = 같은 이름", () => {
  it.each(Object.entries(SCREENS))("%s", (name, keys) => {
    expect(Object.fromEntries(keys.map((k) => [k, en.get(k)]))).toEqual(
      Object.fromEntries(keys.map((k) => [k, name])),
    );
  });

  it("가계부 화면 이름은 Ledger — 메뉴 · 머리 제목 · 문서 제목(Expense 는 지출 뜻으로만)", () => {
    // 문서 제목은 "{layout 키} - 그루 담다" — 가계부 탭(/desk/expense)과 가계부 묶음 머리 제목이 쓰는 키
    expect(en.get(`layout:${documentTitleKey("/desk/expense")}`)).toBe(
      "Ledger",
    );
    expect(en.get(`layout:${screenTitleKey("/desk/asset")}`)).toBe("Ledger");
    expect(en.get("layout:expense")).toBe("Ledger");
    expect(en.get("more:item.expense")).toBe("Ledger");
    expect(en.get("export:import.toLedger")).toBe("Go to Ledger");
  });

  it("옛 이름 · 동사 꼴 이름이 어느 영어 값에도 없다", () => {
    const old =
      /Damda Chatbot|Dutch Pay|Manage (accounts & cards|categories|recurring|presets|budgets|subscription|& share)|Account & Card Management|Category Management|Recurring Management|Preset Management|Calendar Management|Organize fixed items/;
    const hits = [...en].filter(([, v]) => old.test(v)).map(([k, v]) => k + v);
    expect(hits).toEqual([]);
  });
});

/**
 * 낱말 철자는 하나 — 화면 이름이 "To-dos" 이니 단추 · 문장 안의 할 일도 to-do(문장 첫 낱말이면 To-do).
 * 하이픈 없는 todo · todos 는 영어 값 어디에도 없다. 키 이름 · 코드 식별자 · 주소(`/desk/todo`)는 값이 아니라 보지 않는다.
 */
describe("할 일은 to-do 한 철자", () => {
  const NO_HYPHEN = /\btodos?\b/i;

  it("영어 값에 하이픈 없는 todo 가 없다", () => {
    const hits = [...en]
      .filter(([, v]) => NO_HYPHEN.test(v))
      .map(([k, v]) => `${k}: ${v}`);
    expect(hits).toEqual([]);
  });

  it("검사기가 todo · Todos 를 잡고 to-do 는 넘긴다", () => {
    expect(NO_HYPHEN.test("Add todo")).toBe(true);
    expect(NO_HYPHEN.test("Todos done")).toBe(true);
    expect(NO_HYPHEN.test("Add to-do")).toBe(false);
    expect(NO_HYPHEN.test("To-dos")).toBe(false);
  });

  it("할 일을 tasks 로 부르지 않는다(화면 이름 To-dos)", () => {
    // 할 일이 아니라 일반 동사 · 명사로 task 를 쓰는 en 값은 키 단위로 여기 둔다(지금은 없음)
    const NOT_TODO = new Set<string>([]);
    const hits = [...en]
      .filter(([k, v]) => /\btasks?\b/i.test(v) && !NOT_TODO.has(k))
      .map(([k, v]) => `${k}: ${v}`);
    expect(hits).toEqual([]);
  });

  it("할 일 추가는 어디서나 같은 글", () => {
    expect(en.get("todo:newTodo")).toBe("Add to-do");
    expect(en.get("todo:addTodoLabel")).toBe("Add to-do");
  });
});

/**
 * 화면 글 범주 — 단추 · 탭 · 칩 · 목록 머리 · 칸 이름 · 화면 이름처럼 짧은 이름 글:
 * 6 낱말 이하이고 문장 부호(. ? ! … :)로 끝나지 않는 값. 문장(설명 · 안내 · 오류)은 빼고, 예시 자리 글
 * (`e.g. …`)과 줄바꿈이 든 견본 글(결제 문자 붙여넣기 예시)도 뺀다.
 * 그 안에서 " · " · " — " · " → " · " / " · 괄호 뒤는 새 덩어리라 첫 낱말이 다시 대문자일 수 있다.
 */
const PROPER_PHRASES = [
  "Toss Securities",
  "NAMUH Securities",
  "Google Sheets",
  "Microsoft Excel",
  "Anthropic Console",
  "Open API",
  "Money Manager",
  "Hong Kong",
  "Ho Chi Minh",
  "NYSE American",
];
/** 고유명사 — 서비스 · 기관 · 브랜드 · 요금제 · 나라 · 요일 · 키 이름. 약어(KRX · CSV · US …)는 모두 대문자라 따로 통과 */
const PROPER_WORDS = new Set([
  "Damda",
  "Toss",
  "Google",
  "Excel",
  "Anthropic",
  "Android",
  "Apple",
  "Pro",
  "Free",
  "Dutch",
  "Korean",
  "Japanese",
  "EasyBudget",
  "Monday",
  "Enter",
]);

/**
 * 문장 안 화면 이름은 메뉴에 보이는 그대로(첫 글자 대문자, 사용자 결정 A) — 가는 곳 · 여는 곳 · 설정 경로
 * ("Go to Accounts & cards" · "Couldn't open Stocks" · "in Settings")의 화면 이름은 덩어리로 지운 뒤 검사한다.
 */
const SCREEN_NAMES = Object.keys(SCREENS).sort((a, b) => b.length - a.length);
const SCREEN_REF = new RegExp(
  `\\b(Go to|Open|Couldn't open|in|under)\\s+(?:${SCREEN_NAMES.map((n) =>
    n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  ).join("|")})(?![A-Za-z])`,
  "g",
);

const titleCaseWords = (value: string): string[] => {
  let v = value
    .replace(/\{\{[^}]*\}\}/g, "x")
    .replace(/'[^']*'|"[^"]*"|“[^”]*”/g, "x")
    .replace(SCREEN_REF, "$1 x");
  for (const p of PROPER_PHRASES) v = v.split(p).join("x");
  const bad: string[] = [];
  for (const chunk of v.split(/(?:^|\s+)[·—→›/−-]\s+|[()]/)) {
    // "CSV/Excel" 는 낱말 둘 · "Pro-only" 는 앞 낱말만 본다
    const parts = chunk
      .trim()
      .split(/\s+/)
      .slice(1)
      .flatMap((w) => w.split("/"));
    for (const part of parts) {
      const w = part.replace(/^[^A-Za-z]+/, "").split("-")[0]!;
      if (!/^[A-Z]/.test(w)) continue;
      const letters = w.replace(/[^A-Za-z0-9&]/g, "");
      if (/^[A-Z0-9&]+s?$/.test(letters)) continue;
      if (PROPER_WORDS.has(letters)) continue;
      bad.push(w);
    }
  }
  return bad;
};

const isLabel = (v: string) =>
  v !== "" &&
  !v.includes("\n") &&
  !v.includes("\\n") &&
  !/^e\.g\./i.test(v) &&
  !/[.?!…:]$/.test(v) &&
  v.split(/\s+/).length <= 6;

/**
 * 쉼표로 칸을 이은 낭독 글 — 날짜 칸 + 개수 칸("Tue, Dec 15, No events"). 개수 칸은 앱 calEventTotalCount 와 같은 글
 * "No events · 1 event · N events" 라 칸마다 제 표기다(위 메타 줄 "{{date}} · Today" 와 같은 까닭, 디자인시스템 판정 2026-12-16).
 */
const COMMA_SLOT_KEYS = new Set<string>(["calendar:monthView.cellLabelEmpty"]);

describe("영어 화면 글은 문장 꼴(Sentence case)", () => {
  it("짧은 이름 글에 낱말마다 대문자가 없다(고유명사 · 약어만)", () => {
    const hits = [...en]
      .filter(([k]) => !COMMA_SLOT_KEYS.has(k))
      .filter(([, v]) => isLabel(v) && titleCaseWords(v).length > 0)
      .map(([k, v]) => `${k}: ${v}`);
    expect(hits).toEqual([]);
  });

  it("검사기가 Title Case 를 잡고 고유명사 · 덩어리 첫 낱말은 넘긴다", () => {
    expect(titleCaseWords("Budget Settings")).toEqual(["Settings"]);
    expect(titleCaseWords("Ask Damda Chatbot")).toEqual(["Chatbot"]);
    expect(titleCaseWords("Ask Damda chatbot")).toEqual([]);
    expect(titleCaseWords("Toss Securities")).toEqual([]);
    expect(titleCaseWords("KRX index")).toEqual([]);
    expect(titleCaseWords("Principal {{p}} · Interest {{i}}")).toEqual([]);
    expect(titleCaseWords("Go to Accounts & cards")).toEqual([]);
    expect(titleCaseWords("Couldn't open Stocks")).toEqual([]);
    expect(titleCaseWords("Go to Accounts & Cards")).toEqual([
      "Accounts",
      "Cards",
    ]);
  });
});

/**
 * 가운뎃점(·) 목록 — 첫 낱말만 대문자, 가운뎃점 뒤는 소문자("Goals · progress", groo-design Writing · 사용자 결정 B).
 * 가운뎃점 바로 뒤 낱말이 대문자로 시작해도 되는 것: 약어(CSV · KRW · US …, 모두 대문자) · 고유명사(위 PROPER_WORDS ·
 * PROPER_PHRASES 낱말 단위). {{자리}}는 보지 않는다.
 *
 * 메타 줄 — B 는 한 덩어리로 쓴 설명 · 안내 줄에만 적용한다. 다른 자리에서도 따로 쓰이는 이름표 · 값을 가운뎃점으로
 * 이어 붙인 줄은 칸마다 제 표기라(groo-design 스펙 #300 "이어 붙인 메타 줄은 칸마다 제 표기" — 규칙 ① 같은 이름은
 * 어디서나 같은 꼴 · ② 문장 꼴) 가운뎃점 뒤 각 칸의 첫 글자가 대문자다. 그 줄은 아래 키 목록으로 거꾸로 지킨다 —
 * 가운뎃점 뒤 칸이 소문자로 시작하면 실패한다. 괄호 안은 그 칸이 따로 쓰이는 이름표 · 까닭.
 * 대문자 경계 줄(이름표 + 값 칸 — "Split total {{sum}}" · "Save {{pct}}%")도 여기 둔다. 반대로 한 덩어리 목록인
 * "Order book · trades" · "Category · trends · compare" · "Upcoming payments · fixed expenses" 는 B(소문자)다.
 */
const META_LINE_KEYS = new Set<string>([
  "expense:addTx.interestSplit", // Principal {{p}} · Interest {{i}} — 이름표 + 값 칸(expense:addTx.interest "Interest")
  "expense:txDetail.refundDateToday", // {{date}} · Today — 날짜 칸 + 오늘 칸(date:today "Today")
  "expense:splitStep.amountHelp", // Other items {{rest}} · Total {{total}} — 이름표 + 값 칸 둘(expense:txDetail.splitSum)
  "expense:splitStep.reconcileBody", // Split total {{sum}} · New total {{total}} — {{diff}} — 이름표 + 값 칸 둘(경계 줄)
  "expense:addTx.splitMismatchBody", // New total {{total}} · Split total {{sum}} — {{diff}} — 위와 같은 두 칸, 순서만 반대(경계 줄)
  "settings:account.sub.proActiveBill", // Next billing {{date}} · On Pro — 상태 칸(settings:account.sub.proActive "On Pro")
  "settings:account.sub.proActiveUntil", // Access until {{date}} · On Pro — 상태 칸(settings:account.sub.proActive "On Pro")
  "subscription:broker.rowConnected", // Connected · Checked {{date}} — 상태 칸 + 확인 날짜 칸(subscription:broker.verifiedOn)
  "subscription:pricePerMonthNote", // ≈ {{price}}/mo · Save {{pct}}% — 월 환산 칸 + 절약 칸(경계 줄, 앱 subYearlyPerMonth 와 같은 꼴)
  "constellation:hero.guardInfo", // Guard {{count}} · High +3 · Medium +2 · Low +1 — 칸마다 우선순위 이름표(todo:prio.HIGH · MEDIUM · LOW)
  "asset:trade.heldSummary", // Holding {{qty}} · Avg. {{avg}} — 보유 수량 칸 + 평단가 칸(종목 코드 칸 뒤에 이어 붙는 보조 줄)
  "asset:holdings.linkedSub_one", // {{n}} share · Current price {{price}} linked — 수량 칸 + 현재가 칸(ko 짜임 "현재가 … 연동", 판정 2026-12-16)
  "asset:holdings.linkedSub_other", // {{n}} shares · Current price {{price}} linked — 위와 같은 두 칸
  "asset:holdings.linkedGoldSub", // {{n}} g · Current price {{price}}/g (linked) — 금 줄도 주식 줄과 같은 두 칸(판정 2026-12-18)
]);

/**
 * 메타 줄의 뒤 칸을 따로 든 키 — 코드가 앞 칸과 가운뎃점으로 이어 붙인다(글 자체엔 가운뎃점이 없어 위 목록에 둘 수 없다).
 * 이어 붙으면 가운뎃점 뒤 칸이라 첫 글자가 대문자다(스펙 #300). 앞 칸이 이미 든 값(개월 수 등)은 뒤 칸에서 다시 쓰지 않는다.
 */
const META_LINE_TAIL_KEYS: Record<string, string> = {
  // {{months}} months · About {{perMonth}} a month — TxStep2 가 addTx.installmentMonths 뒤에 붙인다(앱 txfInstallmentValue 와 같은 꼴)
  "expense:addTx.installmentHint": "{{months}}",
};

/** 가운뎃점 뒤 B(소문자)를 어긴 낱말 — 약어 · 고유명사는 넘긴다 */
const afterDotCaps = (value: string): string[] => {
  let v = value.replace(/\{\{[^}]*\}\}/g, "x");
  for (const p of PROPER_PHRASES) v = v.split(p).join("x");
  const bad: string[] = [];
  for (const m of v.matchAll(/·\s*(\S+)/g)) {
    const w = m[1]!.replace(/^[^A-Za-z]+/, "").split(/[-/]/)[0]!;
    if (!/^[A-Z]/.test(w)) continue;
    const letters = w.replace(/[^A-Za-z0-9&]/g, "");
    if (/^[A-Z0-9&]+s?$/.test(letters)) continue;
    if (PROPER_WORDS.has(letters)) continue;
    bad.push(w);
  }
  return bad;
};

/** 메타 줄에서 가운뎃점 뒤 칸이 대문자로 시작하지 않는 낱말 — {{자리}}로 시작하는 칸은 보지 않는다 */
const metaLineLower = (value: string): string[] => {
  const bad: string[] = [];
  for (const m of value.matchAll(/·\s*(\S+)/g)) {
    const w = m[1]!;
    if (w.startsWith("{{")) continue;
    if (!/^[A-Z]/.test(w)) bad.push(w);
  }
  return bad;
};

describe("가운뎃점 목록은 첫 낱말만 대문자", () => {
  it("영어 값의 가운뎃점 뒤에 대문자로 시작하는 낱말이 없다(약어 · 고유명사만 — 메타 줄 키는 아래에서 따로)", () => {
    const hits = [...en]
      .filter(([k, v]) => !META_LINE_KEYS.has(k) && afterDotCaps(v).length > 0)
      .map(([k, v]) => `${k}: ${v}`);
    expect(hits).toEqual([]);
  });

  it("메타 줄은 가운뎃점 뒤 각 칸의 첫 글자가 대문자다(스펙 #300 — 칸마다 제 표기)", () => {
    const hits = [...META_LINE_KEYS]
      .filter((k) => metaLineLower(en.get(k) ?? "").length > 0)
      .map((k) => `${k}: ${en.get(k)}`);
    expect(hits).toEqual([]);
  });

  it("메타 줄 뒤 칸 키는 있는 키이고 첫 글자가 대문자 · 앞 칸 값을 다시 쓰지 않는다", () => {
    const hits = Object.entries(META_LINE_TAIL_KEYS)
      .filter(([k, head]) => {
        const v = en.get(k) ?? "";
        return !/^[A-Z]/.test(v) || v.includes(head);
      })
      .map(([k]) => `${k}: ${en.get(k)}`);
    expect(hits).toEqual([]);
    expect(en.get("expense:addTx.installmentHint")).toBe(
      "About {{perMonth}} a\u00a0month",
    );
  });

  it("메타 줄 키는 모두 있는 키이고 가운뎃점이 든 값이다(지운 키가 남지 않는다)", () => {
    expect(
      [...META_LINE_KEYS].filter((k) => !(en.get(k) ?? "").includes("·")),
    ).toEqual([]);
  });

  it("메타 줄 대표 값 — 대문자로 되돌린 그대로", () => {
    expect(en.get("expense:txDetail.refundDateToday")).toBe(
      "{{date}}\u00a0· Today",
    );
    expect(en.get("settings:account.sub.proActiveBill")).toBe(
      "Next billing {{date}}\u00a0· On Pro",
    );
    expect(en.get("constellation:hero.guardInfo")).toBe(
      "Guard {{count}}\u00a0· High +3\u00a0· Medium +2\u00a0· Low +1",
    );
    expect(en.get("subscription:pricePerMonthNote")).toBe(
      "≈ {{price}}/mo\u00a0· Save {{pct}}%",
    );
  });

  it("한 덩어리 목록 줄은 B(소문자) 그대로", () => {
    expect(en.get("stocks:quotes.title")).toBe("Order book\u00a0· trades");
    expect(en.get("stats:page.subtitle")).toBe(
      "Category\u00a0· trends\u00a0· compare",
    );
    expect(en.get("asset:upcomingBills")).toBe(
      "Upcoming payments\u00a0· fixed expenses",
    );
  });

  it("계좌나 카드 하나를 고르는 칸의 이름은 or 로 잇는다 — 거래 추가 · 거르기 · 상세 · 반복 · 프리셋이 같은 이름(앱과 같다)", () => {
    for (const k of ["expense:accountCard", "expense:addTx.account"])
      expect(en.get(k), k).toBe("Account or card");
    for (const k of [
      "expense:addTx.noAccountOption",
      "expense:preset.noAccount",
    ])
      expect(en.get(k), k).toBe("No account or card");
  });

  it("검사기가 가운뎃점 뒤 대문자를 잡고 약어 · 고유명사는 넘긴다", () => {
    expect(afterDotCaps("Goals · Progress")).toEqual(["Progress"]);
    expect(afterDotCaps("{{date}} · Today")).toEqual(["Today"]);
    expect(afterDotCaps("Goals · progress")).toEqual([]);
    expect(afterDotCaps("CSV · Excel · JSON")).toEqual([]);
    expect(afterDotCaps("Excel · Google Sheets")).toEqual([]);
    expect(afterDotCaps("Domestic (KRX · NXT)")).toEqual([]);
    expect(afterDotCaps("Next billing {{date}} · on Pro")).toEqual([]);
    expect(metaLineLower("{{date}} · today")).toEqual(["today"]);
    expect(metaLineLower("Guard {{count}} · High +3 · medium +2")).toEqual([
      "medium",
    ]);
    expect(metaLineLower("Connected · Checked {{date}}")).toEqual([]);
  });

  it("원화 이름은 South Korean won", () => {
    expect(en.get("settings:currency.KRW")).toBe("South Korean won");
  });
});

/**
 * 화면 · 탭을 이름으로 부르는 자리 — "the {이름} screen" · "the {이름} tab" · "the {이름} page" · 이름표 꼴
 * "{이름} tab"(값 전체가 이름표 — 금액 가리기 카드)의 {이름}은 메뉴 · 화면 이름(위 SCREENS) 또는 실제 탭 이름표(`*:tab.*` 키 값)와
 * 글자 그대로 같다(사용자 결정 A — "the memo screen" 이 아니라 "the Memos screen").
 * 이름이 아니라 보통 낱말로 쓴 값("new tab" 처럼 새 탭 열기)은 키 단위로 NOT_NAME_REF 에 둔다.
 */
const TAB_LABELS = [...en]
  .filter(([k]) => /^[^:]+:tab\.(?!aria$)/.test(k))
  .map(([, v]) => v);
const KNOWN_NAMES = new Set([...Object.keys(SCREENS), ...TAB_LABELS]);
const NOT_NAME_REF = new Set<string>(["common:newTab"]);

const NAME_WORD = "[A-Za-z][\\w&'-]*";
const IN_SENTENCE = new RegExp(
  `\\bthe (${NAME_WORD}(?: (?:&|${NAME_WORD})){0,3}) (?:screen|tab|page)\\b`,
  "g",
);
const LABEL_FORM = /^(.+) tab$/;

/** 값 안에서 화면 · 탭 이름으로 부른 자리의 {이름}들 */
const nameRefs = (value: string): string[] => {
  const label = LABEL_FORM.exec(value);
  if (label && !/^the /i.test(value)) return [label[1]!];
  return [...value.matchAll(IN_SENTENCE)].map((m) => m[1]!);
};

describe("문장 · 이름표 안 화면 · 탭 이름은 메뉴 · 탭 이름표 그대로", () => {
  it("the {이름} screen · {이름} tab 의 {이름}이 메뉴 · 화면 · 탭 이름표에 있다", () => {
    const hits = [...en]
      .filter(([k]) => !NOT_NAME_REF.has(k))
      .flatMap(([k, v]) =>
        nameRefs(v)
          .filter((n) => !KNOWN_NAMES.has(n))
          .map((n) => `${k}: ${n} ← ${v}`),
      );
    expect(hits).toEqual([]);
  });

  it("금액 가리기 통계 카드는 통계 탭 이름표 + tab", () => {
    for (const tab of ["category", "trend", "compare", "fixed"]) {
      expect(en.get(`settings:hideAmounts.card.stats.${tab}`)).toBe(
        `${en.get(`stats:tab.${tab}`)} tab`,
      );
    }
  });

  it("검사기가 화면 · 탭 이름 자리를 찾는다", () => {
    expect(nameRefs("They are used to filter the memo screen.")).toEqual([
      "memo",
    ]);
    expect(nameRefs("counts on the to-do screen. If you")).toEqual(["to-do"]);
    expect(nameRefs("subscribe and the Stocks tab opens")).toEqual(["Stocks"]);
    expect(nameRefs("Trend tab")).toEqual(["Trend"]);
    expect(nameRefs("Fixed vs. variable tab")).toEqual(["Fixed vs. variable"]);
    expect(
      nameRefs("Couldn't confirm the cancellation. Please refresh the page."),
    ).toEqual([]);
    expect(nameRefs("Next page")).toEqual([]);
    expect(nameRefs("Hides amounts on every screen.")).toEqual([]);
    expect(KNOWN_NAMES.has("Memos")).toBe(true);
    expect(KNOWN_NAMES.has("To-dos")).toBe(true);
    expect(KNOWN_NAMES.has("Trends")).toBe(true);
  });
});

/**
 * 통계 탭 이름표 — 한 가지는 웹 · 앱 어디서나 한 이름(groo-design 판정). 웹 탭 이름표가 기준이다.
 * 앱 시험(groo-damda-app test/l10n/en_screen_names_test.dart 의 _statsTabLabels)도 이 목록을 글자 그대로 두고
 * 앱 탭 이름표를 맞춰 본다 — 양쪽이 같은 목록을 본다. 한쪽을 바꾸면 다른 쪽 목록도 함께 바꾼다.
 */
const STATS_TAB_LABELS = [
  "Category",
  "Trends",
  "Compare",
  "Fixed vs. variable",
];

describe("통계 탭 이름표는 웹 · 앱 한 목록", () => {
  it("웹 통계 탭 이름표가 공유 목록과 같다", () => {
    expect(
      ["category", "trend", "compare", "fixed"].map((t) =>
        en.get(`stats:tab.${t}`),
      ),
    ).toEqual(STATS_TAB_LABELS);
  });
});

/**
 * 금액 가리기에서 화면을 고르는 줄(페이지 칸 · 화면 한 장을 통째로 가리는 카드)은 그 화면 이름표와 같은 글자다
 * ("Asset detail" 이 아니라 화면 제목 그대로 "Asset details"). 금액 가리기 키 → 그 화면 이름표 키.
 * 한 화면의 일부만 가리는 카드(Net worth · Holdings …)와 화면 이름이 하나로 정해지지 않은 줄(거래 상세 — 화면 제목이
 * Income/Expense/Transfer details 로 갈림, 검색 결과 — 화면 Search 의 결과 목록)은 여기 두지 않는다.
 */
const HIDE_SCREEN_ROWS: Record<string, string> = {
  "settings:hideAmounts.page.home": "layout:home",
  "settings:hideAmounts.page.asset": "layout:asset",
  "settings:hideAmounts.page.ledger": "layout:expense",
  "settings:hideAmounts.page.stats": "layout:stats",
  "settings:hideAmounts.page.budget": "layout:budget",
  "settings:hideAmounts.page.stocks": "layout:stocks",
  "settings:hideAmounts.page.dutchpay": "layout:dutchPay",
  "settings:hideAmounts.card.asset.detail": "layout:assetDetail",
  "settings:hideAmounts.card.asset.manage": "asset:manager.title",
  "settings:hideAmounts.card.budget.manage": "budget:manager.title",
  "settings:hideAmounts.card.stocks.detail": "layout:stockDetail",
  "settings:hideAmounts.card.etc.recurring": "more:item.recurring",
  "settings:hideAmounts.card.etc.preset": "more:item.presets",
};

describe("금액 가리기 화면 줄은 화면 이름표 그대로", () => {
  it.each(Object.entries(HIDE_SCREEN_ROWS))("%s = %s", (row, screen) => {
    expect(en.get(screen)).toBeTruthy();
    expect(en.get(row)).toBe(en.get(screen));
  });
});

// 금액 가리기 카드 줄 중 "…detail(s)" 로 끝나는 줄은 다른 상세 화면 줄(Asset details · Stock details)과
// 같은 꼴 "details" — 한 낱말은 한 꼴(groo-design 판정). 단수 "detail" 0.
describe("금액 가리기 상세 줄은 details 꼴", () => {
  const rows = [...en.entries()].filter(
    ([k, v]) =>
      k.startsWith("settings:hideAmounts.card.") && /\bdetails?$/i.test(v),
  );
  it("상세 줄이 있다", () => {
    expect(rows.length).toBeGreaterThan(0);
  });
  it.each(rows)("%s = %s", (_key, value) => {
    expect(value).toMatch(/\bdetails$/i);
  });
});

/**
 * 줄임말 마침표 — groo-design Writing(사용자 결정 "찍음"). 낱말을 줄인 줄임말은 마침표를 찍는다
 * (Avg. · vs. · approx. · est. · Min. · Max. · etc. · e.g. · i.e.). 숫자 뒤 단위 기호는 마침표 없이 그대로 —
 * "3 min ago" · "5 hr ago" · "≈ {{price}}/mo" · "1.2K" · "3M". min 은 숫자 · {{자리}} 바로 뒤면 시간 단위(분)라 넘기고,
 * 그 밖의 min 은 최소(minimum) 줄임말이라 잡는다. 고유명사 · 약어(CSV · KRW · PIN …)는 목록에 없어 보지 않는다.
 * 앱 시험(groo-damda-app test/l10n/en_screen_names_test.dart 의 _abbreviations)도 이 목록을 글자 그대로 둔다 —
 * 웹 · 앱 같은 목록. 한쪽을 바꾸면 다른 쪽 목록도 함께 바꾼다.
 */
const ABBREVIATIONS = [
  "avg",
  "vs",
  "approx",
  "est",
  "min",
  "max",
  "etc",
  "e.g",
  "i.e",
];
/** 숫자 바로 뒤에 오면 단위 기호로 읽는 줄임말(3 min = 3분) */
const UNIT_AFTER_NUMBER = new Set(["min"]);
/** 화면 글이 아니라 검색에 쓰는 낱말 묶음(아이콘 찾기 별칭 — 사용자가 치는 그대로 "etc" 로 맞춘다) */
const NOT_DISPLAY_TEXT = new Set(["ds:categoryIcons.aliases.ellipsis"]);

const ABBREV_RE = new RegExp(
  `\\b(${ABBREVIATIONS.map((a) => a.replace(".", "\\.")).join("|")})\\b(?!\\.)`,
  "gi",
);

/** 값 안에서 마침표 없이 쓴 줄임말 — {{자리}}는 숫자(0)로 본다 */
const missingAbbrevPeriods = (value: string): string[] => {
  const v = value.replace(/\{\{[^}]*\}\}/g, "0");
  const bad: string[] = [];
  for (const m of v.matchAll(ABBREV_RE)) {
    const before = v.slice(0, m.index);
    if (UNIT_AFTER_NUMBER.has(m[1]!.toLowerCase()) && /\d\s*$/.test(before))
      continue;
    bad.push(m[1]!);
  }
  return bad;
};

describe("줄임말은 마침표(단위 기호는 그대로)", () => {
  it("영어 값에 마침표 없는 줄임말이 없다", () => {
    const hits = [...en]
      .filter(
        ([k, v]) =>
          !NOT_DISPLAY_TEXT.has(k) && missingAbbrevPeriods(v).length > 0,
      )
      .map(([k, v]) => `${k}: ${v}`);
    expect(hits).toEqual([]);
  });

  it("검사기가 마침표 없는 줄임말을 잡고 단위 기호 · 마침표 찍은 줄임말은 넘긴다", () => {
    expect(missingAbbrevPeriods("Avg income")).toEqual(["Avg"]);
    expect(missingAbbrevPeriods("vs limit")).toEqual(["vs"]);
    expect(missingAbbrevPeriods("Spending vs limit %")).toEqual(["vs"]);
    expect(missingAbbrevPeriods("Holding {{qty}} · avg {{avg}}")).toEqual([
      "avg",
    ]);
    expect(missingAbbrevPeriods("Min amount")).toEqual(["Min"]);
    expect(missingAbbrevPeriods("Max")).toEqual(["Max"]);
    expect(missingAbbrevPeriods("approx 3 days, est cost")).toEqual([
      "approx",
      "est",
    ]);
    expect(missingAbbrevPeriods("e.g Lunch")).toEqual(["e.g"]);
    expect(missingAbbrevPeriods("Avg. income")).toEqual([]);
    expect(missingAbbrevPeriods("vs. {{prev}}")).toEqual([]);
    expect(missingAbbrevPeriods("Min. amount")).toEqual([]);
    expect(missingAbbrevPeriods("e.g. Lunch")).toEqual([]);
    // 단위 기호 — 숫자 · {{자리}} 뒤 min · hr · /mo · K · M 은 그대로
    expect(missingAbbrevPeriods("3 min ago")).toEqual([]);
    expect(missingAbbrevPeriods("{{count}} min ago")).toEqual([]);
    expect(missingAbbrevPeriods("5 hr ago")).toEqual([]);
    expect(missingAbbrevPeriods("≈ ₩2,500/mo")).toEqual([]);
    expect(missingAbbrevPeriods("≈ {{price}}/mo · Save {{pct}}%")).toEqual([]);
    expect(missingAbbrevPeriods("₩1.2K · ₩3M")).toEqual([]);
    // {{min}} · {{max}} 자리는 줄임말이 아니다
    expect(missingAbbrevPeriods("Set it between {{min}} and {{max}}")).toEqual(
      [],
    );
  });

  it("줄임말 대표 값 — 마침표 찍은 그대로", () => {
    expect(en.get("stats:trend.avgIncome")).toBe("Avg. income");
    expect(en.get("budget:vsLimit")).toBe("vs. limit");
    expect(en.get("budget:vsLimitSpending")).toBe("Spending vs. limit %");
    expect(en.get("asset:vsLastMonth")).toBe("vs. last month");
    expect(en.get("asset:holdings.avgPriceInline")).toBe("Avg. {{avg}}");
    expect(en.get("asset:trade.heldSummary")).toBe(
      "Holding {{qtyUnit}}\u00a0· Avg. {{avg}}",
    );
    expect(en.get("date:minutesAgo")).toBe("{{count}}\u00a0min ago");
  });
});

/**
 * 쓰지 않는 줄임말 — groo-design Writing(스펙: 줄임말을 쓰지 않음). 마침표를 찍어도 안 되고 낱말을 다 쓴다
 * (qty → quantity). 앱 시험(groo-damda-app test/l10n/en_screen_names_test.dart 의 _unusedAbbreviations)도 이 목록을
 * 글자 그대로 둔다 — 한쪽을 바꾸면 다른 쪽도 함께 바꾼다. 날짜 꼴(요일 Mon · Mo, 달 Jun 2026 · Sep 30)과
 * 단위(/ mo · / yr · {{months}}-mo)는 줄임말 검사 대상이 아니다 — 두 검사기 모두 넘긴다.
 */
const UNUSED_ABBREVIATIONS = ["qty"];

const UNUSED_ABBREV_RE = new RegExp(
  `\\b(${UNUSED_ABBREVIATIONS.join("|")})\\b`,
  "gi",
);

/** 값 안에서 쓴, 쓰지 않는 줄임말 — {{자리}} 이름({{qty}})은 화면 글이 아니라 보지 않는다 */
const unusedAbbrevs = (value: string): string[] =>
  [...value.replace(/\{\{[^}]*\}\}/g, "0").matchAll(UNUSED_ABBREV_RE)].map(
    (m) => m[1]!,
  );

describe("쓰지 않는 줄임말은 낱말을 다 쓴다", () => {
  it("영어 값에 qty 가 없다", () => {
    const hits = [...en]
      .filter(([, v]) => unusedAbbrevs(v).length > 0)
      .map(([k, v]) => `${k}: ${v}`);
    expect(hits).toEqual([]);
  });

  it("검사기가 qty 를 잡고 자리 이름 · quantity 는 넘긴다", () => {
    expect(unusedAbbrevs("Price {{price}} × qty")).toEqual(["qty"]);
    expect(unusedAbbrevs("Price {{price}} × qty.")).toEqual(["qty"]);
    expect(unusedAbbrevs("Qty")).toEqual(["Qty"]);
    expect(unusedAbbrevs("Live price × quantity")).toEqual([]);
    expect(unusedAbbrevs("Holding {{qty}} · Avg. {{avg}}")).toEqual([]);
  });

  it("날짜 꼴 · 단위는 두 검사기 모두 넘긴다", () => {
    for (const v of [
      "Mon",
      "Mo",
      "Mon · Tue · Sun",
      "Jun 2026",
      "Sep 30",
      "₩9,900 / mo",
      "₩99,000 / yr",
      "{{months}}-mo",
    ]) {
      expect(missingAbbrevPeriods(v), v).toEqual([]);
      expect(unusedAbbrevs(v), v).toEqual([]);
    }
  });

  it("연동 종목 편집 보조 줄 — quantity 를 다 쓴 그대로 · 현재가는 Current price", () => {
    expect(en.get("asset:holdings.editLinkedSub")).toBe(
      "Current price × quantity",
    );
  });
});

/**
 * 수량 단위 줄임말 — 주식 수량 "20sh" · "5sh" 는 줄임말이다(스펙은 줄임말을 쓰지 않고, sh 는 단위 기호 min · hr · K 에도 들지 않는다).
 * "20 shares" · "1 share" 로 다 쓴다. 단위 값은 숫자 뒤에 붙는 글이라 값 "sh" 하나만 있어도 잡는다 — 숫자 · 띄어쓰기 · 자리({{n}}) 뒤나
 * 값 맨 앞의 "sh" 낱말만 보고, 낱말 속 "sh"(Cash · Refresh · Fish)는 넘긴다. 앱 시험(groo-damda-app test/l10n/en_screen_names_test.dart
 * 의 _qtyUnitAbbreviations)도 같은 목록 · 같은 꼴이다.
 */
const QTY_UNIT_ABBREVIATIONS = ["sh"];

const QTY_UNIT_ABBREV_RE = new RegExp(
  `(?<![A-Za-z])(${QTY_UNIT_ABBREVIATIONS.join("|")})\\b`,
  "gi",
);

/** 값 안에서 쓴 수량 단위 줄임말 — {{자리}} 는 숫자 0 으로 보고 잰다("{{n}}sh" → "0sh") */
const qtyUnitAbbrevs = (value: string): string[] =>
  [...value.replace(/\{\{[^}]*\}\}/g, "0").matchAll(QTY_UNIT_ABBREV_RE)].map(
    (m) => m[1]!,
  );

describe("수량 단위는 줄이지 않는다 — 20 shares", () => {
  it("영어 값에 수량 줄임말 sh 가 없다", () => {
    const hits = [...en]
      .filter(([, v]) => qtyUnitAbbrevs(v).length > 0)
      .map(([k, v]) => `${k}: ${v}`);
    expect(hits).toEqual([]);
  });

  it("검사기가 숫자 뒤 · 홀로 선 sh 를 잡고 낱말 속 sh 는 넘긴다", () => {
    expect(qtyUnitAbbrevs("sh")).toEqual(["sh"]);
    expect(qtyUnitAbbrevs("20sh")).toEqual(["sh"]);
    expect(qtyUnitAbbrevs("{{n}}sh")).toEqual(["sh"]);
    expect(qtyUnitAbbrevs("{{n}} sh · live at {{price}}")).toEqual(["sh"]);
    for (const v of [
      "Cash",
      "Brokerage cash",
      "Refresh",
      "Fish",
      "Push notifications",
      "{{n}} shares",
      "1 share",
      "Shares",
    ])
      expect(qtyUnitAbbrevs(v), v).toEqual([]);
  });

  it("주식 수량은 수에 맞춰 다 쓴다 — 1 share · 20 shares", () => {
    expect(en.get("asset:holdings.sharesQty_one")).toBe("{{n}}\u00a0share");
    expect(en.get("asset:holdings.sharesQty_other")).toBe("{{n}}\u00a0shares");
    expect(en.get("asset:holdings.unitShares")).toBe("shares");
  });
});

/**
 * 매매 시트 종목 줄 "Holding {수량} · Avg. {평단가}" — en 수량은 단위까지(holdingQtyText — "1 share" · "0.5 units" · "3.75 g").
 * 앱 시험(_tradeHeldSummary)도 같은 꼴을 자리 이름만 앱 관례({qtyUnit} · {avg})로 둔다. ko 는 수만("보유 1 · 평단가 …").
 */
const TRADE_HELD_SUMMARY = "Holding {{qtyUnit}}\u00a0· Avg. {{avg}}";

describe("매매 시트 보유 수량은 웹 · 앱 같은 꼴", () => {
  it("매매 시트 보유 수량은 단위까지 — Holding 1 share", () => {
    expect(en.get("asset:trade.heldSummary")).toBe(TRADE_HELD_SUMMARY);
  });
});

/**
 * 더치페이 비율 칸 이름 — 칸에는 숫자만 두고 단위를 붙이지 않는다(사용자 결정 2026-12-16 — en "shares" 가 칸 폭 96 을 넘어 수가
 * 잘렸다). 칸이 무엇인지는 칸 이름이 알린다. 앱 시험(groo-damda-app test/l10n/en_screen_names_test.dart 의 _dutchRatioLabel)도
 * 이 값을 자리 이름만 앱 관례({name})로 바꿔 글자 그대로 둔다 — 웹 `fromTx.ratioLabel`, 앱 `dutchRatioLabel`. 한쪽을 바꾸면
 * 다른 쪽도 함께 바꾼다.
 */
const DUTCH_RATIO_LABEL = { ko: "{{name}} 몫", en: "{{name}}'s share" };

describe("더치페이 비율 칸 이름은 웹 · 앱 같은 꼴", () => {
  it("칸 이름은 하나 — {이름} 몫 · {name}'s share", () => {
    expect(en.get("dutchPay:fromTx.ratioLabel")).toBe(DUTCH_RATIO_LABEL.en);
  });

  it("칸 뒤 단위 글(값이 소문자 share · shares 하나뿐인 키 — 목록 머리 Shares 는 이름)이 없다 — 칸에는 숫자만", () => {
    const unitKeys = [...en]
      .filter(([k, v]) => k.startsWith("dutchPay:") && /^shares?$/.test(v))
      .map(([k]) => k);
    expect(unitKeys).toEqual([]);
  });
});

/**
 * 통계 비교의 요일 문장 — 웹 · 앱 같은 꼴(groo-design 규칙 ①). 앱 값(groo-damda-app lib/l10n/app_en.arb 의
 * statsWeekdayInsightDown/Up/Same, 앱 시험 _weekdayInsight)을 자리 이름만 웹 관례({{dow}} · {{amt}} · {{prev}})로 바꿔
 * 고정 목록으로 둔다 — 한쪽을 바꾸면 다른 쪽도 함께 바꾼다.
 */
const WEEKDAY_INSIGHT: Record<string, string> = {
  "stats:compare.weekdayInsightDown":
    "{{dow}} spending dropped by {{amt}} vs. {{prev}}.",
  "stats:compare.weekdayInsightUp":
    "{{dow}} spending rose by {{amt}} vs. {{prev}}.",
  "stats:compare.weekdayInsightSame": "Similar to {{prev}}.",
};

describe("통계 비교 요일 문장은 웹 · 앱 같은 꼴", () => {
  it.each(Object.entries(WEEKDAY_INSIGHT))("%s = %s", (key, value) => {
    expect(en.get(key)).toBe(value);
  });
});

/**
 * 통계 비교 카테고리 증감 머리 — 제목 · 정렬 칩 이름(groo-design 규칙 ① 같은 것은 웹 · 앱 · 자리마다 같은 이름).
 * 제목은 같은 묶음 제목 꼴 "~ by category", 정렬 칩은 다른 정렬 칩처럼 짧은 단수 꼴.
 * 앱 시험(groo-damda-app test/l10n/en_screen_names_test.dart 의 _categoryDeltaHead)도 이 목록을 글자 그대로 둔다 —
 * 웹 · 앱 같은 목록. 한쪽을 바꾸면 다른 쪽 목록도 함께 바꾼다.
 */
const CATEGORY_DELTA_HEAD = ["Change by category", "Largest change"];

describe("통계 비교 카테고리 증감 머리는 웹 · 앱 한 목록", () => {
  it("제목 · 정렬 칩이 공유 목록과 같다", () => {
    expect([
      en.get("stats:compare.categoryDeltaTitle"),
      en.get("stats:compare.categoryDeltaSort"),
    ]).toEqual(CATEGORY_DELTA_HEAD);
  });
});

/**
 * 지난달 대비 — 웹 홈 순자산 카드 · 웹 자산 화면 · 앱 같은 자리(groo-design 규칙 ① 같은 것은 웹 · 앱 · 자리마다 같은 글,
 * 줄임말 마침표). more/less 없는 "than last month" 는 영어 문장이 되지 않는다.
 * 앱 시험(groo-damda-app test/l10n/en_screen_names_test.dart 의 _vsLastMonth)도 이 값을 글자 그대로 둔다 —
 * 웹 · 앱 같은 값. 한쪽을 바꾸면 다른 쪽도 함께 바꾼다.
 */
const VS_LAST_MONTH = "vs. last month";

describe("지난달 대비는 웹 · 앱 같은 글", () => {
  it.each(["dashboard:lastMonthThan", "asset:vsLastMonth"])(
    "%s = vs. last month",
    (key) => {
      expect(en.get(key)).toBe(VS_LAST_MONTH);
    },
  );

  // 홈 순자산 카드는 dashboard:lastMonthThan 을 쓴다 — 같은 이름의 dashboard:vsLastMonth 는 쓰는 곳이 없어 지웠다
  // (디자인시스템 판정 2026-12-15). asset:vsLastMonth 는 자산 화면(asset-parts, useTranslation("asset"))이 쓴다.
  it("안 쓰는 dashboard:vsLastMonth 는 없다", () => {
    expect(en.has("dashboard:vsLastMonth")).toBe(false);
  });
});

/**
 * 순자산의 영어 이름은 net worth 하나 — 이름표 · 줄 첫머리는 "Net worth", 문장 가운데는 "net worth".
 * 앱 시험(groo-damda-app test/l10n/en_screen_names_test.dart 의 순자산 검사)도 같은 검사를 한다.
 */
describe("순자산은 net worth 한 이름", () => {
  it("영어 값에 net assets 가 없다", () => {
    const bad = [...en].filter(([, v]) => /net\s+assets?\b/i.test(v));
    expect(bad).toEqual([]);
  });

  it("순자산 대표 값 — 홈 카드 이름 · 불러오기 실패 글", () => {
    expect(en.get("dashboard:asset.netAsset")).toBe("Net worth");
    expect(en.get("dashboard:loadFailed.netWorth")).toBe(
      "Couldn't load net worth",
    );
  });
});

/**
 * 숫자와 낱말 단위는 한 덩어리 — 영어 "20 shares" · "3 months" · "5 people" 의 띄어쓰기는 U+00A0(끊기지 않는 띄어쓰기)다
 * (디자인시스템 판정 2026-12-15). 값 하나(수 + 단위)가 "20" / "shares" 로 두 줄에 갈리지 않는다 — 폰 375 에서 넘치는 줄은
 * "Samsung Electronics" / "20 shares" 로 꺾인다. 문장 속("deleted 90 days after …")도 숫자와 단위 사이만 묶는다.
 * 기호 단위(₩ · $ · %)는 원래 붙여 쓴다. CSV 에서 U+00A0 은 눈에 안 보이므로 이 검사가 지킨다.
 *
 * 낱말 단위 목록 · 숫자 아닌 자리 목록은 앱 시험(groo-damda-app test/l10n/en_screen_names_test.dart 의 _numberUnits ·
 * _nonNumericSlots)과 글자 그대로 같은 목록이다 — 한쪽을 바꾸면 다른 쪽도 함께 바꾼다.
 */
const NUMBER_UNITS = [
  "AM",
  "GB",
  "KB",
  "MB",
  "PM",
  "accounts?",
  "benefits?",
  "budgets?",
  "calendars?",
  "cards?",
  "category",
  "categories",
  "characters?",
  "days?",
  "digits?",
  "events?",
  "failures?",
  "files?",
  "g",
  "holdings?",
  "hours?",
  "hr",
  "items?",
  "members?",
  "memos?",
  "merchants?",
  "messages?",
  "min",
  "minutes?",
  "months?",
  "participants?",
  "people",
  "periods?",
  "person",
  "photos?",
  "presets?",
  "questions?",
  "results?",
  "rows?",
  "sec",
  "settlements?",
  "shares?",
  "stars?",
  "stocks?",
  "times?",
  "tokens?",
  "transactions?",
  "units?",
  "uses?",
  "weeks?",
  "years?",
  // 하이픈 낱말("to-do" · "to-dos")도 낱말 단위 — 낱말 목록의 한 낱말로는 하이픈 뒤까지 잡지 못해 따로 둔다
  "[a-z]+(?:-[a-z]+)+",
];

/** 숫자가 아닌 자리 — "{{name}} budget" · "{{monthName}} charges" 는 수와 단위가 아니다 */
const NON_NUMERIC_SLOTS = ["name", "monthName"];

const UNIT_ALT = NUMBER_UNITS.join("|");

/** 값 안에서 "숫자(또는 숫자 자리) + 띄어쓰기 + 낱말 단위" 가 U+0020 으로 띄어진 자리 */
const spacedNumberUnits = (value: string): string[] =>
  [
    ...value.matchAll(
      new RegExp(`(\\{\\{(\\w+)\\}\\}|\\d) (${UNIT_ALT})(?![\\w{])`, "g"),
    ),
  ]
    .filter((m) => !NON_NUMERIC_SLOTS.includes(m[2] ?? ""))
    .map((m) => m[0]);

/** 값 안에서 숫자(또는 숫자 자리) 바로 뒤에 띄어쓰기 없이 붙은 낱말 단위("0.5units") */
const gluedNumberUnits = (value: string): string[] =>
  [
    ...value.matchAll(
      new RegExp(`(\\{\\{(\\w+)\\}\\}|\\d)(${UNIT_ALT})(?![\\w{])`, "g"),
    ),
  ]
    .filter((m) => !NON_NUMERIC_SLOTS.includes(m[2] ?? ""))
    .map((m) => m[0]);

describe("숫자와 낱말 단위는 끊기지 않는 띄어쓰기(U+00A0)로 묶는다", () => {
  it("영어 값에 숫자 + U+0020 + 낱말 단위가 없다", () => {
    const hits = [...en]
      .filter(([, v]) => spacedNumberUnits(v).length > 0)
      .map(([k, v]) => `${k}: ${spacedNumberUnits(v).join(" | ")} ← ${v}`);
    expect(hits).toEqual([]);
  });

  it("영어 값에 숫자 바로 뒤에 붙은 낱말 단위가 없다(0.5units 금지)", () => {
    const hits = [...en]
      .filter(([, v]) => gluedNumberUnits(v).length > 0)
      .map(([k, v]) => `${k}: ${v}`);
    expect(hits).toEqual([]);
  });

  it("검사기가 U+0020 · 붙은 꼴을 잡고 U+00A0 · 숫자 아닌 자리 · 낱말 속은 넘긴다", () => {
    expect(spacedNumberUnits("{{n}} shares")).toEqual(["{{n}} shares"]);
    expect(spacedNumberUnits("Last 3 months")).toEqual(["3 months"]);
    expect(spacedNumberUnits("deleted 90 days after")).toEqual(["0 days"]);
    expect(spacedNumberUnits("Every Monday at 9 AM")).toEqual(["9 AM"]);
    expect(spacedNumberUnits("{{countText}} g")).toEqual(["{{countText}} g"]);
    expect(spacedNumberUnits("{{count}} to-dos")).toEqual(["{{count}} to-dos"]);
    expect(spacedNumberUnits("Used by 1 to-do")).toEqual(["1 to-do"]);
    expect(spacedNumberUnits("{{n}}\u00a0to-dos")).toEqual([]);
    for (const v of [
      "{{n}}\u00a0shares",
      "Last 3\u00a0months",
      "{{name}} budget",
      "{{monthName}} charges",
      "{{count}} more",
      "On the 1st of each month",
      "5 wrong tries",
      "Get 2 gifts",
    ])
      expect(spacedNumberUnits(v), v).toEqual([]);
    expect(gluedNumberUnits("0.5units")).toEqual(["5units"]);
    expect(gluedNumberUnits("{{n}}units")).toEqual(["{{n}}units"]);
    expect(gluedNumberUnits("{{n}}\u00a0units")).toEqual([]);
    expect(gluedNumberUnits("1st")).toEqual([]);
    // g 는 한 글자라 숫자(자리) 바로 뒤 · 낱말 끝일 때만 잡는다 — "3.75g" 는 잡고 "2 gifts" · "4G" · "5 GB" · "{{n}}\u00a0g" 는 넘긴다
    expect(gluedNumberUnits("3.75g")).toEqual(["5g"]);
    // 파일 크기 기호 KB · MB · GB 도 숫자와 띄운다 — "10MB" · "10 MB"(U+0020) 는 잡고 "10\u00a0MB" 는 넘긴다
    expect(gluedNumberUnits("Up to 10MB.")).toEqual(["0MB"]);
    expect(spacedNumberUnits("5 GB")).toEqual(["5 GB"]);
    expect(spacedNumberUnits("Up to 10\u00a0MB.")).toEqual([]);
    expect(gluedNumberUnits("84\u00a0KB")).toEqual([]);
    expect(gluedNumberUnits("{{n}}g · live")).toEqual(["{{n}}g"]);
    expect(spacedNumberUnits("{{n}} g · live")).toEqual(["{{n}} g"]);
    for (const v of ["{{n}}\u00a0g", "Get 2 gifts", "4G", "3 groups", "1go"]) {
      expect(gluedNumberUnits(v), v).toEqual([]);
      expect(spacedNumberUnits(v), v).toEqual([]);
    }
  });

  it("코인 수량은 수에 맞춰 낱말을 다 쓰고 띄운다 — 1 unit · 0.5 units", () => {
    expect(en.get("asset:holdings.unitsQty_one")).toBe("{{n}}\u00a0unit");
    expect(en.get("asset:holdings.unitsQty_other")).toBe("{{n}}\u00a0units");
    expect(en.get("asset:holdings.unitCount")).toBe("units");
    // 금 수량은 g 기호를 숫자와 띄운다 — "3.75 g"(연동 금 줄 linkedGoldSub 와 같은 꼴)
    expect(en.get("asset:holdings.gramsQty")).toBe("{{n}}\u00a0g");
  });

  it("불러오기 파일 크기 한도는 10 MB — ko 는 10MB 그대로", () => {
    expect(en.get("export:import.uploadDesc")).toBe(
      "Upload a CSV or Excel (.xlsx, .xls) file. Up to 10\u00a0MB.",
    );
    expect(en.get("export:import.errorSize")).toBe(
      "Files up to 10\u00a0MB can be uploaded.",
    );
    expect(ko.get("export:import.uploadDesc")).toContain("최대 10MB.");
    expect(ko.get("export:import.errorSize")).toBe(
      "파일은 10MB까지 올릴 수 있어요.",
    );
  });
});

/*
 * 기간 단위 구 — "About ₩1,666 a month" · "₩3,000 a day" 의 "a month" · "a day" 는 "/mo" 와 같은 기간 단위다(디자인시스템 판정
 * 2026-12-15). 숫자 · 단위 묶기와 같은 갈래라 "a" 와 기간 낱말 사이를 U+00A0 으로 묶는다 — 꺾이면 "About ₩1,666" / "a month"
 * 처럼 금액 뒤에서 넘어가고 "About ₩1,666 a" / "month" 가 되지 않는다. 금액과 "a" 사이(U+0020)는 그대로 끊을 자리다.
 * 수(숫자 · 숫자 자리 · 그 자리를 감싼 태그 끝 `</b>`) 바로 뒤에 오는 "a · an · per + 기간 낱말" 만 본다 — "tap a day"(날 하나를
 * 누르기) · "Day 5 each month"(날짜)는 기간 단위가 아니다.
 *
 * 관사 목록 · 기간 낱말 목록은 앱 시험(groo-damda-app test/l10n/en_screen_names_test.dart 의 _periodRateArticles ·
 * _periodRateWords)과 글자 그대로 같은 목록이다 — 한쪽을 바꾸면 다른 쪽도 함께 바꾼다.
 */
const PERIOD_RATE_ARTICLES = ["a", "an", "per"];
const PERIOD_RATE_WORDS = [
  "second",
  "minute",
  "hour",
  "day",
  "week",
  "month",
  "quarter",
  "year",
];

/** 값 안에서 "수 + 띄어쓰기 + a/an/per + U+0020 + 기간 낱말" — 관사와 기간 낱말 사이가 끊을 자리로 남은 곳 */
const spacedPeriodRates = (value: string): string[] =>
  [
    ...value.matchAll(
      new RegExp(
        `(?:\\{\\{\\w+\\}\\}|\\d)(?:</\\w+>)?[ \\u00a0](?:${PERIOD_RATE_ARTICLES.join("|")}) (?:${PERIOD_RATE_WORDS.join("|")})(?![\\w{])`,
        "g",
      ),
    ),
  ].map((m) => m[0]);

describe("기간 단위 구(a month · a day · per year)는 U+00A0 으로 묶는다", () => {
  it("영어 값에 수 + a/an/per + U+0020 + 기간 낱말이 없다", () => {
    const hits = [...en]
      .filter(([, v]) => spacedPeriodRates(v).length > 0)
      .map(([k, v]) => `${k}: ${spacedPeriodRates(v).join(" | ")} ← ${v}`);
    expect(hits).toEqual([]);
  });

  it("할부 안내 · 하루 평균은 묶은 꼴이다", () => {
    expect(en.get("expense:addTx.installmentHint")).toBe(
      "About {{perMonth}} a\u00a0month",
    );
    expect(en.get("dashboard:avg.daily")).toBe(
      "You spent <b>{{amount}}</b> a\u00a0day on average.",
    );
  });

  it("검사기가 수 뒤 기간 단위 구만 잡고 묶은 꼴 · 수 아닌 자리는 넘긴다", () => {
    expect(spacedPeriodRates("About {{perMonth}} a month")).toEqual([
      "{{perMonth}} a month",
    ]);
    expect(spacedPeriodRates("<b>{{amount}}</b> a day")).toEqual([
      "{{amount}}</b> a day",
    ]);
    expect(spacedPeriodRates("₩1,000 per year")).toEqual(["0 per year"]);
    expect(spacedPeriodRates("2 an hour")).toEqual(["2 an hour"]);
    for (const v of [
      "About {{perMonth}} a\u00a0month",
      "You can pick a day from the transaction day",
      "tap a day to jump to it",
      "Day {{day}} each month",
      "{{n}} a monthly",
      "3 a weekend",
    ])
      expect(spacedPeriodRates(v), v).toEqual([]);
  });
});
