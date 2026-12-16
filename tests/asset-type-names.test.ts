// 자산 유형 이름 — 규칙 ①(같은 것은 한 이름, 사용자 결정 2026-12-16).
// 웹 · 앱이 같은 표(유형 → ko/en)를 쓴다. 앱 test/l10n/asset_type_names_test.dart 의 _typeNames 와 같은 표다 —
// 한쪽을 바꾸면 다른 쪽도 같이 바꾼다.
// 자산 화면 · 추가/수정 폼 · 필터 · 내보내기 미리보기 · 줄 설명이 모두 이 이름을 쓴다(내려받는 파일은 서버 몫이라 밖이다).
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { assetTypeLabel } from "@/entities/asset/lib/asset-labels";
import type { AssetType } from "@/entities/asset/model/types";
import { i18n } from "@/shared/i18n/config";
import { exportCellText } from "@/widgets/data-transfer/ui/export-cell";
import { KIND_LABEL_KEY } from "@/widgets/asset-full/lib/asset-kind";

/** 유형 → [ko, en]. 마이너스 통장은 따로 된 유형이 아니라 잔액이 음수인 BANK_ACCOUNT 다. */
const TYPE_NAMES: Record<AssetType | "OVERDRAFT", readonly [string, string]> = {
  BANK_ACCOUNT: ["입출금", "Checking"],
  SAVINGS: ["예적금", "Savings"],
  CASH: ["현금", "Cash"],
  CREDIT_CARD: ["신용카드", "Credit card"],
  CHECK_CARD: ["체크카드", "Check card"],
  INVESTMENT: ["투자", "Investment"],
  LOAN: ["대출", "Loan"],
  OVERDRAFT: ["마이너스 통장", "Overdraft account"],
};

/**
 * 계좌 하위 종류(폼 · 상세 · 낭독) — 예금 · 적금은 둘 다 SAVINGS 다. 적금 en 은 "Installment savings"(사용자 결정 2026-12-16) —
 * 상위 유형 "Savings" 와 같은 말을 쓰지 않는다. 앱 _subKindNames 와 같은 표다.
 */
const SUB_KIND_NAMES = {
  예금: ["예금", "Deposit"],
  적금: ["적금", "Installment savings"],
} as const;

const TYPES = Object.keys(TYPE_NAMES).filter(
  (t): t is AssetType => t !== "OVERDRAFT",
);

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
  .map(parse)
  .filter(([ns, key]) => ns && key)
  .map(([ns, key, ko = "", en = ""]) => ({
    id: `${ns}:${key}`,
    ko: ko.trim(),
    en: en.trim(),
  }));

const LANGS = [
  ["ko", 0],
  ["en", 1],
] as const;

afterAll(async () => {
  await i18n.changeLanguage("ko");
});

describe("자산 유형 이름 — 웹 · 앱 한 표", () => {
  for (const [lng, col] of LANGS) {
    it(`${lng}: 자산 화면 · 필터의 유형 이름(assetTypeLabel)이 표와 같다`, async () => {
      await i18n.changeLanguage(lng);
      for (const type of TYPES)
        expect([type, assetTypeLabel(type)]).toEqual([
          type,
          TYPE_NAMES[type][col],
        ]);
      expect(assetTypeLabel("BANK_ACCOUNT", -1)).toBe(
        TYPE_NAMES.OVERDRAFT[col],
      );
    });

    it(`${lng}: 내보내기 미리보기 셀의 유형 이름이 표와 같다`, async () => {
      await i18n.changeLanguage(lng);
      const t = i18n.t.bind(i18n);
      for (const type of TYPES)
        expect([type, exportCellText(t, "assetType", type)]).toEqual([
          type,
          TYPE_NAMES[type][col],
        ]);
    });

    it(`${lng}: 추가 · 수정 폼의 하위 종류(예금 · 적금) 이름이 표와 같다`, async () => {
      await i18n.changeLanguage(lng);
      for (const [kind, names] of Object.entries(SUB_KIND_NAMES))
        expect([
          kind,
          i18n.t(KIND_LABEL_KEY[kind as keyof typeof KIND_LABEL_KEY], {
            ns: "asset",
          }),
        ]).toEqual([kind, names[col]]);
    });

    it(`${lng}: 추가 · 수정 폼의 종류 이름 중 유형과 같은 것은 표와 같다`, async () => {
      await i18n.changeLanguage(lng);
      const same: Record<string, keyof typeof TYPE_NAMES> = {
        입출금: "BANK_ACCOUNT",
        현금: "CASH",
        대출: "LOAN",
        마이너스통장: "OVERDRAFT",
        신용카드: "CREDIT_CARD",
        체크카드: "CHECK_CARD",
        투자: "INVESTMENT",
      };
      for (const [kind, type] of Object.entries(same))
        expect([
          kind,
          i18n.t(KIND_LABEL_KEY[kind as keyof typeof KIND_LABEL_KEY], {
            ns: "asset",
          }),
        ]).toEqual([kind, TYPE_NAMES[type][col]]);
    });
  }
});

describe("자산 유형 옛 이름이 0 이다", () => {
  it('en 문구에 "Bank account" 가 없다', () => {
    expect(rows.filter((r) => /bank account/i.test(r.en))).toEqual([]);
  });

  it('유형 이름 키(asset:assetType.*)에 단독 "적금" 이 없다', () => {
    expect(
      rows.filter(
        (r) => r.id.startsWith("asset:assetType.") && r.ko === "적금",
      ),
    ).toEqual([]);
  });

  // 지운 키 — 예적금 두 번째 키(유형 이름은 assetType.savings 하나) · 적금 하위 종류 옛 키(상위 유형 키와 헷갈렸다)
  const GONE = ["assetType.savingsDeposit", "accountSub.savings"];

  it("지운 키가 CSV 에 없다", () => {
    expect(rows.filter((r) => GONE.some((k) => r.id === `asset:${k}`))).toEqual(
      [],
    );
  });

  it("지운 키를 부르는 코드가 없다", () => {
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) {
          if (e.name !== "locales") walk(p);
        } else if (/\.(ts|tsx)$/.test(e.name)) {
          const src = readFileSync(p, "utf8");
          for (const k of GONE)
            if (new RegExp(`["'\`]${k.replace(".", "\\.")}["'\`]`).test(src))
              hits.push(
                `${path.relative(path.join(__dirname, ".."), p)}: ${k}`,
              );
        }
      }
    };
    walk(path.join(__dirname, "../src"));
    expect(hits).toEqual([]);
  });
});
