import { createElement, Fragment, type ReactNode } from "react";
import i18next from "i18next";
import { useTranslation } from "react-i18next";

import koDs from "@/locales/ko/ds.json";

/*
 * ds 부품의 기본 글 — 로케일 문구(namespace `ds`, 키 `{부품}.{자리}`)와 Intl 포맷터.
 * 호출부가 prop 으로 준 글이 늘 이긴다(그 prop 의 기본값으로 이 글을 쓴다). 개발자 경고(console)는 번역하지 않는다.
 *
 * 앱이 i18n 을 초기화하지 않은 곳(테스트 · 카탈로그 밖 렌더)에서는 한국어 원본(ko/ds.json)으로 떨어진다 —
 * 부품이 키 이름을 그대로 화면에 내지 않게.
 */

type Vars = Record<string, string | number>;

const fill = (text: string, vars?: Vars) =>
  vars
    ? text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(vars[k] ?? ""))
    : text;

/** 지금 언어 — 초기화 전이면 한국어 */
export const dsLanguage = () => i18next.resolvedLanguage ?? "ko";

/** 렌더 밖(상수 · 헬퍼)에서 쓰는 글 — 언어가 바뀌면 다음에 부를 때 따라간다. 렌더 안에서는 `useDsText` 를 쓴다. */
export function dsText(key: string, vars?: Vars): string {
  // vars 를 함께 준다 — count 가 있으면 i18next 가 `{key}_one` · `{key}_other` 처럼 수에 맞는 꼴을 찾는다(복수형)
  if (i18next.isInitialized && i18next.exists(key, { ns: "ds", ...vars }))
    return i18next.t(key, { ns: "ds", ...vars }) as string;
  const ko = koDs as Record<string, string>;
  // 초기화 전 · 카탈로그 밖 — 한국어 원본에서도 수에 맞는 꼴을 고른다(한국어는 other 하나라 보통 `_one` 과 같은 글)
  const count = vars?.count;
  const plural =
    typeof count === "number"
      ? (ko[`${key}_${new Intl.PluralRules("ko").select(count)}`] ??
        ko[`${key}_other`])
      : undefined;
  return fill(plural ?? ko[key] ?? key, vars);
}

/** 렌더 안에서 쓰는 글 — 언어가 바뀌면 다시 그린다 */
export function useDsText() {
  // 언어 변경 구독(react-i18next) — 값은 dsText 가 읽는다
  useTranslation("ds");
  return dsText;
}

/**
 * 영어 12시간 시각의 시각과 AM/PM 사이 — U+00A0(끊기지 않는 띄어쓰기). "10:07" / "PM" 으로 두 줄에 갈리지 않게 한 덩어리로
 * 묶는다(디자인시스템 판정 2026-12-16 — 숫자와 낱말 단위 "20 shares" 를 묶는 것과 같은 갈래). 한국어 "오후 10:07" 은 낱말이 수
 * 앞에 와 이 규칙 밖이다(그대로 U+0020). 손으로 잇는 자리는 `\u00a0` 을 바로 쓰고, Intl 이 내는 글(U+0020 · 엔진에 따라 U+202F)은
 * 이것으로 고른다. 앱 `core/format/date.dart` 의 `joinDayPeriod` 와 같다.
 */
export const joinDayPeriod = (text: string): string =>
  text.replace(/(\d)[ \u202f](AM|PM)\b/g, "$1\u00a0$2");

/**
 * 영어 문장 안에 끼워 넣는 닫힌 이름(자산 유형 · 하위 종류 · 거래 유형 · 결제수단 · 입력 칸 이름 …)의 첫 글자만 내린다 —
 * "Add checking" · "Edit installment savings"(groo-design Writing #299 규칙 A). 문장 첫머리 자리 · 화면 이름 · 사용자가 적은 이름에는
 * 쓰지 않는다. 약어 · 고유명사는 그대로 — 첫 두 글자가 대문자면("CMA" · "USD cash" · "ISA") 내리지 않는다(영어 일반명사의 문장 꼴은
 * 첫 글자 하나만 대문자라 두 글자째가 대문자면 약어다). ko 는 대소문자가 없어 그대로. 앱 `core/format/format_locale.dart` 의
 * `lowerFirst` 와 같다.
 */
export const lowerFirst = (s: string): string =>
  /^\p{Lu}\p{Lu}/u.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);

/** 숫자 · 날짜 포맷터의 로케일 — ko-KR / en-US */
export const dsLocale = () =>
  dsLanguage().startsWith("en") ? "en-US" : "ko-KR";

/** 돈 — 한국어 "1,234,567원", 영어 "₩1,234,567"(International Design v106). 빼기 기호는 부르는 쪽이 붙인다 */
export const dsMoney = (n: number) => {
  const v = Math.round(n);
  return dsLanguage().startsWith("en")
    ? `₩${v.toLocaleString("en-US")}`
    : `${v.toLocaleString("ko-KR")}원`;
};

/**
 * 부호 잇기 — U+2060 WORD JOINER(보이지 않고 읽히지 않는 글자). 부호(− · +)와 통화 기호(영어 ₩ · 외화 $ € ¥)는 줄바꿈 규칙(UAX #14)에서
 * 둘 다 앞붙이(PR)라 그 사이가 끊을 자리가 되어 "−" | "₩230,000" 으로 꺾인다. 스펙 돈 규칙("줄은 띄어쓰기에서 먼저 넘기고, 쉼표 뒤는
 * 금액 낱말 하나가 칸보다 길 때만")에서 부호와 금액 사이는 끊을 자리가 아니다 — 부호 바로 뒤에 이 글자를 두어 한 덩어리로 묶는다.
 * 부호 앞(띄어쓰기)은 그대로 끊을 수 있다. 부호 뒤가 숫자인 자리(`−1,000원`)는 원래 붙어 있어 보이는 것이 달라지지 않는다.
 */
export const SIGN_JOINER = "\u2060";

/**
 * 부호 뒤에 {@link SIGN_JOINER} — 바로 뒤에 통화 기호가 오는 자리(외화 `−$5.50` · 영어 원화 `−₩1,000`)에 쓴다. 빈 부호는 빈 글,
 * 이미 이어 둔 부호(영어 [joinWonSign])는 그대로.
 */
export const joinSign = (sign: string): string =>
  !sign || sign.endsWith(SIGN_JOINER) ? sign : `${sign}${SIGN_JOINER}`;

/**
 * 원화 금액 앞 부호 — 영어만 잇는다(영어 원화는 부호 뒤에 ₩ 가 온다 `−₩1,000`). 한국어는 부호 뒤가 숫자라(`−1,000원`) 줄바꿈 규칙이
 * 이미 붙여 두어 글을 바꾸지 않는다. 원화 금액 앞에 부호를 붙이는 자리(`minusOf` · `plusOf` · `kindSign` · 손으로 붙이는 `MINUS`)는 이것을 거친다.
 */
export const joinWonSign = (sign: string): string =>
  dsLanguage().startsWith("en") ? joinSign(sign) : sign;

/**
 * 글을 공백 단위로 쪼갠다 — 금액 낱말(숫자,숫자 가 든 덩어리)만 amount 로 표시. 공백은 앞 글에 붙여 둔다.
 * U+00A0(끊기지 않는 띄어쓰기 — 영어 "1,234 shares" 의 숫자와 단위 사이)은 낱말을 가르지 않는다 — 수와 단위가 한 덩어리다
 * (앱 `keepAllFit` 도 U+0020 에서만 나눈다).
 */
export const splitAmountWords = (
  text: string,
): { text: string; amount: boolean }[] =>
  (text.match(/(?:\S|\u00a0)+[^\S\u00a0]*|[^\S\u00a0]+/g) ?? []).map((w) => ({
    text: w,
    amount: /\d,\d/.test(w),
  }));

/**
 * 숫자 앞 붙임표 — 앞이 글자 · 숫자이고 바로 뒤가 숫자인 붙임표(U+002D). "10-20" · "010-1234-5678" · "2025-11-10" · "D-3".
 * 줄바꿈 규칙(크로미움 keep-all · normal 둘 다)은 붙임표 뒤를 끊을 자리로 두어 "10-" / "20" 으로 꺾는다. 숫자 구간 · 숫자 값은 한 덩어리다
 * (디자인시스템 판정 2026-12-20 "나" — 숫자 · 단위 묶기 · 부호 금액 묶기와 같은 갈래). 앱 `keepAll` 의 `_hyphenBreak`(숫자 앞 붙임표는
 * 자리가 아니다 — UAX #14 LB25)과 같은 자리다. 뒤가 글자인 붙임표("6-digit" · "already-recorded")는 그대로 끊을 자리다.
 * 이미 이어 둔 붙임표(뒤가 U+2060)는 뒤가 숫자가 아니라 다시 잇지 않는다.
 */
const DIGIT_HYPHEN = /(?<=[\p{L}\p{N}]-)(?=\p{Nd})/u;

/**
 * 숫자 앞 붙임표 뒤에 잇기 글자를 둔다 — 붙임표 바로 뒤에 `<span aria-hidden="true">`U+2060`</span>`. 글자(U+2060 WORD JOINER)가
 * 줄바꿈 자리를 막고, 한 줄보다 긴 낱말은 여전히 칸 끝에서 끊긴다(overflow-wrap: break-word — 앱도 같다). 글자를 aria-hidden 상자에 넣어
 * 읽는 이름 · 접근성 트리에 남지 않고(크로미움 실측), 복사한 글에서는 문서 copy 처리(`shared/lib/copy-clean.ts`)가 뺀다 — 붙여 넣으면
 * 원래 글 "10-20" 이다. 요소를 돌려주므로 글 값(입력 칸 값 · 내보내기 · API · aria-label 같은 속성)에는 들어갈 수 없다 — 화면에 그리는
 * 자리에서만 건다. 글이 아니거나 숫자 앞 붙임표가 없으면 받은 그대로 돌려준다. {@link withCommaBreaks} 도 이것을 거친다.
 */
export const joinDigitHyphens = (text: ReactNode): ReactNode => {
  if (typeof text !== "string" || !DIGIT_HYPHEN.test(text)) return text;
  return createElement(Fragment, null, ...digitHyphenParts(text, "j"));
};

/** {@link joinDigitHyphens} 의 조각 — 글 조각과 잇기 상자를 번갈아. key 는 앞머리(prefix)로 겹치지 않게 */
const digitHyphenParts = (text: string, prefix: string): ReactNode[] =>
  text.split(DIGIT_HYPHEN).flatMap((part, i) =>
    i === 0
      ? [part]
      : [
          createElement(
            "span",
            {
              key: `${prefix}${i}`,
              "aria-hidden": "true",
              "data-digit-joiner": "",
            },
            SIGN_JOINER,
          ),
          part,
        ],
  );

/** 낱말 하나를 숫자,숫자 쉼표 뒤마다 `<wbr>` 로 쪼갠다(숫자 앞 붙임표는 잇는다 — {@link joinDigitHyphens}) */
const breakAtCommas = (word: string): ReactNode[] =>
  word
    .split(/(?<=\d,)(?=\d)/)
    .flatMap((part, i) => [
      ...(i === 0 ? [] : [createElement("wbr", { key: i })]),
      ...digitHyphenParts(part, `${i}-`),
    ]);

/**
 * 금액 글을 줄바꿈에 맞게 낸다(03-D 결정 2 B — Typography v114 의 예외): **금액은 띄어쓰기에서 먼저 넘기고, 쉼표 뒤는 금액 낱말 하나가
 * 칸보다 길 때만 꺾는다.** `<wbr>` 은 일반 줄바꿈 기회라 금액에 그냥 걸면 브라우저가 줄을 탐욕적으로 채워 "이체 1,000," / "000원" 이 된다.
 * 그래서 앞뒤에 다른 말이 있는 글에서는 금액 낱말을 `inline-block`(원자 상자)으로 싼다 — 상자는 한 덩어리로 다음 줄에 가고,
 * 상자 폭 = min(낱말 폭, 칸 폭)이라 칸보다 길 때만 안의 `<wbr>`(쉼표 뒤)이 먹는다. 쉼표 뒤 한 묶음마저 칸보다 길면 마지막 수단으로
 * 글자 사이(overflow-wrap:anywhere — 평소 줄 채움에는 쓰이지 않는다)를 쓴다. 금액 하나뿐인 글은 앞에 말이 없어 탐욕 채움이 곧 정답이라 `<wbr>` 만 건다.
 * `<wbr>` · 상자는 글자가 아니라서 읽는 이름 · 복사한 글에 남지 않는다. 쉼표가 없으면(다섯 자리 이하 · 글 값) 글 그대로다.
 * 지표 · 순자산 · 목록 금액(ds 부품)은 글로 받은 금액에 이 함수를 스스로 건다. 요소로 넘기는 값은 부르는 쪽이 건다.
 * 숫자 앞 붙임표("10-20" · "010-1234-5678")는 쉼표가 없는 글에서도 잇는다({@link joinDigitHyphens}) — 이 함수를 거치는 ds 글은 따로 걸지 않아도 된다.
 */
export const withCommaBreaks = (text: ReactNode): ReactNode => {
  if (typeof text !== "string" || !/\d,\d/.test(text))
    return joinDigitHyphens(text);
  const words = splitAmountWords(text);
  if (words.length === 1) return breakAtCommas(text);
  return words.flatMap((w, i) => {
    if (!w.amount) return digitHyphenParts(w.text, `w${i}-`);
    const word = w.text.trimEnd();
    return [
      createElement(
        "span",
        {
          key: i,
          "data-amount-word": "",
          className: "inline-block max-w-full [overflow-wrap:anywhere]",
        },
        ...breakAtCommas(word),
      ),
      // 뒤 공백은 상자 밖에 둔다 — 상자 안 줄 끝 공백은 접혀 다음 낱말과 붙는다
      w.text.slice(word.length),
    ];
  });
};

/** 돈 — {@link dsMoney} 와 같은 글, 쉼표 뒤마다 줄바꿈 자리(`<wbr>`)를 넣어 돌려준다. 이름 · 복사에는 {@link dsMoney}(글)를 쓴다 */
export const dsMoneyText = (n: number): ReactNode =>
  withCommaBreaks(dsMoney(n));
