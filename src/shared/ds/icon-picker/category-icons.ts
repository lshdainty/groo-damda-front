import spec from "@/shared/ds/spec/category-icons.json";
import koDs from "@/locales/ko/ds.json";

import { dsLanguage, dsText } from "@/shared/ds/i18n";

/*
 * Groo 카테고리 아이콘 세트 — 카테고리 · 저축 목표에 붙이는 아이콘을 고르는 Icon Picker 의 범위(2026-10-09).
 * 원본은 groo-design specs/components/category-icons.yaml 이고, 이 레포는 그 JSON(src/shared/ds/spec/category-icons.json —
 * npm run design:sync 가 가져온다)을 그대로 읽는다. 148개 · 13 묶음의 표를 TS 로 한 번 더 옮겨 적지 않는다(웹 · 앱이 같은 YAML 에서
 * 만든다 — 표가 둘이 되면 어긋난다). 아이콘 그림만 category-icon-glyphs.ts 가 id 에 잇는다.
 *
 * lucide 전체(2,007)를 열지 않고 카테고리에 쓸 만한 것만 묶음으로 둔다(사용자 결정 15A). 화면에 내는 이름 · 묶음 · 찾는 말은 번역 문구다
 * (icon-picker.md "이름 · 찾는 말은 번역 문구에 둡니다") — i18n/translations.csv 의 ds `categoryIcons.name.{id}` ·
 * `categoryIcons.group.{묶음 키}` · `categoryIcons.aliases.{id}`(쉼표로 나눔). 한국어 문구는 표의 name · groups · aliases 와 같은 글이고
 * (icon-picker.test.tsx 가 맞춘다), 표의 한국어는 묶음 · 저장 값을 잇는 키로만 쓴다. 영어 lucide 이름(id)은 저장 값일 뿐 화면에 내지 않는다.
 *
 *   findCategoryIcon(id)       저장 값(lucide 이름) → 세트의 한 줄. id 또는 lucideAliases(옛 이름 — 서버 시드의 home)로 찾는다.
 *                              세트 밖 · 빈 값이면 null — 빈 값(null · "")은 DEFAULT_CATEGORY_ICON(태그)으로 그리고, 세트 밖 저장 값은
 *                              지우지 않고 그대로 그린다(lucide-react/dynamic 의 DynamicIcon)
 *   categoryIconName(icon)     지금 화면 언어의 이름 — 칸의 이름(보조 기술 · 툴팁) · 트리거의 값 글("커피" · "Coffee")
 *   categoryIconGroupName(g)   지금 화면 언어의 묶음 머리("식비" · "Food")
 *   searchCategoryIcons(query) 찾는 말 → 걸린 아이콘(세트 차례 그대로). 지금 화면 언어의 이름 · 찾는 말과 id 를 소문자로 바꾸고 공백을
 *                              모두 뺀 뒤 부분 일치다(ko "커피" → 커피 · 원두, "월세" → 집 · en "coffee" → Coffee · Coffee beans).
 *                              다른 언어의 찾는 말로는 찾지 않는다 — 걸린 칸 이름에 찾는 말이 보이지 않게 된다. 빈 찾는 말이면 세트 전체
 */

export interface CategoryIcon {
  /** lucide 이름(kebab) — 저장 값 */
  readonly id: string;
  /** 묶음 — 표의 묶음 이름("식비" · "카페" …). 화면에는 categoryIconGroupName 으로 낸다 */
  readonly group: string;
  /** 표의 한국어 이름 — 세트 안에서 겹치지 않는다. 화면에는 categoryIconName 으로 낸다(번역 문구) */
  readonly name: string;
  /** 표의 한국어 찾는 말 — 찾기는 searchCategoryIcons 가 지금 화면 언어의 찾는 말로 한다 */
  readonly aliases: readonly string[];
  /** 같은 아이콘의 다른 lucide 이름(옛 이름) — 저장 값이 이 이름이어도 이 아이콘을 고른 것으로 본다 */
  readonly lucideAliases?: readonly string[];
}

/** 기본 아이콘(태그) — 아이콘이 없는 항목 · 새 카테고리의 처음 값 */
export const DEFAULT_CATEGORY_ICON: string = spec.data.default;

/** 묶음 차례 */
export const CATEGORY_ICON_GROUPS: readonly string[] = spec.data.groups;

/** 세트 — 표 차례 그대로 */
export const CATEGORY_ICONS: readonly CategoryIcon[] = spec.data.entries;

// 찾는 말 · 표의 글 — 소문자로 바꾸고 공백을 모두 뺀다(웹 · 앱이 같은 규칙으로)
const normalize = (value: string) => value.toLowerCase().replace(/\s+/g, "");

// 저장 값 → 세트의 한 줄(id 와 lucideAliases 모두)
const BY_ID = new Map<string, CategoryIcon>();
for (const icon of CATEGORY_ICONS) {
  BY_ID.set(icon.id, icon);
  for (const alias of icon.lucideAliases ?? []) BY_ID.set(alias, icon);
}

// 묶음 이름(표) → 문구 키 — 한국어 문구(ko/ds.json 의 categoryIcons.group.*)를 거꾸로 읽는다. 코드에 묶음 이름을 다시 적지 않는다
const GROUP_PREFIX = "categoryIcons.group.";
const GROUP_KEYS = new Map<string, string>(
  Object.entries(koDs as Record<string, string>)
    .filter(([key]) => key.startsWith(GROUP_PREFIX))
    .map(([key, ko]) => [ko, key.slice(GROUP_PREFIX.length)]),
);

/** 묶음의 문구 키(식비 → food) — 문구가 없는 묶음이면 null */
export const categoryIconGroupKey = (group: string): string | null =>
  GROUP_KEYS.get(group) ?? null;

// 문구 — 키가 없으면(표에 새로 더했는데 문구를 빠뜨린 아이콘) 표의 한국어로 떨어진다. 키 이름을 화면에 내지 않는다
const textOr = (key: string, fallback: string) => {
  const text = dsText(key);
  return text === key || text === "" ? fallback : text;
};

/** 지금 화면 언어의 아이콘 이름 — 칸의 이름(보조 기술 · 툴팁) · 트리거의 값 글 */
export const categoryIconName = (icon: CategoryIcon): string =>
  textOr(`categoryIcons.name.${icon.id}`, icon.name);

/** 지금 화면 언어의 묶음 머리 */
export function categoryIconGroupName(group: string): string {
  const key = categoryIconGroupKey(group);
  return key == null ? group : textOr(`${GROUP_PREFIX}${key}`, group);
}

/** 지금 화면 언어의 찾는 말 — 문구는 쉼표로 나눈다 */
export function categoryIconAliases(icon: CategoryIcon): readonly string[] {
  const key = `categoryIcons.aliases.${icon.id}`;
  const text = dsText(key);
  if (text === key || text === "") return icon.aliases;
  return text
    .split(",")
    .map((alias) => alias.trim())
    .filter((alias) => alias !== "");
}

// 아이콘마다 찾는 글(지금 화면 언어의 이름 · 찾는 말 · id) — 표 차례 그대로. 언어가 바뀌면 다시 만든다
let haystack: {
  readonly language: string;
  readonly items: readonly {
    readonly icon: CategoryIcon;
    readonly keys: readonly string[];
  }[];
} | null = null;
function haystackOf(language: string) {
  if (haystack?.language !== language) {
    haystack = {
      language,
      items: CATEGORY_ICONS.map((icon) => ({
        icon,
        keys: [
          categoryIconName(icon),
          ...categoryIconAliases(icon),
          icon.id,
        ].map(normalize),
      })),
    };
  }
  return haystack.items;
}

/** 저장 값(lucide 이름) → 세트의 한 줄. id 또는 lucideAliases 로 찾고, 세트 밖 · 빈 값이면 null */
export function findCategoryIcon(
  id: string | null | undefined,
): CategoryIcon | null {
  const key = id?.trim() ?? "";
  if (key === "") return null;
  return BY_ID.get(key) ?? null;
}

/**
 * 찾는 말 → 걸린 아이콘(세트 차례). 지금 화면 언어의 이름 · 찾는 말과 id 의 부분 일치 — 소문자로 바꾸고 공백을 뺀 뒤.
 * 빈 찾는 말이면 세트 전체
 */
export function searchCategoryIcons(query: string): readonly CategoryIcon[] {
  const q = normalize(query);
  if (q === "") return CATEGORY_ICONS;
  return haystackOf(dsLanguage())
    .filter(({ keys }) => keys.some((k) => k.includes(q)))
    .map(({ icon }) => icon);
}

/** 묶음마다 아이콘 — 묶음 차례 · 표 차례 그대로. 아이콘이 없는 묶음은 두지 않는다 */
export const CATEGORY_ICON_SECTIONS: readonly {
  readonly group: string;
  readonly icons: readonly CategoryIcon[];
}[] = CATEGORY_ICON_GROUPS.map((group) => ({
  group,
  icons: CATEGORY_ICONS.filter((icon) => icon.group === group),
})).filter((section) => section.icons.length > 0);
