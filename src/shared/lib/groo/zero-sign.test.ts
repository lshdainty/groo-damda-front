// 0 원에는 부호를 붙이지 않는다 — "+0원" · "−0원" · "+₩0" 이 아니라 "0원" · "₩0".
// groo-design content-placeholder.md "정말 0 이면 '0원'", DESIGN.desk.md 「금액 색」("+" 는 수입 fg-brand 와 짝)
// 그래서 0 은 색도 fg-neutral 이다.
//
// 부호는 공용 함수 셋(plusOf · minusOf · kindSign)에서만 붙고, 색은 amountTone 하나가 고른다.
// 아래 ① 은 그 함수들의 글자 · 색(ko · en, 0 · 양수 · 음수), ② 는 자리마다 `>= 0 ? "+"` 로
// 부호를 박은 곳이 다시 생기지 않는지를 잠근다(홈 "+0원" 은 그런 자리 하나에서 샜다).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { cwd } from "node:process";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { i18n } from "@/shared/i18n/config";
import {
  KRW,
  MINUS,
  amountTone,
  amountToneClass,
  kindSign,
  minusOf,
  money,
  plusOf,
} from "./format";
import { won, wonIn, wonOut } from "./money-text";

let orig: string;
beforeEach(() => {
  orig = i18n.language;
});
afterEach(async () => {
  await i18n.changeLanguage(orig);
});

describe.each([
  // j — 부호 뒤 잇는 글자. 영어는 부호 뒤에 ₩ 가 와서 U+2060 으로 잇는다(그 사이에서 줄이 꺾이지 않게), 한국어는 부호 뒤가 숫자라 없다
  ["ko", { zero: "0원", pos: "1,500원", j: "", unit: (s: string) => `${s}원` }],
  [
    "en",
    { zero: "₩0", pos: "₩1,500", j: "\u2060", unit: (s: string) => `₩${s}` },
  ],
] as const)("금액 부호 — %s", (lang, want) => {
  beforeEach(async () => {
    await i18n.changeLanguage(lang);
  });

  it("부호 있는 값(증감 · 잔액 · 손익): 0 은 부호 없이, 양수 +, 음수 −", () => {
    expect(money(0, { sign: true })).toBe(want.zero);
    expect(money(1500, { sign: true })).toBe(`+${want.j}${want.pos}`);
    expect(money(-1500, { sign: true })).toBe(`${MINUS}${want.j}${want.pos}`);
    // plusOf + 절댓값 — 홈 잔액 · 가계부 합계 칸이 쓰는 꼴
    expect(`${plusOf(0)}${money(Math.abs(0))}`).toBe(want.zero);
    expect(`${plusOf(1500)}${money(1500)}`).toBe(`+${want.j}${want.pos}`);
    expect(`${plusOf(-1500)}${money(1500)}`).toBe(
      `${MINUS}${want.j}${want.pos}`,
    );
  });

  it("크기만 든 수입(wonIn): 0 은 '0원' · '₩0' — '+0원' · '+₩0' 이 아니다", () => {
    expect(wonIn(0)).toBe(want.zero);
    expect(wonIn(0)).not.toContain("+");
    expect(wonIn(1500)).toBe(`+${want.j}${want.pos}`);
    expect(wonIn(-1500)).toBe(`${MINUS}${want.j}${want.pos}`);
  });

  it("크기만 든 지출(wonOut): 0 은 '−0원' 이 아니다, 양수 −, 음수(선결제) +", () => {
    expect(wonOut(0)).toBe(want.zero);
    expect(wonOut(0)).not.toContain(MINUS);
    expect(wonOut(1500)).toBe(`${MINUS}${want.j}${want.pos}`);
    expect(wonOut(-1500)).toBe(`+${want.j}${want.pos}`);
  });

  it("부호 없는 금액(won): 0 · 양수는 부호 없음, 음수만 −", () => {
    expect(won(0)).toBe(want.zero);
    expect(won(1500)).toBe(want.pos);
    expect(won(-1500)).toBe(`${MINUS}${want.j}${want.pos}`);
  });

  it("종류가 정하는 부호(kindSign) + 절댓값: 0 은 수입 · 지출 모두 부호 없음", () => {
    const text = (kind: "income" | "expense" | "transfer", n: number) =>
      `${kindSign(kind, n)}${want.unit(KRW(n, { abs: true }))}`;
    expect(text("income", 0)).toBe(want.zero);
    expect(text("expense", 0)).toBe(want.zero);
    expect(text("transfer", 0)).toBe(want.zero);
    expect(text("income", 1500)).toBe(`+${want.j}${want.pos}`);
    expect(text("expense", 1500)).toBe(`${MINUS}${want.j}${want.pos}`);
    expect(text("transfer", 1500)).toBe(want.pos);
  });
});

describe("부호 함수 — 0 · 양수 · 음수", () => {
  it("plusOf: 증감 · 수입", () => {
    expect([plusOf(0), plusOf(1), plusOf(-1)]).toEqual(["", "+", MINUS]);
  });

  it("minusOf: 크기만 든 지출", () => {
    expect([minusOf(0), minusOf(1), minusOf(-1)]).toEqual(["", MINUS, "+"]);
  });

  it("kindSign: 값의 부호는 보지 않는다(환불은 음수 지출) — 0 만 뺀다", () => {
    expect([
      kindSign("income", 0),
      kindSign("income", 1),
      kindSign("income", -1),
    ]).toEqual(["", "+", "+"]);
    expect([
      kindSign("expense", 0),
      kindSign("expense", 1),
      kindSign("expense", -1),
    ]).toEqual(["", MINUS, MINUS]);
    expect([
      kindSign("transfer", 0),
      kindSign("transfer", 1),
      kindSign("transfer", -1),
    ]).toEqual(["", "", ""]);
  });
});

describe("금액 색(amountTone) — '+' 와 fg-brand 는 짝", () => {
  it("0 원 수입은 fg-neutral, 0 이 아닌 수입만 fg-brand", () => {
    expect(amountTone("income", 0)).toBe("neutral");
    expect(amountToneClass("income", 0)).toBe("text-fg-neutral");
    expect(amountTone("income", 1500)).toBe("income");
    expect(amountToneClass("income", 1500)).toBe("text-fg-brand");
    expect(amountToneClass("income", -1500)).toBe("text-fg-brand");
  });

  it("지출 · 이체는 값과 상관없이 fg-neutral", () => {
    for (const n of [0, 1500, -1500]) {
      expect(amountToneClass("expense", n)).toBe("text-fg-neutral");
      expect(amountToneClass("transfer", n)).toBe("text-fg-neutral");
    }
  });
});

describe("부호를 자리마다 박지 않는다 — 0 이 '+0' · '−0' 으로 새는 꼴이 src 에 없다", () => {
  const ROOT = join(cwd(), "src");
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) {
        if (name !== "locales") walk(p);
      } else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) {
        files.push(p);
      }
    }
  };
  walk(ROOT);
  // 공용 함수가 사는 파일은 뺀다 — 거기서만 부호를 고른다
  const SHARED = new Set(["shared/lib/groo/format.ts"]);
  const hits = (re: RegExp) =>
    files
      .filter((p) => !SHARED.has(relative(ROOT, p)))
      .flatMap((p) =>
        readFileSync(p, "utf8")
          .split("\n")
          .map((line, i) => [line, i] as const)
          // 주석 줄은 뺀다
          .filter(([line]) => !/^\s*(\*|\/\/|\/\*)/.test(line) && re.test(line))
          .map(([, i]) => `${relative(ROOT, p)}:${i + 1}`),
      );

  it('`v >= 0 ? "+"` 처럼 0 을 + 쪽에 넣는 자리가 없다', () => {
    expect(hits(/>=\s*0\s*\?\s*["'`]\+/)).toEqual([]);
  });

  it('`v > 0 ? "+" : MINUS` 처럼 0 을 − 쪽에 넣는 자리가 없다', () => {
    expect(hits(/\?\s*["'`]\+["'`]\s*:\s*(MINUS|["'`]−["'`])/)).toEqual([]);
  });

  it("JSX 에 '+' 를 글자로 박은 금액이 없다(`+{wonPre()}` · `+{KRW(`)", () => {
    expect(hits(/(^|>)\s*\+\{(wonPre\(\)|KRW\()/)).toEqual([]);
  });
});
