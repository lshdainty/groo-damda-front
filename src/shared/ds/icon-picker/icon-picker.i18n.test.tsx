// Icon Picker 의 화면 언어 — 묶음 머리 · 칸 이름 · 트리거 값 · 찾기가 지금 화면 언어를 따른다(icon-picker.md "이름 · 찾는 말은
// 번역 문구에 둡니다"). en 화면에 한국어 카탈로그 이름이 나오던 결함(QA — 카테고리 편집 · 저축 목표)을 막는다.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import i18next from "i18next";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import enDs from "@/locales/en/ds.json";
import koDs from "@/locales/ko/ds.json";
import spec from "@/shared/ds/spec/category-icons.json";

import {
  CATEGORY_ICON_GROUPS,
  CATEGORY_ICONS,
  searchCategoryIcons,
} from "./category-icons";
import { IconPicker, IconPickerPanel } from "./icon-picker";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const HANGUL = /[ㄱ-ㆎ가-힣]/;
const ko = koDs as Record<string, string>;
const en = enDs as Record<string, string>;
const split = (text: string | undefined) =>
  (text ?? "").split(",").map((alias) => alias.trim());

let container: HTMLDivElement;
let root: Root;

beforeAll(async () => {
  await i18next.init({
    lng: "en",
    fallbackLng: "ko",
    ns: ["ds"],
    defaultNS: "ds",
    keySeparator: false,
    interpolation: { escapeValue: false },
    resources: { en: { ds: enDs }, ko: { ds: koDs } },
  });
});
afterAll(async () => {
  await i18next.changeLanguage("ko");
});

beforeEach(async () => {
  await i18next.changeLanguage("en");
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));
  Element.prototype.scrollIntoView = () => undefined;
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

function render(node: ReactNode) {
  act(() => root.render(node));
}

const cellNames = () =>
  Array.from(document.querySelectorAll('[role="option"]'), (c) =>
    c.getAttribute("aria-label"),
  );
const headers = () =>
  Array.from(
    document.querySelectorAll("[data-slot=icon-picker-group-header]"),
    (h) => h.textContent,
  );
const panel = (query = "") => (
  <IconPickerPanel
    surface="sheet"
    selectedId={null}
    query={query}
    onQueryChange={() => {}}
    onSelect={() => {}}
  />
);
// 트리거의 값 글 — 버튼을 덮는 콘텐츠 층에 있다
const triggerText = () =>
  container
    .querySelector("[data-icon-picker]")!
    .closest("[data-slot=text-input], div")!.parentElement!.textContent;

/**
 * 표(category-icons.json — groo-design YAML)의 한국어 이름은 " · " 를 보통 띄어쓰기로 잇고, 화면 문구(translations.csv)는 구분 " · " 를
 * 모두 앞 낱말에 붙인 NBSP 꼴로 둔다(groo-design #326). 표의 이름을 화면 꼴로 옮겨 맞춘다.
 */
const asShown = (name: string) => name.split(" · ").join("\u00a0· ");

describe("번역 문구 — 세트의 이름 · 묶음 · 찾는 말이 ko · en 둘 다 있다", () => {
  it("한국어 문구는 표(category-icons.json)와 같은 글이다", () => {
    for (const icon of spec.data.entries) {
      expect(ko[`categoryIcons.name.${icon.id}`], icon.id).toBe(
        asShown(icon.name),
      );
      expect(split(ko[`categoryIcons.aliases.${icon.id}`]), icon.id).toEqual(
        icon.aliases,
      );
    }
    const groups = Object.entries(ko)
      .filter(([key]) => key.startsWith("categoryIcons.group."))
      .map(([, text]) => text);
    expect(groups).toEqual(spec.data.groups);
  });

  it("영어 문구가 모두 있고 한글이 없다 — 이름은 세트 안에서 겹치지 않는다", () => {
    const enKeys = Object.keys(en).filter((key) =>
      key.startsWith("categoryIcons."),
    );
    expect(enKeys.sort()).toEqual(
      Object.keys(ko)
        .filter((key) => key.startsWith("categoryIcons."))
        .sort(),
    );
    for (const key of enKeys) {
      expect(en[key], key).not.toBe("");
      expect(en[key], key).not.toMatch(HANGUL);
    }
    const names = spec.data.entries.map((icon) =>
      en[`categoryIcons.name.${icon.id}`]!.toLowerCase(),
    );
    expect(new Set(names).size).toBe(spec.data.entries.length);
  });
});

describe("en 화면", () => {
  it("묶음 머리 · 칸 이름에 한글이 없다", () => {
    render(panel());
    expect(headers()).toHaveLength(CATEGORY_ICON_GROUPS.length);
    expect(headers().slice(0, 3)).toEqual(["Food", "Cafe", "Transport"]);
    for (const header of headers()) expect(header).not.toMatch(HANGUL);
    expect(cellNames()).toHaveLength(CATEGORY_ICONS.length);
    for (const name of cellNames()) expect(name).not.toMatch(HANGUL);
    expect(cellNames()[0]).toBe("Meal");
  });

  it('찾기 "coffee" — 커피 아이콘이 영어 이름으로 걸린다', () => {
    expect(searchCategoryIcons("coffee").map((icon) => icon.id)).toEqual([
      "coffee",
      "bean",
    ]);
    // lucide 이름이 아닌 영어 찾는 말로도 걸린다
    expect(searchCategoryIcons("latte").map((icon) => icon.id)).toEqual([
      "coffee",
    ]);
    render(panel("coffee"));
    expect(cellNames()).toEqual(["Coffee", "Coffee beans"]);
  });

  it("다른 언어(한국어)의 이름 · 찾는 말로는 찾지 않는다", () => {
    expect(searchCategoryIcons("커피")).toHaveLength(0);
    expect(searchCategoryIcons("월세")).toHaveLength(0);
    expect(searchCategoryIcons("rent").map((icon) => icon.id)).toEqual([
      "house",
    ]);
  });

  it('트리거 값 — 저축 목표의 돼지저금통은 "Savings", 빈 값은 "Tag"', () => {
    render(<IconPicker value="piggy-bank" />);
    expect(triggerText()).toContain("Savings");
    expect(triggerText()).not.toMatch(HANGUL);
    act(() => root.render(<IconPicker value="" />));
    expect(triggerText()).toContain("Tag");
  });
});

describe("ko 화면 — 그대로", () => {
  beforeEach(async () => {
    await i18next.changeLanguage("ko");
  });

  it("묶음 머리 · 칸 이름 · 트리거 값이 한국어 그대로다", () => {
    render(panel());
    expect(headers()).toEqual([...CATEGORY_ICON_GROUPS]);
    expect(cellNames()).toEqual(
      CATEGORY_ICONS.map((icon) => asShown(icon.name)),
    );
    act(() => root.render(<IconPicker value="piggy-bank" />));
    expect(triggerText()).toContain("저금");
  });

  it('찾기 — "커피" → 커피 · 원두, "월세" → 집, lucide 이름 "coffee" 도 그대로', () => {
    expect(searchCategoryIcons("커피").map((icon) => icon.name)).toEqual([
      "커피",
      "원두",
    ]);
    expect(searchCategoryIcons("월세").map((icon) => icon.name)).toEqual([
      "집",
    ]);
    expect(searchCategoryIcons("coffee").map((icon) => icon.name)).toEqual([
      "커피",
    ]);
  });
});
