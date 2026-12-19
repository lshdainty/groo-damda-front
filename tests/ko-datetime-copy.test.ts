// 한국어 날짜 · 시각 — 디자인시스템 판정(2026-12-18)의 가드. en 가드는 en-units-time-copy.test.ts ⑥.
// 스펙: groo-design DESIGN.md International Design — 날짜 표 "요일 · 시각"(`M월 d일 (E) a h:mm` — "9월 30일 (수) 오후 9:41") ·
// 시각 "모든 화면에 오전 · 오후 12시간을 씁니다. 초는 쓰지 않습니다." · "입력칸 값 · 내보내기 파일 · API 의 yyyy-MM-dd 는 화면 표시가 아니므로 그대로".
// ① ko 매매 상세 거래 일시는 "12월 5일 (토) 오후 6:05"(다른 해면 거래 상세 머리 dateTimeLabel 처럼 "2025년 12월 5일 (금) …").
//    QA web4b — 웹 ko 가 "2026-12-05 18:05"(ISO · 24시간)였다. 앱 ko 는 이미 "12월 5일 (토) 오후 6:05".
// ② ko 날짜 · 시각 포매터는 24시간 꼴("18:05") · ISO 날짜("2026-12-05")를 내지 않는다 — 가계부 줄 시각도 "오후 6:05"(tag-group.md "식비 · 신한카드 · 오후 2:10").
// ③ ko 번역 값에 ISO 날짜 · 24시간 시각이 없다.
// ④ 화면 코드가 ISO 일시를 잘라 그대로 보이지 않는다(`slice(0, 16)` · `replace("T", " ")` · JSX 에 `x.slice(0, 10)`).
// ⑤ 24시간 포맷 토큰('HH:mm' · hourCycle h23 · hour12: false)은 서버 전송 · 입력 칸 값에만 — 허용 목록에 까닭과 함께.
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { formatTimeValue } from "@/shared/ds/time-picker";
import { i18n } from "@/shared/i18n/config";
import { formatDateDowTime, joinDateTime } from "@/shared/lib/date";
import { txTimeLabel } from "@/shared/lib/groo/ledger-format";
import { tradeDateLabel } from "@/widgets/asset-full/lib/trade-date-label";
import {
  dateTimeLabel,
  timeLabel,
} from "@/widgets/expense-detail/lib/detail-format";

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

const ko = new Map(
  readFileSync(path.join(__dirname, "../i18n/translations.csv"), "utf8")
    .split("\n")
    .slice(1)
    .filter((l) => l.trim())
    .map(parse)
    .map((r) => [`${r[0]}:${r[1]}`, r[2] ?? ""] as const),
);

const SRC = path.join(__dirname, "../src");
const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) return sourceFiles(p);
    return /\.(ts|tsx)$/.test(name) &&
      !/\.(test|demo)\.tsx?$/.test(name) &&
      !/\.test-(utils|double)\.tsx?$/.test(name)
      ? [p]
      : [];
  });
const files = sourceFiles(SRC).map((p) => ({
  p: path.relative(SRC, p),
  text: readFileSync(p, "utf8"),
}));

/** 주석을 뺀 코드 줄 — 글로 적은 예("2026-12-05 18:05")는 화면 글이 아니다 */
const codeLines = (text: string) =>
  text.split("\n").map((line, i) => ({
    line: /^\s*(\*|\/\*|\/\/)/.test(line)
      ? ""
      : line.replace(/\/\*.*?\*\/|\/\/.*$/g, ""),
    i,
  }));

/** 24시간 꼴 시각 — 12시간으로 읽히지 않는 시(0 · 13~23)의 "HH:MM"(en 가드 ⑥ 과 같은 검사기, 뒤에 AM/PM 이 없는 것) */
const clock24 = (s: string): string[] =>
  [
    ...s.matchAll(
      /(?<![\d.:])(0\d|1[3-9]|2[0-3]):[0-5]\d(?![\d\u00a0 ]*(AM|PM))/g,
    ),
  ].map((m) => m[0]);

/** ISO 날짜 꼴 — "2026-12-05" · "2026.12.05" · "2026/12/05"(점 표기 "2026. 12. 5." 는 띄어 쓰므로 걸리지 않는다) */
const isoDate = (s: string): string[] =>
  [...s.matchAll(/\b\d{4}[-./]\d{2}[-./]\d{2}\b/g)].map((m) => m[0]);

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

describe("검사기", () => {
  it("24시간 · ISO 꼴을 잡고 스펙 꼴은 넘긴다", () => {
    expect(clock24("2026-12-05 18:05")).toEqual(["18:05"]);
    expect(isoDate("2026-12-05 18:05")).toEqual(["2026-12-05"]);
    expect(isoDate("2026.12.05")).toEqual(["2026.12.05"]);
    for (const v of [
      "12월 5일 (토) 오후 6:05",
      "2025년 12월 5일 (금) 오전 9:05",
      "2026. 12. 5.",
      "오후 12:10",
      "18,050원",
    ]) {
      expect(clock24(v), v).toEqual([]);
      expect(isoDate(v), v).toEqual([]);
    }
  });
});

describe("① ko 매매 상세 거래 일시 — 요일 · 시각", () => {
  it("올해는 '12월 5일 (토) 오후 6:05'", async () => {
    await i18n.changeLanguage("ko");
    expect(tradeDateLabel("2026-12-05T18:05:00", new Date(2026, 11, 18))).toBe(
      "12월 5일 (토) 오후 6:05",
    );
  });

  it("다른 해면 거래 상세 머리(dateTimeLabel)처럼 연도를 붙인다", async () => {
    await i18n.changeLanguage("ko");
    expect(tradeDateLabel("2025-12-05T09:05:00", new Date(2026, 11, 18))).toBe(
      "2025년 12월 5일 (금) 오전 9:05",
    );
    // 거래 상세 머리 · 공용 요일 · 시각과 같은 꼴(올해 기준으로 견준다)
    const y = new Date().getFullYear();
    for (const iso of [`${y}-12-05T18:05:00`, `${y - 1}-12-05T09:05:00`]) {
      expect(tradeDateLabel(iso), iso).toBe(dateTimeLabel(iso));
    }
    expect(tradeDateLabel(`${y}-12-05T18:05:00`)).toBe(
      formatDateDowTime(new Date(y, 11, 5, 18, 5)),
    );
  });

  it("매매 시각은 폼에서 고른 값이라 자정도 '오전 12:00' 으로 보인다 · 시각이 없으면 날짜만", async () => {
    await i18n.changeLanguage("ko");
    const now = new Date(2026, 11, 18);
    expect(tradeDateLabel("2026-12-05T00:00:00", now)).toBe(
      "12월 5일 (토) 오전 12:00",
    );
    expect(tradeDateLabel("2026-12-05", now)).toBe("12월 5일 (토)");
  });
});

describe("② ko 날짜 · 시각 포매터는 12시간 · ISO 없음", () => {
  it("오후 6:05 를 24시간 · ISO 로 내지 않는다", async () => {
    await i18n.changeLanguage("ko");
    const y = new Date().getFullYear();
    const iso = `${y}-12-05T18:05:00`;
    const outs = {
      tradeDateLabel: tradeDateLabel(iso),
      dateTimeLabel: dateTimeLabel(iso),
      timeLabel: timeLabel("18:05"),
      txTimeLabel: txTimeLabel(iso) ?? "",
      formatTimeValue: formatTimeValue({ hour: 18, minute: 5 }),
      formatDateDowTime: formatDateDowTime(new Date(y, 11, 5, 18, 5)),
      joinDateTime: joinDateTime("12월 5일 (토)", "오후 6:05"),
    };
    for (const [name, out] of Object.entries(outs)) {
      expect(out, name).toContain("오후 6:05");
      expect(clock24(out), name).toEqual([]);
      expect(isoDate(out), name).toEqual([]);
    }
  });

  it("가계부 줄 시각 — '오후 6:05' · '오전 8:30', 자정(시각 없는 거래)은 두지 않는다", async () => {
    await i18n.changeLanguage("ko");
    expect(txTimeLabel("2026-12-16T18:05:00")).toBe("오후 6:05");
    expect(txTimeLabel("2026-12-16T08:30:00")).toBe("오전 8:30");
    expect(txTimeLabel("2026-12-16T12:10:00")).toBe("오후 12:10");
    expect(txTimeLabel("2026-12-16T00:30:00")).toBe("오전 12:30");
    expect(txTimeLabel("2026-12-16T00:00:00")).toBeNull();
    expect(txTimeLabel("2026-12-16")).toBeNull();
  });
});

describe("③ ko 번역 값", () => {
  it("ISO 날짜 · 24시간 시각이 없다", () => {
    const hits = [...ko]
      .filter(([, v]) => clock24(v).length > 0 || isoDate(v).length > 0)
      .map(([k, v]) => `${k}: ${v}`);
    expect(hits).toEqual([]);
  });
});

/** ISO 일시를 잘라 그대로 내는 꼴 — .ts · .tsx 모두(포매터가 .ts 에 있다 — en 가드 ⑥ 은 .tsx 만 봐 trade-date-label.ts 를 놓쳤다) */
const ISO_CUT = [
  // "2026-12-05T18:05" 까지 자르기 — 날짜 + 24시간 시각
  /\.(slice|substring)\(\s*0\s*,\s*16\s*\)/,
  // 'T' 만 바꿔 "2026-12-05 18:05"
  /\.replace(All)?\(\s*["'`]T["'`]\s*,\s*["'`] ["'`]\s*\)/,
];

/** JSX 자식에 잘린 값을 그대로 — {x.slice(0, 10)} · {x ? x.slice(0, 10) : "—"} · {x.slice(11, 16)}(.tsx 만, 템플릿 글 `${…}` 은 열쇠라 넘긴다) */
const ISO_CUT_JSX = [
  /(?<!\$)\{\s*[\w.?!]+\.(slice|substring)\(\s*(0|11)\s*,\s*1[06]\s*\)\s*\}/,
  /^\s*\{[^{}]*\?\s*[\w.?!]+\.(slice|substring)\(\s*(0|11)\s*,\s*1[06]\s*\)\s*:/,
];

const isoCut = (p: string, line: string) =>
  ISO_CUT.some((re) => re.test(line)) ||
  (p.endsWith(".tsx") && ISO_CUT_JSX.some((re) => re.test(line)));

/** 24시간 포맷 토큰 */
const H24_TOKEN = [
  // date-fns 패턴의 HH("HH:mm" · "yyyy-MM-dd'T'HH:mm")
  /["'`][^"'`]*HH[^"'`]*["'`]/,
  /hourCycle\s*:\s*["'`]h2[34]["'`]/,
  /hour12\s*:\s*false/,
];

/** 허용 — 화면에 보이지 않는 값(서버 전송 · 입력 칸 값 · 견주기 열쇠). 파일 → 까닭 */
const ALLOWED: Record<string, string> = {
  // 매매 하한 견주기 열쇠 — 사용자 시계 'yyyy-MM-ddTHH:mm' 를 글자 그대로 견준다(보이지 않는다)
  "widgets/asset-full/lib/trade-floor.ts": "견주기 열쇠",
  // 일정 끌어 옮기기 — 서버 LocalDateTime 'yyyy-MM-ddTHH:mm:ss' 로 보낸다
  "widgets/calendar/ui/CalendarContent.tsx": "서버 전송",
  // 매매 폼 상태 — datetime-local 꼴 'yyyy-MM-ddTHH:mm'(시각 입력 칸 값 · 서버 전송). 보이는 날짜는 Intl · 시각은 입력 칸
  "widgets/asset-full/ui/AssetTradeDialog.tsx": "입력 칸 값 · 서버 전송",
  // 장 시각 셈 — 'HH:MM'(h23)으로 견준 뒤 보일 때는 clock12 로 "오후 1:00"
  "features/stock/lib/market-state.ts": "장 시각 셈(보일 때 clock12)",
};

/**
 * ④ 만의 허용 — 자른 ISO 를 그대로 보이는 게 맞는 자리. 파일 하나를 통째로 빼지 않고 그 줄(코드 그대로)만 뺀다
 * (파일 → 줄 · 까닭). 같은 파일의 다른 줄 · ⑤ 검사는 그대로 걸린다.
 */
const ISO_CUT_ALLOWED: { p: string; line: string; why: string }[] = [
  {
    p: "widgets/data-transfer/ui/DataImportSection.tsx",
    line: '{r.date ? r.date.slice(0, 10) : "—"}',
    // 디자인시스템 판정(2026-12-19) — 사용자가 올린 파일의 값을 그대로 보이는 자리라 날짜 규칙을 입히지 않는다
    why: "가져오기 미리보기 표 = 파일 원본 값, 판정",
  },
];

const isoCutAllowed = (p: string, line: string) =>
  ISO_CUT_ALLOWED.some((a) => a.p === p && a.line === line.trim());

const hitsOf = (bad: (p: string, line: string) => boolean) =>
  files
    .filter(({ p }) => !(p in ALLOWED))
    .flatMap(({ p, text }) =>
      codeLines(text)
        .filter(({ line }) => bad(p, line))
        .map(({ i }) => `${p}:${i + 1}`),
    );

describe("④ 화면 코드가 ISO 일시를 잘라 그대로 보이지 않는다", () => {
  it("검사기가 자른 ISO 를 잡고 포매터 인자 · 견주기는 넘긴다", () => {
    const bad = [
      'const plain = raw.slice(0, 16).replace("T", " ");',
      '{r.date ? r.date.slice(0, 10) : "—"}',
      "<span>{e.at.slice(0, 10)}</span>",
      "{time ? iso.slice(11, 16) : null}",
    ];
    for (const s of bad) expect(isoCut("x.tsx", s), s).toBe(true);
    // .ts 에서도 자르기 · 'T' 바꾸기는 잡는다
    expect(isoCut("x.ts", bad[0]!)).toBe(true);
    const ok = [
      "{formatDateSmart(td.dueDate.slice(0, 10))}",
      "const day = raw.slice(0, 10);",
      "if (rule.endDate && key > rule.endDate.slice(0, 10)) break;",
      "date: formatDateSmart(target.tradeDate.slice(0, 10)),",
      "const date = new Date(`${d.slice(0, 10)}T00:00:00`);",
      "  `${e.id}|${e.startDate.slice(0, 10)}`;",
      'const time = raw.length >= 16 ? raw.slice(11, 16) : "";',
      '  iso ? iso.slice(0, 10) : "";',
    ];
    for (const s of ok) expect(isoCut("x.tsx", s), s).toBe(false);
  });

  it("src 에 없다(.ts · .tsx 모두 — 포매터가 .ts 에 있다 · ④ 허용 줄은 뺀다)", () => {
    expect(
      hitsOf((p, line) => isoCut(p, line) && !isoCutAllowed(p, line)),
    ).toEqual([]);
  });

  it("④ 허용 줄은 아직 있고 검사기에 걸리는 꼴이다(지워졌거나 바뀌었으면 목록에서도 뺀다)", () => {
    for (const a of ISO_CUT_ALLOWED) {
      const f = files.find(({ p }) => p === a.p);
      expect(f, a.p).toBeDefined();
      expect(
        codeLines(f!.text).some(({ line }) => line.trim() === a.line),
        `${a.p} — ${a.why}`,
      ).toBe(true);
      expect(isoCut(a.p, a.line), a.line).toBe(true);
    }
  });
});

describe("⑤ 24시간 포맷 토큰은 서버 전송 · 입력 칸 값에만", () => {
  it("검사기가 HH · h23 · hour12: false 를 잡고 12시간 토큰은 넘긴다", () => {
    for (const s of [
      'format(d, "HH:mm")',
      "format(d, \"yyyy-MM-dd'T'HH:mm\")",
      'hourCycle: "h23",',
      "hour12: false,",
    ])
      expect(
        H24_TOKEN.some((re) => re.test(s)),
        s,
      ).toBe(true);
    for (const s of [
      'format(input, "a h:mm", { locale: ko })',
      "\"EEE, MMM d 'at' h:mm\\u00a0a\"",
      "hour12: true,",
      'format(d, "yyyy-MM-dd")',
    ])
      expect(
        H24_TOKEN.some((re) => re.test(s)),
        s,
      ).toBe(false);
  });

  it("허용 목록 밖 src 에 없다", () => {
    expect(hitsOf((_, line) => H24_TOKEN.some((re) => re.test(line)))).toEqual(
      [],
    );
  });

  it("허용 목록의 파일은 아직 있다(지워졌으면 목록에서도 뺀다)", () => {
    const have = new Set(files.map(({ p }) => p));
    expect(Object.keys(ALLOWED).filter((p) => !have.has(p))).toEqual([]);
  });
});
