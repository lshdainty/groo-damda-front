import {
  cloneElement,
  createElement,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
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
 * 메타 줄 구분 — 앞 낱말 + U+00A0(끊기지 않는 띄어쓰기) + "·" + 보통 띄어쓰기. 메타 줄이 줄을 바꿀 때 "·" 가 새 줄 맨 앞에 오지 않고 앞
 * 항목의 마지막 낱말과 함께 넘어간다 — "우리 가족" / "12 · 중요" 이고 "우리 가족 12" / "· 중요" 가 아니다(groo-design #325 — DESIGN
 * 줄바꿈 절 "메타 줄 구분 " · " 은 앞 낱말에 붙어 줄 끝에 남습니다", 사용자 결정 2026-12-21). Tag Group 의 구분 글자도 이 상수 하나다
 * (`tag-group.tsx` — 두 벌로 두지 않는다). 줄바꿈 자리(`breakPoint`)를 넣지 않으므로 읽는 이름 · 복사할 글은 원래 글 그대로다(NBSP 는
 * 띄어쓰기로 읽히고 브라우저는 띄어쓰기로 복사한다). 문장 안 나열(" · " 로 이은 낱말)에는 쓰지 않는다. 코드에서 손으로 " · " 를 잇지
 * 않는다 — `meta-separator-usage.test.ts` 가 막는다.
 */
export const META_SEPARATOR = "\u00a0· ";

/** 빈 항목 — null · undefined · false · "" (숫자 0 은 남긴다) */
const isEmptyPart = (p: unknown) =>
  p === null || p === undefined || p === false || p === "";

/**
 * 메타 줄 항목을 {@link META_SEPARATOR} 로 잇는다 — 빈 항목(null · undefined · false · "")은 뺀다(숫자 0 은 남긴다).
 * 요소 사이에 끼울 때는 상수를 바로 쓴다(`{META_SEPARATOR}`). 앞 항목이 원자 상자(금액 · 구간 낱말 상자 · {@link DateRangeText})로
 * 끝날 수 있으면 {@link joinMetaNodes} 로 잇는다.
 */
export const joinMeta = (
  parts: ReadonlyArray<string | number | null | undefined | false>,
): string => parts.filter((p) => !isEmptyPart(p)).join(META_SEPARATOR);

// 구분 조각의 두 쪽 — "\u00a0·"(앞 낱말에 붙는 쪽) · 뒤 띄어쓰기(줄바꿈 자리)
const META_SEPARATOR_HEAD = META_SEPARATOR.trimEnd();
const META_SEPARATOR_TAIL = META_SEPARATOR.slice(META_SEPARATOR_HEAD.length);

/**
 * 요소로 그리는 메타 줄 구분 — 글은 {@link META_SEPARATOR} 그대로이고(읽는 이름 · 복사할 글이 같다) "\u00a0·" 는 nowrap, 뒤 띄어쓰기만
 * normal 이다. 글로 끝나는 항목 뒤에 쓴다 — 앞이 원자 상자(금액 · 구간 낱말 · 날짜 구간)면 머리 "\u00a0·" 는 상자 안 끝에 두고
 * ({@link withTrailingMetaHead}) 상자 밖에는 뒤 띄어쓰기({@link MetaSeparatorTail})만 둔다(groo-design #325 · #326, 디자인시스템 판정
 * "상자 안 끝 구분"). Tag Group 구분(wrap)도 이 조각들이다 — 짜임을 두 벌로 두지 않는다. 손으로 "\u00a0·" 를 짜지
 * 않는다(`meta-separator-usage.test.ts`).
 */
export function MetaSeparator(): ReactNode {
  return createElement(
    "span",
    { "data-meta-separator": "", className: "whitespace-nowrap" },
    META_SEPARATOR_HEAD,
    createElement(
      "span",
      { className: "whitespace-normal" },
      META_SEPARATOR_TAIL,
    ),
  );
}

/** 상자 밖 뒤 띄어쓰기 — 상자 안 끝 구분 머리({@link withTrailingMetaHead}) 뒤의 줄바꿈 자리(normal) */
export function MetaSeparatorTail(): ReactNode {
  return createElement(
    "span",
    { className: "whitespace-normal" },
    META_SEPARATOR_TAIL,
  );
}

/** 상자 안 끝 구분 머리 — "\u00a0·"(nowrap). 읽는 구분은 따로 둔다(Tag Group ", " · joinMetaNodes 원문) — aria-hidden */
const trailingHeadNode = (className?: string): ReactNode =>
  createElement(
    "span",
    {
      key: "meta-head",
      "aria-hidden": "true",
      "data-meta-separator": "",
      className: className
        ? `whitespace-nowrap ${className}`
        : "whitespace-nowrap",
    },
    META_SEPARATOR_HEAD,
  );

// 원자 상자 표시 — 금액 낱말 · 구간 낱말 · 구간의 쉼표 든 쪽 숫자({@link withCommaBreaks}) · 이름 붙은 값({@link asOneChunk})
const BOX_MARKS = [
  "data-amount-word",
  "data-range-word",
  "data-range-side",
  "data-chunk",
];
const SKIP = Symbol("skip");
const asList = (children: ReactNode): ReactNode[] =>
  Array.isArray(children) ? children : [children];

/** {@link withTrailingMetaHead} 의 훑기 — 끝(빈 글 · null 은 건너뜀)이 원자 상자면 머리를 넣은 새 노드, 글이면 null */
const placeTrailingHead = (
  node: ReactNode,
  className?: string,
): ReactNode | typeof SKIP | null => {
  if (node === null || node === undefined || typeof node === "boolean")
    return SKIP;
  if (typeof node === "string") return node.trim() === "" ? SKIP : null;
  if (Array.isArray(node)) {
    for (let i = node.length - 1; i >= 0; i--) {
      const r = placeTrailingHead(node[i] as ReactNode, className);
      if (r === SKIP) continue;
      if (r === null) return null;
      const copy = [...node];
      copy[i] = r;
      return copy;
    }
    return SKIP;
  }
  if (!isValidElement(node)) return null;
  const el = node as ReactElement<Record<string, unknown>>;
  if (el.type === DateRangeText)
    return cloneElement(node as ReactElement<DateRangeTextProps>, {
      trailingHead: { className },
    });
  const children = el.props.children as ReactNode;
  if (BOX_MARKS.some((m) => m in el.props)) {
    // 상자 안 끝이 또 원자 상자(쉼표가 든 구간의 뒤 숫자 — data-range-side)면 그 안으로 — 머리는 가장 안쪽 상자의 마지막 조각에 붙는다
    const inner = placeTrailingHead(children, className);
    return inner !== null && inner !== SKIP
      ? cloneElement(el, undefined, ...asList(inner))
      : cloneElement(
          el,
          undefined,
          ...asList(children),
          trailingHeadNode(className),
        );
  }
  if (typeof el.type !== "string" && el.type !== Fragment) return null;
  const r = placeTrailingHead(children, className);
  if (r === SKIP || r === null) return r;
  return cloneElement(el, undefined, ...asList(r));
};

/**
 * 항목 끝이 원자 상자(금액 · 구간 낱말 상자 · {@link DateRangeText} 의 뒤 날짜)면 그 상자 안 끝에 구분 머리 "\u00a0·" 를 넣은 새 항목을,
 * 아니면(글로 끝남 · 알 수 없는 부품) null 을 돌려준다. 뒤 띄어쓰기({@link MetaSeparatorTail})와 읽는 구분은 부르는 쪽이 상자 밖에 둔다.
 *
 * 원자 상자 뒤는 NBSP 가 와도 줄바꿈 자리라, 구분을 상자 밖에 두면 엔진마다 어긋난다(실측) — 크로미움은 상자가 칸 폭을 다 쓸 때 "·" 를
 * 다음 줄에 홀로 두고, WebKit 은 상자와 다른 칸이면 "·" 를 다음 줄 맨 앞에, 한 nowrap 칸이면 칸 밖으로 넘긴다. 상자 안 끝이면 NBSP 로
 * 마지막 조각에 붙어 상자 안에서 함께 꺾인다 — "3,000,000," / "000원 ·"(groo-design #326, 디자인시스템 판정 "상자 안 끝 구분").
 * `className` 은 머리 글자의 꾸밈(Tag Group 의 흐린 구분색)이다.
 */
export const withTrailingMetaHead = (
  node: ReactNode,
  className?: string,
): ReactNode | null => {
  const r = placeTrailingHead(node, className);
  return r === SKIP ? null : r;
};

/**
 * 요소가 든 메타 줄 항목을 {@link MetaSeparator} 로 잇는다 — 빈 항목은 {@link joinMeta} 와 같이 뺀다. 앞 항목이 원자 상자로 끝나는
 * 자리(날짜 구간 {@link DateRangeText} · 금액 상자)에 쓴다 — 예: 일정 줄 "종일 · 11월 29일~12월 2일 · 우리 가족".
 * 원자 상자로 끝나는 항목은 구분 머리를 상자 안 끝에 넣고({@link withTrailingMetaHead}) 뒤 띄어쓰기만 상자 밖에 둔다. 머리는
 * aria-hidden 이라 읽는 구분 "\u00a0·" 는 상자 밖 원문 한 벌(sr-only)이 맡는다 — 읽는 이름은 {@link META_SEPARATOR} 로 이은 글 그대로다.
 */
export const joinMetaNodes = (parts: ReadonlyArray<ReactNode>): ReactNode => {
  const kept = parts.filter((p) => !isEmptyPart(p));
  const out: ReactNode[] = [];
  kept.forEach((p, i) => {
    const hasNext = i < kept.length - 1;
    const placed = hasNext ? withTrailingMetaHead(p) : null;
    if (placed !== null) {
      out.push(
        placed,
        createElement(
          "span",
          { key: `sr${i}`, "data-readable-text": "", className: READABLE_TEXT },
          META_SEPARATOR_HEAD,
        ),
        createElement(MetaSeparatorTail, { key: `tail${i}` }),
      );
      return;
    }
    out.push(p);
    if (hasNext) out.push(createElement(MetaSeparator, { key: `sep${i}` }));
  });
  return createElement(Fragment, null, ...out);
};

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

/** 잇기 글자 — U+2060 WORD JOINER(보이지 않고 읽히지 않는 글자). 줄바꿈 자리를 막는다. 글 값에는 넣지 않고 {@link withJoiners} 의 aria-hidden 상자 안에만 둔다 */
const JOINER = "\u2060";

/**
 * 잇는 자리 — 줄바꿈 규칙(UAX #14, 크로미움 keep-all · normal)은 끊을 자리로 두지만 디자인시스템이 한 덩어리로 보는 곳. 둘이다.
 *
 * - **숫자 앞 붙임표** — 앞이 글자 · 숫자이고 바로 뒤가 숫자인 붙임표(U+002D). "10-20" · "010-1234-5678" · "2025-11-10" · "D-3".
 *   크로미움은 붙임표 뒤를 끊을 자리로 두어 "10-" / "20" 으로 꺾는다. 숫자 구간 · 숫자 값은 한 덩어리다(디자인시스템 판정 2026-12-20 "나").
 *   앱 `keepAll` 의 `_hyphenBreak`(숫자 앞 붙임표는 자리가 아니다 — UAX #14 LB25)과 같은 자리다. 뒤가 글자인 붙임표("6-digit" ·
 *   "already-recorded")는 그대로 끊을 자리다.
 * - **부호 뒤 통화 기호** — 부호(+ · − · -)와 통화 기호(영어 원화 ₩ · 외화 $ € ¥ £, 유니코드 Sc)는 둘 다 앞붙이(PR)라 그 사이가 끊을 자리가 되어
 *   "−" | "₩230,000" 으로 꺾인다. 스펙 돈 규칙("줄은 띄어쓰기에서 먼저 넘기고, 쉼표 뒤는 금액 낱말 하나가 칸보다 길 때만")에서 부호와 금액 사이는
 *   끊을 자리가 아니다. 부호 앞이 글자 · 숫자면(낱말 속 붙임표) 부호로 보지 않는다. 부호 뒤가 숫자인 자리(한국어 `−1,000원`)는 원래 붙어 있다.
 *
 * 숫자 사이 구간 기호(`~` · `–`)는 잇지 않고 끊을 자리의 차례를 둔다 — {@link RANGE_POINT}.
 */
const JOIN_POINT =
  /(?<=[\p{L}\p{N}]-)(?=\p{Nd})|(?<=(?:^|[^\p{L}\p{N}])[+\-\u2212])(?=\p{Sc})/u;

/**
 * 숫자 구간의 구간 기호 뒤 — 앞뒤가 숫자인 `~`(한국어) · `–`(en dash, 영어). "11~20" · "11–20"(표 넘김 범위 — groo-design #318) ·
 * "6,172,701–6,172,800". 양 끝에 통화 기호 · 단위가 붙어도 같은 숫자 구간이다(groo-design #320 — DESIGN.md 줄바꿈 절 구간 줄) — 앞 숫자
 * 뒤 단위(한국어 `원` · 통화 기호) · 뒤 숫자 앞 통화 기호(영어 `₩` · `$`)를 건너 본다: "10,000원~50,000원" · "600~1,799원" ·
 * "₩10,000–₩50,000". 영어 "–₩" 의 `–` 는 en dash(구간 기호)라 부호 뒤 통화 기호 잇기({@link JOIN_POINT} — 빼기 U+2212 "−₩")가 아니다.
 * 구간은 한 낱말로 묶되, 칸보다 길면 줄을 **띄어쓰기 → 구간 기호 뒤 → 쉼표 뒤(숫자 하나가 칸보다 길 때만) →
 * 칸 끝** 차례로 넘긴다(groo-design #319 — DESIGN.md 줄바꿈 절 "구간은 구간 기호 뒤에서 먼저 넘깁니다"). 기호는 앞 숫자에 붙어 앞 줄 끝에
 * 남는다 — "6,172,701–" / "6,172,800"(틀린 꼴 "6,172,701–6," / "172,800"). {@link rangeParts} 가 그 차례를 만든다.
 * 숫자에 붙여 쓴 단위는 모두 같다(디자인시스템 판정 — DESIGN.md 구간 줄의 원 · ₩ 은 예시): "50~100%" · "3~6개월" · "50%~100%" ·
 * "3개월~6개월간"(단위 뒤에 글이 더 붙어도). 구간은 한 양의 양 끝이라, 앞 숫자에 단위가 붙은 구간은 뒤 숫자 뒤에 **같은 단위**가 올 때만
 * 구간이다 — "1개~3박스" 는 구간이 아니다. 날짜 · 시각도 같다("1일~30일" · "10시~12시" — DESIGN.md 날짜 구간도 기호 뒤에서 먼저 끊는다).
 * 띄어 쓴 단위(영어 "10–50 MB")는 숫자 구간 "10–50" 만 묶고 단위 낱말은 그대로다.
 * 한 낱말 안에 단위가 다른 "1일~9월"("9월 1일~9월 30일" — 앞이 글자인 날짜 구간)과 기호 뒤에 끊는 자리(U+200B)를 둔 구간은 건드리지 않는다
 * — 날짜 구간은 {@link DateRangeText}, 앱은 `keepAllRange` 의 몫이다.
 * 단위를 맞춰 보느라 잡는 무리(`unit`)가 있어 `split` 에 바로 넣지 않고 {@link rangeSides} 로 나눈다.
 */
const RANGE_POINT =
  /(?<=\p{Nd}\p{Sc}?[~\u2013])(?=\p{Sc}?\p{Nd})|(?<=\p{Nd}(?<unit>[\p{L}%‰°℃]+)[~\u2013])(?=\p{Sc}?\p{Nd}[\p{Nd},.]*\k<unit>)/u;

/** {@link RANGE_POINT} 를 글 전체에서 찾는 짝(g) */
const RANGE_POINTS = new RegExp(RANGE_POINT.source, "gu");

/** 숫자 구간 낱말을 구간 기호 뒤마다 나눈 쪽들 — 기호는 앞쪽 끝에 남는다 */
const rangeSides = (word: string): string[] => {
  const cuts = [...word.matchAll(RANGE_POINTS)].map((m) => m.index);
  return [0, ...cuts].map((start, i) =>
    word.slice(start, cuts[i] ?? word.length),
  );
};

/**
 * 잇는 자리({@link JOIN_POINT} — 숫자 앞 붙임표 · 부호 뒤 통화 기호)에 잇기 글자를 둔다 — 그 자리에 `<span aria-hidden="true" data-joiner>`
 * U+2060`</span>`. 글자가 줄바꿈 자리를 막고, 한 줄보다 긴 낱말은 여전히 칸 끝에서 끊긴다(overflow-wrap: break-word — 앱도 같다. nowrap 상자를
 * 쓰지 않는 까닭). 글자를 aria-hidden 상자에 넣어 읽는 이름 · 접근성 트리에 남지 않고(U+2060 을 글에 바로 넣으면 크로미움 이름에 그대로 남는다 —
 * 실측), 복사한 글에서는 문서 copy 처리(`shared/lib/copy-clean.ts`)가 뺀다 — 붙여 넣으면 원래 글 "10-20" · "−₩1,000" 이다.
 * 숫자 구간({@link RANGE_POINT})은 구간 기호 뒤 줄바꿈 차례({@link rangeParts})로 낸다.
 * 요소를 돌려주므로 글 값(입력 칸 값 · 내보내기 · API · aria-label · title 같은 속성 · 글 비교)에는 들어갈 수 없다 — 글 값은 원문 그대로 쓰고,
 * 화면에 그리는 자리에서만 건다. 글이 아니거나 잇는 자리 · 구간이 없으면 받은 그대로 돌려준다. {@link withCommaBreaks} 도 이것을 거친다.
 * 이은 글은 한 덩이({@link asOneRun} — 인라인 `<span data-text-run>`)로 돌려준다.
 */
export const withJoiners = (text: ReactNode): ReactNode => {
  if (typeof text !== "string") return text;
  if (RANGE_POINT.test(text)) return withRanges(text);
  if (!JOIN_POINT.test(text)) return text;
  return asOneRun(joinerParts(text, "j"));
};

/**
 * 조각 여럿(글 조각 · 잇기 상자 · 끊을 자리 · 금액 낱말 상자)을 인라인 `<span data-text-run>` 하나로 싸 한 덩이로 돌려준다. 조각이 하나면 그대로.
 *
 * 조각을 그대로(Fragment · 배열) 돌려주면 부르는 쪽 부모가 flex · grid 일 때 요소 조각이 저마다 flex · grid 칸이 된다 — 글 조각 "D-" ·
 * 잇기 상자 · "1" 이 세 칸으로 서서 inline-grid 타일(ds 목록 ListTile)에서 "D-" / "1" 로 세로로 갈렸다(2026-12-20 QA 5차 21, #773 뒤
 * 회귀). 덩이 하나면 부모가 무엇이든 한 칸(flex · grid 항목)이 되고 그 안은 글 흐름 그대로다 — 인라인 상자는 줄바꿈 · 글자 모양 · 읽는 이름 ·
 * 복사한 글을 바꾸지 않는다. 부르는 자리마다 감싸지 않아도 되게 글 함수가 싼다.
 */
const asOneRun = (parts: ReactNode[]): ReactNode =>
  parts.length === 1
    ? parts[0]
    : createElement("span", { "data-text-run": "" }, ...parts);

/** {@link withJoiners} 의 조각 — 글 조각과 잇기 상자를 번갈아. key 는 앞머리(prefix)로 겹치지 않게 */
const joinerParts = (text: string, prefix: string): ReactNode[] =>
  text.split(JOIN_POINT).flatMap((part, i) =>
    i === 0
      ? [part]
      : [
          createElement(
            "span",
            {
              key: `${prefix}${i}`,
              "aria-hidden": "true",
              "data-joiner": "",
            },
            JOINER,
          ),
          part,
        ],
  );

/** 끊을 자리 글자 — U+200B ZERO WIDTH SPACE. 잇기 글자처럼 글 값에는 넣지 않고 {@link breakPoint} 의 aria-hidden 상자 안에만 둔다 */
const BREAK = "\u200b";

/**
 * 끊을 자리 — `<span aria-hidden="true" data-{kind}-break>`U+200B`</span>`. 쉼표 뒤(`comma`) · 숫자 구간 기호 뒤(`range`) · 날짜 구간 기호
 * 뒤({@link DateRangeText} — `range`)가 모두 이것 하나를 쓴다. 줄바꿈 자리를 내는 방법은 이것뿐이다.
 *
 * HTML 의 단어 끊기 요소(word break opportunity)를 쓰지 않는 까닭 — 크로미움은 그 요소를 내용으로 짓는 이름(단추 · 제목 · 목록 줄 · 링크)에
 * 띄어쓰기로 남긴다. "1,000,000원" 이 "1, 000, 000원" 으로 읽혔다(크로미움 141 실측, WebKit 26 은 붙여 읽는다). U+200B 는 줄바꿈 규칙에서
 * 같은 끊을 자리라 줄 모양은 그대로이고(크로미움 · WebKit 줄 27/27 같음 — `scripts/check-a11y-text.mjs`), 글자를 aria-hidden 상자에 넣어
 * 이름 · 접근성 트리에 남지 않는다(U+200B 를 글에 바로 넣으면 이름에 그대로 남는다 — 실측). 복사한 글에서는 문서 copy 처리
 * (`shared/lib/copy-clean.ts`)가 뺀다.
 * 요소를 돌려주므로 글 값(입력 칸 값 · aria-label · title · 글 비교)에는 넣지 않는다.
 */
export const breakPoint = (kind: "comma" | "range", key?: string): ReactNode =>
  createElement(
    "span",
    { key, "aria-hidden": "true", [`data-${kind}-break`]: "" },
    BREAK,
  );

/** 낱말 하나를 숫자,숫자 쉼표 뒤마다 끊을 자리({@link breakPoint})로 쪼갠다(잇는 자리는 잇는다 — {@link withJoiners}) */
const breakAtCommas = (word: string, prefix = ""): ReactNode[] =>
  word
    .split(/(?<=\d,)(?=\d)/)
    .flatMap((part, i) => [
      ...(i === 0 ? [] : [breakPoint("comma", `${prefix}c${i}`)]),
      ...joinerParts(part, `${prefix}${i}-`),
    ]);

/**
 * 칸보다 길 때만 안의 줄바꿈 자리가 먹는 원자 상자 — 폭 = min(글 폭, 칸 폭), 안 자리마저 모자라면 마지막 수단으로 글자 사이.
 * 상자 안은 white-space 를 normal 로 되돌린다 — 바깥 낱말 칸({@link BOX_CELL})이 nowrap 이어도 안의 쉼표 뒤 · 구간 기호 뒤 자리가 산다
 */
const FIT_BOX =
  "inline-block max-w-full whitespace-normal [overflow-wrap:anywhere]";

/**
 * 낱말 상자를 싸는 칸(nowrap) — 원자 상자 뒤는 NBSP 가 와도 줄바꿈 자리라(CSS Text — 원자 inline 앞뒤) 글 덩이(보통 normal) 안의
 * "12,000원" 상자와 뒤에 붙는 구분 "\u00a0·"(Tag Group) 사이에서 줄이 바뀌어 "·" 가 다음 줄 맨 앞에 왔다. 구분은 앞 낱말에 붙어 줄 끝에
 * 남아야 한다(groo-design #325 · #326). 그 자리를 무엇이 정하는지는 엔진마다 다르다(실측) — 크로미움은 상자 부모의 white-space, WebKit 은
 * 상자 뒤 글의 white-space 다. 이 칸이 크로미움 쪽을 막는다. 칸은 inline 이라 칸 앞 · 뒤 띄어쓰기는 그대로 줄바꿈 자리다 — 상자는 여전히
 * 띄어쓰기에서 통째로 넘어간다. 구분은 상자 밖에 두지 않는다 — 상자가 칸 폭을 다 쓰면(글이 칸보다 길어 안에서 꺾인 상자) 밖 "·" 는
 * 크로미움에서 다음 줄에 홀로, WebKit 에서 칸 밖으로 간다. 그래서 머리 "\u00a0·" 는 상자 안 끝({@link withTrailingMetaHead}), 상자 밖은
 * 뒤 띄어쓰기뿐이다. 구분을 글로 잇는 메타 줄(joinMeta)은 NBSP 가 낱말 안이라 "·" 가 처음부터 상자 안에 든다
 */
const BOX_CELL = "whitespace-nowrap";

/** 낱말 상자(들)를 {@link BOX_CELL} 로 싼다 */
const inBoxCell = (key: string, ...boxes: ReactNode[]): ReactNode =>
  createElement(
    "span",
    { key, "data-box-cell": "", className: BOX_CELL },
    ...boxes,
  );

/**
 * 숫자 구간 낱말 하나({@link RANGE_POINT})를 구간 기호 뒤 끊을 자리({@link breakPoint} `range`)로 나눈다. 쉼표가 든 쪽 숫자("6,172,701–")는
 * 원자 상자(`data-range-side`)로 싸 안의 쉼표 뒤 자리는 그 숫자 하나가 칸보다 길 때만 먹게 한다 — 상자 사이의 구간 기호 뒤 자리가 쉼표 뒤보다
 * 먼저다. 쉼표가 없는 쪽은 글 그대로(구간 기호 뒤 말고는 끊을 자리가 없다). 기호는 앞쪽 끝에 두어 앞 줄 끝에 남는다.
 * 두 쪽 상자가 띄어쓰기 없이 붙어 있어 내용으로 짓는 이름에는 상자 경계에 띄어쓰기가 하나 남는다 — "6,172,701– 6,172,800"(크로미움 ·
 * WebKit 모두. display 가 inline 이 아닌 상자 앞뒤에 엔진이 띄어쓰기를 넣는다). 쉼표가 없는 구간("11~20")은 상자가 없어 원문 그대로 읽힌다.
 */
const rangeParts = (word: string, prefix: string): ReactNode[] =>
  rangeSides(word).flatMap((side, i) => [
    ...(i === 0 ? [] : [breakPoint("range", `${prefix}r${i}`)]),
    ...(/\d,\d/.test(side)
      ? [
          createElement(
            "span",
            {
              key: `${prefix}s${i}`,
              "data-range-side": "",
              className: FIT_BOX,
            },
            ...withGluedMark(side, `${prefix}s${i}-`, (body, key) =>
              breakAtCommas(body, key),
            ),
          ),
        ]
      : withGluedMark(side, `${prefix}s${i}-`, (body, key) =>
          joinerParts(body, key),
        )),
  ]);

/**
 * 글자 뒤에 붙은 구간 기호 — 끝의 `~` 앞이 글자(한국어 단위 "원" · 날짜 "일" 등)인 자리. en dash(`–`, BA)는 앞이 무엇이든 줄바꿈 규칙이
 * 기호 앞을 막아(UAX #14 LB21) 잇지 않는다
 */
const MARK_AFTER_LETTER = /(?<=\p{L})~$/u;

/**
 * 구간 기호를 앞 글자에 잇는다 — 기호가 줄 첫머리에 오거나 혼자 한 줄이 되지 않게(groo-design #319 · #320 · DESIGN.md 2859 날짜 구간).
 * 크로미움 keep-all 은 한글(ID)과 `~`(AL) 사이를 끊을 자리로 둔다 — 앞쪽 상자(금액 "10,000원~" · 날짜 "11월 29일~")가 칸보다 넓어 안에서 꺾일 때
 * 그 자리가 먹어 "10,000원" / "~" · "11월 29일" / "~" 가 됐다(실측). 그 자리에 잇기 글자({@link JOINER} — aria-hidden 상자, 읽는 이름 ·
 * 복사에는 남지 않는다)를 둬 기호가 앞 낱말 끝에 붙어 다니게 한다 — 상자 안 끝 구분 머리(#798)와 같은 원리다. 숫자 · 닫는 괄호 뒤 기호는
 * 줄바꿈 규칙이 이미 붙인다(NU × AL · NU × BA · CP × AL). [parts] 는 기호 앞 글을 그리는 함수다.
 */
const withGluedMark = (
  side: string,
  key: string,
  parts: (body: string, key: string) => ReactNode[],
): ReactNode[] => {
  if (!MARK_AFTER_LETTER.test(side)) return parts(side, key);
  const body = side.slice(0, -1);
  return [
    ...parts(body, key),
    createElement(
      "span",
      { key: `${key}m`, "aria-hidden": "true", "data-joiner": "" },
      JOINER,
    ),
    side.slice(-1),
  ];
};

/** 원문 한 벌 — 눈에 안 보이고(sr-only) 고를 수 없다(select-none). {@link withReadableText} 만 쓴다 */
const READABLE_TEXT = "sr-only select-none";

/**
 * 읽는 원문과 보이는 상자를 나눈다 — `[<span data-readable-text class="sr-only select-none">원문</span>, <span aria-hidden data-visual-text>보이는 조각</span>]`.
 * 붙은 두 원자 상자(inline-block)는 내용으로 짓는 이름에서 경계에 띄어쓰기를 만든다(크로미움 · WebKit — display 가 inline 이 아닌 상자 앞뒤).
 * 그래서 보이는 상자는 aria-hidden 으로 이름에서 빼고, 이름은 원문 한 벌이 맡는다. 원문 한 벌은 고를 수 없어(user-select: none) 복사에는 보이는
 * 상자만 들어간다(끊을 자리 U+200B 는 copy 처리가 뺀다) — 붙여 넣은 글은 원문 한 벌이다. 두 원자 상자가 붙는 자리(쉼표가 든 숫자 구간 · 날짜
 * 구간)에만 쓴다 — 다른 글은 상자가 띄어쓰기와 맞닿아 이 나눔이 필요 없다. 원문 두 벌은 이 함수만 만든다(사용처에서 따로 쓰지 않는다).
 */
export const withReadableText = (
  text: string,
  visual: ReactNode,
  key?: string,
  visualProps: Record<string, string> = {},
): ReactNode[] => [
  createElement(
    "span",
    {
      key: key === undefined ? undefined : `${key}t`,
      "data-readable-text": "",
      className: READABLE_TEXT,
    },
    text,
  ),
  createElement(
    "span",
    {
      key: key === undefined ? undefined : `${key}v`,
      "aria-hidden": "true",
      "data-visual-text": "",
      ...visualProps,
    },
    visual,
  ),
];

/**
 * 날짜 구간 글 — "10월 25일 (토)~10월 27일 (월)" · "Nov 29–Dec 2" · "2025년 12월 29일~2026년 1월 4일" 한 글(DESIGN.md 2859 날짜 구간).
 * 구간 기호는 로케일 문구(`ds` datePicker.rangeSeparator — 한국어 `~` · 영어 en dash, 앞뒤를 붙여 쓴다)이고 줄바꿈 차례는 앱과 같다:
 * ① 줄은 기호 뒤에서 먼저 바꾼다 — 앞 날짜는 기호까지 한 덩어리라 기호가 줄 첫머리나 혼자 한 줄에 오지 않는다("11월 29일" / "~12월 2일" 금지).
 * ② 한 덩어리가 칸보다 넓을 때만 그 날짜 안의 띄어쓰기에서 바꾼다 — "Nov" / "29–Dec 2" 처럼 날짜 안에서 먼저 꺾이지 않는다. 낱말 안은
 *    자르지 않는다(`break-keep`: "2025년 1|2월" 금지). 덩어리를 inline-block 으로 둬 칸에 들어가면 쪼개지지 않고 통째로 내려간다.
 * 두 덩어리 사이 끊을 자리는 {@link breakPoint} `range` 다(숫자 구간 · 금액 쉼표와 같은 것 하나). 붙은 두 원자 상자는 이름에 경계 띄어쓰기를
 * 만들어, 보이는 상자는 aria-hidden 으로 두고 이름은 원문 한 벌({@link withReadableText})이 맡는다 — 이름 · 복사는 원문 그대로다.
 * 뒤 날짜 상자 뒤는 원자 상자 뒤라 NBSP 가 와도 줄바꿈 자리다 — 상자를 낱말 칸(nowrap)으로 싸고, 뒤에 항목이 오면 구분 머리 "\u00a0·" 는
 * 뒤 날짜 상자 안 끝에 둔다(`trailingHead` — {@link withTrailingMetaHead} 가 정한다).
 * 여러 줄이 될 수 있는 자리(일정 상세 · 일정 줄 · 카드 이용 기간 · 주간 보고 머리 · 설명 문장 · 빠른 추가 날짜 값)에 쓴다. 한 줄 자리(칩 ·
 * 칸 값 · 한 줄 단추)는 그 부품의 한 줄 · "…" 규칙을 따라 맨 글 그대로 둔다. 요소라 글 값(aria-label · title · 비교)에는 쓰지 않는다.
 */
export interface DateRangeTextProps {
  start: string;
  end: string;
  /**
   * 뒤 날짜 상자 안 끝에 메타 줄 구분 머리 "\u00a0·" 를 넣는다(마지막 낱말에 붙는다, aria-hidden) — `className` 은 머리의 꾸밈.
   * 뒤 띄어쓰기 · 읽는 구분은 상자 밖에서 부르는 쪽이 둔다. 직접 쓰지 말고 {@link withTrailingMetaHead} 가 정한다(뒤에 항목이 있을 때만)
   */
  trailingHead?: { className?: string };
}

export function DateRangeText({
  start,
  end,
  trailingHead,
}: DateRangeTextProps): ReactNode {
  const separator = dsText("datePicker.rangeSeparator");
  return createElement(
    "span",
    { "data-slot": "date-range-text", className: "min-w-0 break-keep" },
    ...withReadableText(
      `${start}${separator}${end}`,
      [
        // 기호는 앞 날짜 끝 글자에 잇는다({@link withGluedMark}) — 앞 상자가 칸보다 넓어 안에서 꺾여도 "~" 가 줄 첫머리에 오지 않는다
        createElement(
          "span",
          { key: "s", className: "inline-block max-w-full" },
          ...withGluedMark(`${start}${separator}`, "s-", (body) => [body]),
        ),
        breakPoint("range", "b"),
        // 뒤 날짜 상자는 낱말 칸({@link BOX_CELL})으로 싼다 — 구간 뒤에 붙는 구분 "\u00a0·" 가 상자 뒤에서 줄을 바꿔 다음 줄 맨 앞에
        // 오지 않게(크로미움은 상자 부모의 white-space 로 정한다 — 금액 낱말 상자와 같다, groo-design #325 · #326). 상자 안은 normal 로
        // 되돌려 날짜가 칸보다 넓을 때 안의 띄어쓰기에서 바뀐다(②)
        inBoxCell(
          "e",
          createElement(
            "span",
            {
              key: "e",
              className: "inline-block max-w-full whitespace-normal",
            },
            end,
            // 뒤에 항목이 오면 구분 머리 "\u00a0·" 는 상자 안 끝 — 뒤 날짜의 마지막 낱말에 붙어 상자 안에서 함께 꺾인다({@link withTrailingMetaHead})
            trailingHead ? trailingHeadNode(trailingHead.className) : null,
          ),
        ),
      ],
      "range",
    ),
  );
}

/** 쉼표가 든 쪽이 있는 구간 낱말인가 — 두 쪽 원자 상자가 붙는다 */
const hasRangeSideBox = (word: string) =>
  RANGE_POINT.test(word) && rangeSides(word).some((side) => /\d,\d/.test(side));

/**
 * 낱말 하나를 그리는 조각 — 구간 낱말은 {@link rangeParts}, 금액 낱말(숫자,숫자)은 쉼표 뒤 자리, 나머지는 잇는 자리만. 앞뒤에 다른 말이 있으면
 * (`alone` 아님) 구간 · 금액 낱말을 원자 상자로 싸 띄어쓰기에서 먼저 넘긴다 — 상자는 한 덩어리로 다음 줄에 가고, 칸보다 길 때만 안의 자리가 먹는다.
 */
const wordParts = (
  w: { text: string; amount: boolean },
  i: number,
  alone: boolean,
): ReactNode[] => {
  const word = w.text.trimEnd();
  const range = RANGE_POINT.test(word);
  if (!range && !w.amount) return joinerParts(w.text, `w${i}-`);
  const inner = range
    ? rangeParts(word, `w${i}-`)
    : breakAtCommas(word, `w${i}-`);
  // 쉼표가 든 구간 — 보이는 상자는 aria-hidden, 이름은 원문 한 벌({@link withReadableText})
  const dual = range && hasRangeSideBox(word);
  if (alone)
    return [
      ...(dual ? withReadableText(word, inner, `w${i}-`) : inner),
      w.text.slice(word.length),
    ];
  if (dual)
    return [
      inBoxCell(
        `w${i}-cell`,
        ...withReadableText(word, inner, `w${i}-`, {
          "data-range-word": "",
          className: FIT_BOX,
        }),
      ),
      w.text.slice(word.length),
    ];
  return [
    inBoxCell(
      `w${i}-cell`,
      createElement(
        "span",
        {
          key: i,
          [range ? "data-range-word" : "data-amount-word"]: "",
          className: FIT_BOX,
        },
        ...inner,
      ),
    ),
    // 뒤 공백은 상자 밖에 둔다 — 상자 안 줄 끝 공백은 접혀 다음 낱말과 붙는다
    w.text.slice(word.length),
  ];
};

/** 구간이 든 글 — 낱말마다 {@link wordParts}, 한 덩이로 */
const withRanges = (text: string): ReactNode => {
  const words = splitAmountWords(text);
  const alone = words.filter((w) => w.text.trim() !== "").length === 1;
  return asOneRun(words.flatMap((w, i) => wordParts(w, i, alone)));
};

/**
 * 금액 글을 줄바꿈에 맞게 낸다(03-D 결정 2 B — Typography v114 의 예외): **금액은 띄어쓰기에서 먼저 넘기고, 쉼표 뒤는 금액 낱말 하나가
 * 칸보다 길 때만 꺾는다.** 쉼표 뒤 끊을 자리({@link breakPoint} `comma`)는 일반 줄바꿈 기회라 금액에 그냥 걸면 브라우저가 줄을 탐욕적으로
 * 채워 "이체 1,000," / "000원" 이 된다. 그래서 앞뒤에 다른 말이 있는 글에서는 금액 낱말을 `inline-block`(원자 상자)으로 싼다 — 상자는 한
 * 덩어리로 다음 줄에 가고, 상자 폭 = min(낱말 폭, 칸 폭)이라 칸보다 길 때만 안의 쉼표 뒤 자리가 먹는다. 쉼표 뒤 한 묶음마저 칸보다 길면
 * 마지막 수단으로 글자 사이(overflow-wrap:anywhere — 평소 줄 채움에는 쓰이지 않는다)를 쓴다. 금액 하나뿐인 글은 앞에 말이 없어 탐욕 채움이
 * 곧 정답이라 쉼표 뒤 자리만 건다. 끊을 자리는 aria-hidden 이라 읽는 이름에 남지 않고, 복사한 글에서는 copy 처리가 U+200B 를 뺀다. 금액 낱말
 * 상자는 늘 띄어쓰기(또는 글 끝)와 맞닿아 상자 경계가 이름에 띄어쓰기를 더하지 않는다. 쉼표가 없으면(다섯 자리 이하 · 글 값) 글 그대로다.
 * 지표 · 순자산 · 목록 금액(ds 부품)은 글로 받은 금액에 이 함수를 스스로 건다. 요소로 넘기는 값은 부르는 쪽이 건다.
 * 잇는 자리(숫자 앞 붙임표 "10-20" · 부호 뒤 통화 기호 "−₩1,000")는 쉼표가 없는 글에서도 잇는다({@link withJoiners}) — 이 함수를 거치는 ds 글은 따로 걸지 않아도 된다.
 * 숫자 구간("6,172,701–6,172,800")은 구간 기호 뒤가 쉼표 뒤보다 먼저다({@link RANGE_POINT}).
 * 조각이 여럿이면 한 덩이({@link asOneRun})로 싸 돌려준다 — flex · grid 부모의 바로 아래에 두어도 한 칸이다.
 */
export const withCommaBreaks = (text: ReactNode): ReactNode => {
  if (typeof text !== "string" || !/\d,\d/.test(text)) return withJoiners(text);
  if (RANGE_POINT.test(text)) return withRanges(text);
  const words = splitAmountWords(text);
  if (words.length === 1) return asOneRun(breakAtCommas(text));
  return asOneRun(words.flatMap((w, i) => wordParts(w, i, false)));
};

/**
 * 이름 붙은 값("총자산 포함 예" · "마감일 2026-12-25")을 한 덩어리로 묶는다 — 메타 줄은 항목 사이 구분 뒤에서만 바뀌고 이름과 값은 갈라지지
 * 않는다. 덩어리 하나가 칸보다 길 때만(큰 글씨) 안의 띄어쓰기에서 바뀐다({@link FIT_BOX}). 뒤에 항목이 오면 구분 머리는 상자 안 끝에
 * 붙는다({@link withTrailingMetaHead}).
 */
export const asOneChunk = (text: string): ReactNode =>
  inBoxCell(
    "chunk",
    createElement(
      "span",
      { key: "b", "data-chunk": "", className: `${FIT_BOX} break-keep` },
      withCommaBreaks(text),
    ),
  );

/** 돈 — {@link dsMoney} 와 같은 글, 쉼표 뒤마다 끊을 자리({@link breakPoint})를 넣어 돌려준다. 글 값(aria-label · title · 비교)에는 {@link dsMoney}(글)를 쓴다 */
export const dsMoneyText = (n: number): ReactNode =>
  withCommaBreaks(dsMoney(n));
