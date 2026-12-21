// 영어 단위 · 시각 · 현재가 — 디자인시스템 판정(2026-12-16) 다섯 건의 가드.
// ① 수수료 · 실현손익은 ko · en 모두 단위를 붙인다("수수료 1,000원" · "Fee ₩1,000" · "Realized P/L +₩152,000").
// ② 연동 종목 줄은 ko 짜임(현재가 + 연동)을 따른다 — "3 shares · Current price ₩71,500 (linked)"(연동은 괄호 — 디자인시스템 판정 2026-12-16). 현재가의 en 이름은 current price 하나.
// ③ 시간 줄임은 "5 min · 2 hr" 꼴 — "{h} hr {m} min" · "({seconds} sec)". 한 글자 줄임 h · m · s 는 쓰지 않는다.
// ④ en 시각 "10:07 PM" 의 시각과 AM/PM 사이는 U+00A0.
// ⑤ 달력 칸 낭독 — "No events" · "1 event" · "N events".
// ⑥ en 시각은 12시간 — 24시간 꼴("18:05")이 en 문구 · 날짜+시각 포매터 · 화면 코드에 남지 않는다(QA web4b 매매 상세 "2026-12-05 18:05").
//    날짜 + 시각은 International Design 날짜 표 `E, MMM d 'at' h:mm a` — "Sat, Dec 5 at 6:05 PM". "at" 없이 붙은 꼴은 틀린다.
// 앱 시험(groo-damda-app test/l10n/en_screen_names_test.dart)도 같은 값을 지킨다 — 한쪽을 바꾸면 다른 쪽도 함께 바꾼다.
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { formatTimeValue } from "@/shared/ds/time-picker";
import { i18n } from "@/shared/i18n/config";
import { formatDateDowTime, joinDateTime } from "@/shared/lib/date";
import { txTimeLabel } from "@/shared/lib/groo/ledger-format";
import { tradeDateLabel } from "@/widgets/asset-full/lib/trade-date-label";
import { resetTimeText } from "@/features/assistant/lib/chat-failure";
import {
  clockText,
  nextMoment,
} from "@/features/recurring-transaction/lib/recurring-format";
import { formatAssistantStamp } from "@/features/assistant/lib/stamp";
import { formatMemoStamp } from "@/pages/memo/lib/memo-view";
import type { RecurringTransaction } from "@/entities/recurring-transaction";
import {
  dateTimeLabel,
  timeLabel,
} from "@/widgets/expense-detail/lib/detail-format";
import { eventLineDetail } from "@/widgets/calendar/lib/event-line";
import type { IEvent } from "@/widgets/calendar/model/interfaces";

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

const rows = readFileSync(
  path.join(__dirname, "../i18n/translations.csv"),
  "utf8",
)
  .split("\n")
  .slice(1)
  .filter((l) => l.trim())
  .map(parse);
const en = new Map(rows.map((r) => [`${r[0]}:${r[1]}`, r[3] ?? ""]));
const ko = new Map(rows.map((r) => [`${r[0]}:${r[1]}`, r[2] ?? ""]));

const SRC = path.join(__dirname, "../src");
const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) return sourceFiles(p);
    return /\.(ts|tsx)$/.test(name) && !/\.(test|demo)\.tsx?$/.test(name)
      ? [p]
      : [];
  });
const files = sourceFiles(SRC).map((p) => ({
  p: path.relative(SRC, p),
  text: readFileSync(p, "utf8"),
}));

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

describe("① 수수료 · 실현손익은 단위를 붙인다", () => {
  // 이름표 키 바로 뒤(같은 JSX 조각 · 같은 글 잇기)에서 금액을 KRW()(숫자만)로 내면 "수수료 1,000" · "Fee 1,000" 이 된다.
  // money()(ko "1,000원" · en "₩1,000")를 쓴다. 가계부 달력 칸(숫자만 두기로 결정됨)은 이 이름표를 쓰지 않는다.
  const LABELS = [
    "transferFeePrefix",
    "trade.realizedPreview",
    "trade.feeKrwInline",
  ];
  const unitless = (text: string, label: string): number[] => {
    const lines = text.split("\n");
    const hits: number[] = [];
    lines.forEach((line, i) => {
      if (!line.includes(`"${label}"`)) return;
      const window = lines.slice(i, i + 10).join("\n");
      if (/[^\w.]KRW\(/.test(window)) hits.push(i + 1);
    });
    return hits;
  };

  it("수수료 · 실현손익 이름표 뒤에 숫자만 내는 KRW() 가 없다", () => {
    const hits = files.flatMap(({ p, text }) =>
      LABELS.flatMap((label) =>
        unitless(text, label).map((line) => `${p}:${line} (${label})`),
      ),
    );
    expect(hits).toEqual([]);
  });

  it("검사기가 이름표 뒤 KRW() 를 잡고 money() 는 넘긴다", () => {
    expect(
      unitless(
        '{t("transferFeePrefix")}{" "}\n{KRW(fee, { abs: true })}',
        "transferFeePrefix",
      ),
    ).toEqual([1]);
    expect(
      unitless(
        '{t("transferFeePrefix")}{" "}\n{money(fee, { abs: true })}',
        "transferFeePrefix",
      ),
    ).toEqual([]);
  });
});

describe("② 현재가의 en 이름은 current price 하나 · 연동은 ko 처럼 따로", () => {
  it("ko 에 현재가가 든 값은 en 에 current price 가 든다", () => {
    const bad = [...ko]
      .filter(([, v]) => v.includes("현재가"))
      .filter(([k]) => !/current price/i.test(en.get(k) ?? ""))
      .map(([k]) => `${k}: ${en.get(k)}`);
    expect(bad).toEqual([]);
  });

  it("en 값에 'linked at' · 'live at' 이 없다", () => {
    const bad = [...en]
      .filter(([, v]) => /\b(linked|live) at\b/i.test(v))
      .map(([k, v]) => `${k}: ${v}`);
    expect(bad).toEqual([]);
  });

  it("연동 종목 줄 — 3 shares · Current price ₩71,500 (linked)", () => {
    expect(en.get("asset:holdings.linkedSub_one")).toBe(
      "{{n}}\u00a0share\u00a0· Current price {{price}} (linked)",
    );
    expect(en.get("asset:holdings.linkedSub_other")).toBe(
      "{{n}}\u00a0shares\u00a0· Current price {{price}} (linked)",
    );
    // 금 줄도 주식 줄과 같은 짜임 — "3.75 g · Current price ₩152,340/g (linked)" · "3.75g · 현재가 g당 152,340원 연동"
    expect(en.get("asset:holdings.linkedGoldSub")).toBe(
      "{{n}}\u00a0g\u00a0· Current price {{price}}/g (linked)",
    );
    expect(ko.get("asset:holdings.linkedGoldSub")).toBe(
      "{{n}}g\u00a0· 현재가 g당 {{price}} 연동",
    );
    expect(en.get("asset:holdings.editLinkedSub")).toBe(
      "Current price × quantity",
    );
    // ko 는 그대로
    expect(ko.get("asset:holdings.linkedSub_other")).toBe(
      "{{n}}주\u00a0· 현재가 {{price}} 연동",
    );
  });
});

/** 값 안에서 숫자(또는 숫자 자리) 뒤의 한 글자 시간 줄임 — "{{h}}h" · "5 m" · "({{seconds}}s)" */
const letterTimeUnits = (value: string): string[] =>
  [...value.matchAll(/(?:\{\{\w+\}\}|\d)[ \u00a0]?[hms](?![\w{])/g)].map(
    (m) => m[0],
  );

describe("③ 시간 줄임은 hr · min · sec(숫자와 U+00A0)", () => {
  it("영어 값에 한 글자 시간 줄임(h · m · s)이 없다", () => {
    const hits = [...en]
      .filter(([, v]) => letterTimeUnits(v).length > 0)
      .map(([k, v]) => `${k}: ${v}`);
    expect(hits).toEqual([]);
  });

  it("일정 길이 · 다시 받기 카운트다운", () => {
    expect(en.get("calendar:detail.durationH")).toBe("{{h}}\u00a0hr");
    expect(en.get("calendar:detail.durationHM")).toBe(
      "{{h}}\u00a0hr {{m}}\u00a0min",
    );
    expect(en.get("calendar:detail.durationM")).toBe("{{m}}\u00a0min");
    expect(en.get("ds:inputOtp.resendIn")).toBe(
      "Resend ({{seconds}}\u00a0sec)",
    );
  });

  it("검사기가 h · m · s 줄임을 잡고 낱말 · 단위 기호는 넘긴다", () => {
    expect(letterTimeUnits("{{h}}h {{m}}m")).toEqual(["{{h}}h", "{{m}}m"]);
    expect(letterTimeUnits("Resend ({{seconds}}s)")).toEqual(["{{seconds}}s"]);
    for (const v of [
      "{{h}}\u00a0hr",
      "5\u00a0min before",
      "1M",
      "3 months",
      "1st",
      "{{n}}\u00a0shares",
      "2 hours",
    ])
      expect(letterTimeUnits(v), v).toEqual([]);
  });
});

describe("④ en 시각은 시각과 AM/PM 사이가 U+00A0", () => {
  const noPlainSpace = (s: string) => {
    expect(s).toMatch(/\u00a0(AM|PM)/);
    expect(s).not.toMatch(/ (AM|PM)/);
  };

  it("시각 부품 · 상세 · 요일 시각 · 반복 시각 · 일정 줄 · 하루 상한", async () => {
    await i18n.changeLanguage("en");
    expect(formatTimeValue({ hour: 22, minute: 7 })).toBe("10:07\u00a0PM");
    expect(timeLabel("19:40")).toBe("7:40\u00a0PM");
    noPlainSpace(formatDateDowTime(new Date(2026, 10, 7, 9, 5)));
    expect(clockText("09:00")).toBe("9\u00a0AM");
    expect(clockText("09:30")).toBe("9:30\u00a0AM");
    noPlainSpace(resetTimeText("en"));
    const line = eventLineDetail(
      {
        startDate: "2026-11-05T10:00:00",
        endDate: "2026-11-05T12:00:00",
        isAllDay: false,
      } as IEvent,
      ((k: string) => k) as never,
      "en",
    );
    expect(line).toContain("10:00\u00a0AM");
    expect(line).not.toMatch(/ (AM|PM)/);
  });

  it("한국어는 그대로 '오후 10:07'", async () => {
    await i18n.changeLanguage("ko");
    expect(formatTimeValue({ hour: 22, minute: 7 })).toBe("오후 10:07");
    expect(timeLabel("19:40")).toBe("오후 7:40");
    expect(clockText("09:30")).toBe("오전 9:30");
  });

  it("코드에 AM/PM 앞이 U+0020 인 시각 꼴(date-fns 'h:mm a' · 'h a' · `${…} AM`)이 없다", () => {
    const hits = files.flatMap(({ p, text }) =>
      text
        .split("\n")
        // 주석은 보지 않는다 — 글로 적은 예("9:30 AM")는 화면 글이 아니다
        .map((line, i) => ({
          line: /^\s*(\*|\/\*)/.test(line)
            ? ""
            : line.replace(/\/\*.*?\*\/|\/\/.*$/g, ""),
          i,
        }))
        .filter(
          ({ line }) =>
            /h(:mm)? a["'`]/.test(line) ||
            /\} \$\{[^}]*["'](AM|PM)["']/.test(line) ||
            /[\d}] (AM|PM)\b/.test(line),
        )
        .map(({ i }) => `${p}:${i + 1}`),
    );
    expect(hits).toEqual([]);
  });
});

/** 24시간 꼴 시각 — 12시간으로 읽히지 않는 시(0 · 13~23)의 "HH:MM", 뒤에 AM/PM 이 없는 것 */
const clock24 = (s: string): string[] =>
  [
    ...s.matchAll(
      /(?<![\d.:])(0\d|1[3-9]|2[0-3]):[0-5]\d(?![\d\u00a0 ]*(AM|PM))/g,
    ),
  ].map((m) => m[0]);

describe("⑥ en 시각은 12시간 — 24시간 꼴이 남지 않는다", () => {
  const y = new Date().getFullYear();

  it("검사기가 24시간 꼴을 잡고 12시간 · 날짜 · 금액은 넘긴다", () => {
    expect(clock24("2026-12-05 18:05")).toEqual(["18:05"]);
    expect(clock24("Trade date 09:30")).toEqual(["09:30"]);
    for (const v of [
      "6:05\u00a0PM",
      "12:10\u00a0PM",
      "Sat, Dec 5 6:05\u00a0PM",
      "₩18,050",
      "1:30",
      "2026-12-05",
    ])
      expect(clock24(v), v).toEqual([]);
  });

  it("en 번역 값에 24시간 꼴 시각이 없다", () => {
    const hits = [...en]
      .filter(([, v]) => clock24(v).length > 0)
      .map(([k, v]) => `${k}: ${v}`);
    expect(hits).toEqual([]);
  });

  it("매매 상세 거래 일시 — en 은 거래 상세 머리와 같은 'Sat, Dec 5 at 6:05 PM'(ko 는 ko-datetime-copy.test.ts ①)", async () => {
    const iso = `${y}-12-05T18:05:00`;
    await i18n.changeLanguage("en");
    const day = new Date(y, 11, 5).toLocaleDateString("en-US", {
      weekday: "short",
    });
    expect(tradeDateLabel(iso)).toBe(`${day}, Dec 5 at 6:05\u00a0PM`);
    // 거래 상세 머리(dateTimeLabel) · 공용 요일 · 시각(formatDateDowTime)과 같은 꼴
    expect(tradeDateLabel(iso)).toBe(dateTimeLabel(iso));
    expect(tradeDateLabel(iso)).toBe(
      formatDateDowTime(new Date(y, 11, 5, 18, 5)),
    );
    const prev = new Date(y - 1, 11, 5).toLocaleDateString("en-US", {
      weekday: "short",
    });
    expect(tradeDateLabel(`${y - 1}-12-05T09:05:00`)).toBe(
      `${prev}, Dec 5, ${y - 1} at 9:05\u00a0AM`,
    );
    expect(dateTimeLabel(`${y - 1}-12-05T09:05:00`)).toBe(
      `${prev}, Dec 5, ${y - 1} at 9:05\u00a0AM`,
    );
    await i18n.changeLanguage("ko");
    expect(tradeDateLabel(iso)).toBe(dateTimeLabel(iso));
    expect(dateTimeLabel(iso)).toMatch(/^12월 5일 \(.\) 오후 6:05$/);
  });

  it("en 날짜+시각 · 시각 포매터는 오후 6:05 를 12시간으로 낸다", async () => {
    await i18n.changeLanguage("en");
    const iso = `${y}-12-05T18:05:00`;
    const outs = {
      tradeDateLabel: tradeDateLabel(iso),
      dateTimeLabel: dateTimeLabel(iso),
      timeLabel: timeLabel("18:05"),
      txTimeLabel: txTimeLabel(iso) ?? "",
      formatTimeValue: formatTimeValue({ hour: 18, minute: 5 }),
      formatDateDowTime: formatDateDowTime(new Date(y, 11, 5, 18, 5)),
      clockText: clockText("18:05"),
    };
    for (const [name, out] of Object.entries(outs)) {
      expect(out, name).toContain("6:05\u00a0PM");
      expect(clock24(out), name).toEqual([]);
    }
  });

  it("en 날짜 + 시각은 '… at h:mm AM' — 'at' 없이 붙지 않고, U+00A0 은 시각과 AM/PM 사이만", async () => {
    await i18n.changeLanguage("en");
    const AT = /^\S.* at \d{1,2}(:\d{2})?\u00a0(AM|PM)$/;
    const now = new Date(y, 11, 18);
    const utc = (h: number) =>
      new Date(y, 11, 5, h, 5).toISOString().replace(/\.\d{3}Z$/, "");
    const rec = {
      nextExecutionDate: `${y}-12-05`,
      executionTime: "09:00:00",
    } as RecurringTransaction;
    const outs = {
      tradeDateLabel: tradeDateLabel(`${y}-12-05T18:05:00`),
      dateTimeLabel: dateTimeLabel(`${y}-12-05T18:05:00`),
      formatDateDowTime: formatDateDowTime(new Date(y, 11, 5, 18, 5), now),
      formatMemoStamp: formatMemoStamp(utc(18), now),
      formatAssistantStamp: formatAssistantStamp(utc(18), now),
      nextMoment: nextMoment(rec),
      joinDateTime: joinDateTime("Dec 5", "6:05\u00a0PM"),
    };
    for (const [name, out] of Object.entries(outs)) {
      expect(out, name).toMatch(AT);
      // "at" 앞뒤는 보통 띄어쓰기 — 묶음 공백은 AM/PM 앞 하나뿐
      expect(out.split("\u00a0").length - 1, name).toBe(1);
      expect(out, name).not.toMatch(/\u00a0at|at\u00a0/);
    }
    // 검사기가 "at" 없는 꼴을 잡는다
    expect("Sat, Dec 5 6:05\u00a0PM").not.toMatch(AT);
    await i18n.changeLanguage("ko");
    expect(joinDateTime("12월 5일 (토)", "오후 6:05")).toBe(
      "12월 5일 (토) 오후 6:05",
    );
  });

  it("화면 코드가 날짜 글 뒤에 시각 포매터를 띄어 붙이지 않는다 — joinDateTime 으로 잇는다", () => {
    const TIME_FN =
      /\$\{[^}]+\}\s\$\{\s*(formatTimeValue|timeLabel|clockText|clock12|txTimeLabel)\(/;
    // 차트 가리킴은 좁은 자리라 chart.md "날짜 · 시각 눈금" 의 점 표기 + 시각(ko 갈래만 띄어 붙인다)
    const allowed = new Set(["features/stock/ui/chart-time-format.ts"]);
    const hits = files
      .filter(({ p }) => !allowed.has(p))
      .flatMap(({ p, text }) =>
        text
          .split("\n")
          .map((line, i) => ({ line, i }))
          .filter(({ line }) => TIME_FN.test(line))
          .map(({ i }) => `${p}:${i + 1}`),
      );
    expect(hits).toEqual([]);
  });

  it('화면 코드(.tsx)가 ISO 일시를 \'T\' 만 바꿔 그대로 내지 않는다(slice + replace("T", " "))', () => {
    const hits = files
      .filter(({ p }) => p.endsWith(".tsx"))
      .flatMap(({ p, text }) =>
        text
          .split("\n")
          .map((line, i) => ({ line, i }))
          .filter(({ line }) =>
            /\.replace\(\s*["'`]T["'`]\s*,\s*["'`] ["'`]\s*\)/.test(line),
          )
          .map(({ i }) => `${p}:${i + 1}`),
      );
    expect(hits).toEqual([]);
  });
});

describe("⑤ 달력 칸 낭독 — No events · 1 event · N events", () => {
  it("수에 맞는 꼴 · 숫자와 낱말 사이 U+00A0", () => {
    expect(en.get("calendar:monthView.cellLabel_one")).toBe(
      "{{date}}, {{count}}\u00a0event",
    );
    expect(en.get("calendar:monthView.cellLabel_other")).toBe(
      "{{date}}, {{count}}\u00a0events",
    );
    expect(en.get("calendar:monthView.cellLabelEmpty")).toBe(
      "{{date}}, No events",
    );
    // 복수형 없이 하나뿐인 키가 다시 생기지 않는다("1 events")
    expect(en.has("calendar:monthView.cellLabel")).toBe(false);
    expect(ko.get("calendar:monthView.cellLabelEmpty")).toBe(
      "{{date}}, 일정 없음",
    );
  });
});

/**
 * 달력 칸 낭독 — 웹 · 앱 같은 꼴(규칙 ①). ko "{날짜}, 일정 N개"(숫자와 "개" 붙임) · "{날짜}, 일정 없음", en "N event(s)".
 * 앱 lib/l10n/app_ko.arb `calEventTotalCount`(`=0{일정 없음} other{일정 {count}개}`)와 자리 표기만 다르고 글자 그대로 같다 —
 * 앱 test/features/calendar/calendar_day_cell_label_test.dart 가 같은 값을 지킨다. 한쪽을 바꾸면 다른 쪽도 같이 바꾼다.
 */
describe("달력 칸 낭독 — 웹 · 앱 같은 꼴", () => {
  it("ko 일정 N개 · 일정 없음, en N event(s)", () => {
    expect(ko.get("calendar:monthView.cellLabel_one")).toBe(
      "{{date}}, 일정 {{count}}개",
    );
    expect(ko.get("calendar:monthView.cellLabel_other")).toBe(
      "{{date}}, 일정 {{count}}개",
    );
    expect(ko.get("calendar:monthView.cellLabelEmpty")).toBe(
      "{{date}}, 일정 없음",
    );
    expect(en.get("calendar:monthView.cellLabel_one")).toBe(
      "{{date}}, {{count}}\u00a0event",
    );
    expect(en.get("calendar:monthView.cellLabel_other")).toBe(
      "{{date}}, {{count}}\u00a0events",
    );
  });
});
