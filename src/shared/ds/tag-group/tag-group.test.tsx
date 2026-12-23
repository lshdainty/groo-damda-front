// Tag Group 의 동작 — 글자 · 색 · 아이콘 크기는 scripts/check-ds-spec.mjs 가 크로미움에서 스펙 값과 맞춘다.
import { act, createRef, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { withCommaBreaks } from "../i18n";
import { TagGroup, TagGroupItem } from "./tag-group";
import { tagGroupItemMinWidth } from "./tag-group-variants";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(node: ReactNode) {
  act(() => root.render(node));
  return container.firstElementChild as HTMLElement;
}

// 보조 기술이 읽는 글 — aria-hidden 안의 글은 빼고, sr-only 글은 넣는다
function spokenText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (node instanceof Element && node.getAttribute("aria-hidden") === "true")
    return "";
  return Array.from(node.childNodes).map(spokenText).join("");
}

const items = (group: HTMLElement) =>
  Array.from(group.querySelectorAll<HTMLElement>("[data-slot=tag-group-item]"));
const separators = (group: HTMLElement) =>
  Array.from(
    group.querySelectorAll<HTMLElement>("[data-slot=tag-group-separator]"),
  );

const Icon = () => <svg data-testid="icon" />;

describe("TagGroup", () => {
  it("항목 사이에 구분을 스스로 넣는다 — 마지막 항목 뒤에는 없다", () => {
    const group = render(
      <TagGroup>
        <TagGroupItem>식비</TagGroupItem>
        <TagGroupItem>숲길카드</TagGroupItem>
        <TagGroupItem>오후 2:10</TagGroupItem>
      </TagGroup>,
    );
    expect(group.dataset.slot).toBe("tag-group");
    expect(items(group)).toHaveLength(3);
    const seps = separators(group);
    expect(seps).toHaveLength(2);
    // 보이는 구분은 줄이 안 바뀌는 공백 · 가운뎃점 · 공백 — 보조 기술에는 숨긴다
    const glyph = seps[0]!.querySelector("[aria-hidden=true]")!;
    expect(glyph.textContent).toBe(" · ");
    // 구분은 앞 항목과 한 칸이다 — 줄이 바뀌면 앞 줄 끝에 남는다
    const units = group.querySelectorAll("[data-slot=tag-group-unit]");
    expect(units).toHaveLength(3);
    expect(units[0]!.lastElementChild).toBe(seps[0]);
    expect(
      units[2]!.querySelector("[data-slot=tag-group-separator]"),
    ).toBeNull();
  });

  it('보조 기술은 항목마다 끊어 읽는다 — 구분 자리에 보이지 않는 ", "', () => {
    const group = render(
      <TagGroup>
        <TagGroupItem>식비</TagGroupItem>
        <TagGroupItem>숲길카드</TagGroupItem>
        <TagGroupItem>오후 2:10</TagGroupItem>
      </TagGroup>,
    );
    const sr = separators(group)[0]!.querySelector(".sr-only")!;
    expect(sr.textContent).toBe(", ");
    expect(spokenText(group)).toBe("식비, 숲길카드, 오후 2:10");
  });

  it("역할이 없다 — 줄마다 목록으로 읽지 않는다", () => {
    const group = render(
      <TagGroup>
        <TagGroupItem>인사팀</TagGroupItem>
        <TagGroupItem>10월 2일</TagGroupItem>
      </TagGroup>,
    );
    expect(group.tagName).toBe("SPAN");
    expect(group.querySelector("[role]")).toBeNull();
    expect(group.hasAttribute("role")).toBe(false);
  });

  it("빈 항목은 건너뛴다 — 구분이 두 번 찍히거나 끝에 남지 않는다", () => {
    const group = render(
      <TagGroup>
        <TagGroupItem>식비</TagGroupItem>
        {null}
        {false}
        {""}
        {"  "}
        <TagGroupItem>{""}</TagGroupItem>
        <TagGroupItem />
        <TagGroupItem>오후 2:10</TagGroupItem>
      </TagGroup>,
    );
    expect(items(group)).toHaveLength(2);
    expect(separators(group)).toHaveLength(1);
    expect(spokenText(group)).toBe("식비, 오후 2:10");
  });

  it("글 · 숫자 자식은 항목이 되고, 아이콘만 있는 항목은 남긴다", () => {
    const group = render(
      <TagGroup>
        {"식비"}
        {3}
        <TagGroupItem prefixIcon={<Icon />} srLabel="반복" />
      </TagGroup>,
    );
    expect(items(group)).toHaveLength(3);
    expect(separators(group)).toHaveLength(2);
    expect(spokenText(group)).toBe("식비, 3, 반복");
  });

  it("묶음의 톤 · 굵기는 항목의 기본값이고 항목이 덮는다", () => {
    const plain = render(
      <TagGroup>
        <TagGroupItem>할인형</TagGroupItem>
      </TagGroup>,
    );
    expect(items(plain)[0]!.className).toContain("text-fg-neutral-subtle");
    expect(items(plain)[0]!.className).toContain("font-normal");

    const group = render(
      <TagGroup tone="neutral" weight="bold">
        <TagGroupItem>전월 30만원 이상</TagGroupItem>
        <TagGroupItem tone="brand" weight="regular">
          내가 씀
        </TagGroupItem>
      </TagGroup>,
    );
    const [first, second] = items(group);
    expect(first!.className).toContain("text-fg-neutral");
    expect(first!.className).toContain("font-bold");
    expect(second!.className).toContain("text-fg-brand");
    expect(second!.className).toContain("font-normal");
  });

  it("구분은 톤 · 굵기와 관계없이 fg-disabled · 400", () => {
    const group = render(
      <TagGroup tone="brand" weight="bold">
        <TagGroupItem>내가 씀</TagGroupItem>
        <TagGroupItem>3분 전</TagGroupItem>
      </TagGroup>,
    );
    const sep = separators(group)[0]!;
    expect(sep.className).toContain("text-fg-disabled");
    expect(sep.className).toContain("font-normal");
  });

  it("srLabel 을 주면 보이는 글 · 아이콘을 숨기고 그 글을 읽는다", () => {
    const group = render(
      <TagGroup>
        <TagGroupItem>인사팀</TagGroupItem>
        <TagGroupItem prefixIcon={<Icon />} srLabel="조회 12">
          12
        </TagGroupItem>
      </TagGroup>,
    );
    const item = items(group)[1]!;
    const label = item.querySelector("[data-slot=tag-group-item-label]")!;
    expect(label.getAttribute("aria-hidden")).toBe("true");
    expect(item.querySelector(".sr-only")!.textContent).toBe("조회 12");
    expect(spokenText(group)).toBe("인사팀, 조회 12");
  });

  it("아이콘은 늘 숨기고 크기는 묶음이 정한다(12 · 13 · 14), 글과 사이 2", () => {
    const group = render(
      <TagGroup size="t3">
        <TagGroupItem prefixIcon={<Icon />}>12</TagGroupItem>
      </TagGroup>,
    );
    const icon = group.querySelector("[data-slot=tag-group-item-prefix-icon]")!;
    expect(icon.getAttribute("aria-hidden")).toBe("true");
    expect(icon.className).toContain("[&>svg]:size-[13px]");
    expect(icon.className).toContain("mr-x0_5");
    // 앞 아이콘은 글보다 앞이다
    expect(items(group)[0]!.firstElementChild).toBe(icon);
  });

  it("줄바꿈(기본) — 낱말 단위, 뒤 아이콘은 마지막 낱말과 한 덩어리", () => {
    const group = render(
      <TagGroup>
        <TagGroupItem>식비</TagGroupItem>
        <TagGroupItem suffixIcon={<Icon />} srLabel="카드 분할 2건">
          카드 분할 2
        </TagGroupItem>
      </TagGroup>,
    );
    expect(group.className).toContain("inline-block");
    expect(group.className).toContain("break-keep");
    expect(group.className).toContain("[overflow-wrap:break-word]");
    // 항목 + 구분 칸은 nowrap — 줄은 글 안 · 구분 뒤 띄어쓰기에서만 바뀐다
    const unit = group.querySelector("[data-slot=tag-group-unit]")!;
    expect(unit.className).toContain("whitespace-nowrap");
    // 구분은 "\u00a0·" 가 nowrap, 뒤 공백만 normal — 구분 뒤에서만 줄이 바뀐다
    const separator = separators(group)[0]!;
    expect(separator.className).toContain("whitespace-nowrap");
    expect(
      separator.querySelector(
        "[aria-hidden] > [data-meta-separator] > .whitespace-normal",
      )?.textContent,
    ).toBe(" ");

    const label = items(group)[1]!.querySelector(
      "[data-slot=tag-group-item-label]",
    )!;
    expect(label.className).toContain("whitespace-normal");
    const glued = label.querySelector(".whitespace-nowrap")!;
    expect(glued.textContent).toBe("2");
    expect(
      glued.querySelector("[data-slot=tag-group-item-suffix-icon]"),
    ).not.toBeNull();
    expect(label.textContent).toBe("카드 분할 2");
    // wrap 이면 줄어드는 차례를 두지 않는다
    expect(items(group)[0]!.style.flexShrink).toBe("");
  });

  it("줄어드는 항목도 첫 글자 + … 까지 — 항목 최소 폭 2.1em(아이콘이 있으면 + 아이콘 + 2), 두 글자 이하는 글 폭(03-E 결정 5 B)", () => {
    const group = render(
      <TagGroup size="t3" truncate>
        <TagGroupItem>교통</TagGroupItem>
        <TagGroupItem>숲길카드 새싹 체크(1234)</TagGroupItem>
        <TagGroupItem suffixIcon={<Icon />}>오후 2:10 도착</TagGroupItem>
        <TagGroupItem suffixIcon={<Icon />}>ab</TagGroupItem>
      </TagGroup>,
    );
    expect(items(group).map((item) => item.style.minWidth)).toEqual([
      "max-content",
      "2.1em",
      "calc(2.1em + 13px + var(--spacing-x0_5))",
      "max-content",
    ]);
    expect(tagGroupItemMinWidth("가나다", "t2", false)).toBe("2.1em");
    expect(tagGroupItemMinWidth("가나", "t2", false)).toBe("max-content");
    expect(tagGroupItemMinWidth(" 가나 ", "t4", true)).toBe("max-content");
  });

  it("한 줄 말줄임(truncate) — 항목마다 줄어드는 차례, 구분은 줄지 않는다", () => {
    const group = render(
      <TagGroup size="t3" truncate>
        <TagGroupItem>교통</TagGroupItem>
        <TagGroupItem shrink={2}>숲길카드 새싹 체크(1234)</TagGroupItem>
        <TagGroupItem shrink={0} suffixIcon={<Icon />}>
          오후 2:10
        </TagGroupItem>
      </TagGroup>,
    );
    expect(group.className).toContain("inline-flex");
    expect(group.className).toContain("whitespace-nowrap");
    expect(group.className).toContain("max-w-full");
    // 칸을 지워 항목 · 구분이 묶음의 flex 칸이 된다
    expect(
      group.querySelector("[data-slot=tag-group-unit]")!.className,
    ).toContain("contents");
    expect(items(group).map((item) => item.style.flexShrink)).toEqual([
      "1",
      "2",
      "0",
    ]);
    for (const sep of separators(group)) {
      expect(sep.className).toContain("shrink-0");
    }
    const last = items(group)[2]!;
    const label = last.querySelector("[data-slot=tag-group-item-label]")!;
    // 글 칸은 grid(열 minmax(0, max-content)) — 말줄임은 그 안의 글 상자가 한다(groo-design#344)
    expect(label.className).toContain("grid-cols-[minmax(0,max-content)]");
    expect(label.firstElementChild!.className).toContain("truncate");
    // 글만 말줄임 — 뒤 아이콘은 글 밖이라 잘리지 않는다
    expect(
      label.querySelector("[data-slot=tag-group-item-suffix-icon]"),
    ).toBeNull();
    expect(last.lastElementChild!.getAttribute("data-slot")).toBe(
      "tag-group-item-suffix-icon",
    );
  });

  it("줄어든 항목은 줄어든 폭 그대로다 — 줄어들기 전 폭(flex-basis · width)을 붙잡지 않고, 구분은 항목 바로 뒤에 붙는다(말줄임 뒤 빈칸 0)", () => {
    const group = render(
      <TagGroup size="t3" truncate>
        <TagGroupItem shrink={0}>식비</TagGroupItem>
        <TagGroupItem shrink={2}>
          주거래 월급통장 아주아주 긴 이름의 통장 별칭입니다
        </TagGroupItem>
        <TagGroupItem shrink={0}>13:15</TagGroupItem>
      </TagGroup>,
    );
    for (const item of items(group)) {
      // 폭은 flex(shrink · 최소 폭)만 정한다 — 고정 폭 · 기준 폭이 있으면 줄어든 뒤 항목 오른쪽에 빈칸이 남는다
      expect(item.style.width).toBe("");
      expect(item.style.flexBasis).toBe("");
      expect(item.style.flexGrow).toBe("");
      const label = item.querySelector("[data-slot=tag-group-item-label]")!;
      expect(label.firstElementChild!.className).toContain("truncate");
    }
    // 항목 · 구분이 번갈아 한 줄에 바로 이어진다(사이에 다른 칸 · 여백 없음)
    const seq = Array.from(group.querySelectorAll("[data-slot=tag-group-unit]"))
      .flatMap((u) => Array.from(u.children))
      .map((c) => c.getAttribute("data-slot"));
    expect(seq).toEqual([
      "tag-group-item",
      "tag-group-separator",
      "tag-group-item",
      "tag-group-separator",
      "tag-group-item",
    ]);
  });

  it("쓰는 쪽의 className · style · ref 를 받는다", () => {
    const groupRef = createRef<HTMLSpanElement>();
    const itemRef = createRef<HTMLSpanElement>();
    const group = render(
      <TagGroup ref={groupRef} className="mt-x1" truncate>
        <TagGroupItem ref={itemRef} style={{ maxWidth: 80 }}>
          식비
        </TagGroupItem>
      </TagGroup>,
    );
    expect(groupRef.current).toBe(group);
    expect(group.className).toContain("mt-x1");
    expect(itemRef.current).toBe(items(group)[0]);
    expect(itemRef.current!.style.maxWidth).toBe("80px");
    expect(itemRef.current!.style.flexShrink).toBe("1");
  });

  it("truncate 는 가로로 자른다 — 줄지 않는 항목만으로 폭이 모자라도 넘친 글이 옆 칸(금액)을 덮지 않는다", () => {
    const group = render(
      <TagGroup truncate>
        <TagGroupItem shrink={0}>카페 · 간식 · 디저트 모임</TagGroupItem>
      </TagGroup>,
    );
    expect(group.className).toContain("overflow-x-clip");
    const wrap = render(<TagGroup>식비</TagGroup>);
    expect(wrap.className).not.toContain("overflow-x-clip");
  });
});

describe('줄바꿈 모드 — 금액 낱말로 끝나는 항목 뒤 구분 "\u00a0·" (groo-design #325 · #326)', () => {
  it('금액 낱말로 끝나는 항목 — 구분 머리 "\u00a0·" 는 상자 안 끝(흐린색 · aria-hidden), 구분 칸에는 뒤 공백만 — 읽는 구분은 ", "(줄 모양은 scripts/check-a11y-text.mjs 가 크로미움 · WebKit 에서 잰다)', () => {
    const group = render(
      <TagGroup size="t3">
        <TagGroupItem>{withCommaBreaks("연회비 국내 12,000원")}</TagGroupItem>
        <TagGroupItem>{withCommaBreaks("실적 300,000원")}</TagGroupItem>
      </TagGroup>,
    );
    const [box, lastBox] = [
      ...group.querySelectorAll<HTMLElement>("[data-amount-word]"),
    ];
    const cell = box!.parentElement!;
    // 낱말 칸 — 상자 하나만 담는 nowrap(앞 띄어쓰기는 칸 밖 · 글 덩이 안이라 그대로 줄바꿈 자리)
    expect(cell.dataset.boxCell).toBe("");
    expect(cell.className).toBe("whitespace-nowrap");
    expect(cell.childNodes).toHaveLength(1);
    expect(cell.previousSibling?.textContent).toMatch(/ $/);
    // 상자 안은 normal — 쉼표 뒤 끊을 자리가 살고, 끝에 구분 머리가 마지막 조각에 붙는다(상자가 칸보다 넓으면 "000원 ·" 로 함께 꺾인다)
    expect(box!.className).toContain("whitespace-normal");
    expect(box!.querySelector("[data-comma-break]")).not.toBeNull();
    const head = box!.lastElementChild!;
    expect(head.hasAttribute("data-meta-separator")).toBe(true);
    expect(head.getAttribute("aria-hidden")).toBe("true");
    expect(head.className).toBe(
      "whitespace-nowrap font-normal text-fg-disabled",
    );
    expect(head.textContent).toBe("\u00a0·");
    // 끝 항목은 구분이 없다
    expect(lastBox!.querySelector("[data-meta-separator]")).toBeNull();
    // 구분 칸 — 뒤 공백(normal, 다음 항목 앞 줄바꿈 자리) · 읽는 ", "
    const separator = separators(group)[0]!;
    expect(separator.querySelector("[data-meta-separator]")).toBeNull();
    const tail = separator.querySelector("[aria-hidden] > .whitespace-normal")!;
    expect(tail.textContent).toBe(" ");
    expect(separator.querySelector(".sr-only")?.textContent).toBe(", ");
    expect(spokenText(group)).toBe("연회비 국내 12,000원, 실적 300,000원");
  });

  it('글로 끝나는 항목 뒤 구분은 ds 구분 조각(MetaSeparator) — "\u00a0·" nowrap · 뒤 공백 normal', () => {
    const group = render(
      <TagGroup size="t3">
        <TagGroupItem>{withCommaBreaks("연회비 15,000원 이상")}</TagGroupItem>
        <TagGroupItem>실적</TagGroupItem>
      </TagGroup>,
    );
    expect(
      group.querySelector("[data-amount-word] [data-meta-separator]"),
    ).toBeNull();
    const glyph = separators(group)[0]!.querySelector(
      "[aria-hidden] > [data-meta-separator]",
    )!;
    expect(glyph.className).toBe("whitespace-nowrap");
    expect(glyph.textContent).toBe("\u00a0· ");
  });

  it("truncate 는 구분 글자를 한 덩이(pre)로 둔다", () => {
    const group = render(
      <TagGroup truncate>
        <TagGroupItem>식비</TagGroupItem>
        <TagGroupItem>신한카드</TagGroupItem>
      </TagGroup>,
    );
    const glyph = separators(group)[0]!.querySelector("[aria-hidden]")!;
    expect(glyph.childNodes).toHaveLength(1);
    expect(glyph.textContent).toBe("\u00a0· ");
  });
});

// truncate 의 줄 나눔(groo-design#344) — 이름 항목은 첫 글자 + "…" 까지 먼저 줄고, 그래도 넘치면 들어가지 못한 칸을 항목째 다음 줄로.
// jsdom 은 배치를 하지 않으므로 여기서는 짜임(RUN · FIXED · flex-wrap · grid 글 칸)을 보고, 배치 결과는 아래 크로미움 실측으로 둔다.
// 크로미움 141.0.7390.37 headless(playwright 1.56.1), 카탈로그 /dev/ds?spec=tag-group 의 장면(data-scene), t3 · 글자 100%(2026-12-23):
//   tag-shrink-first  폭 160  [오후 2:10 (0) · 카페 · 간식 · 디저트 모임 장소]  → 1줄. 이름이 100.1 로 줄어 "…"(통째로 넘어가지 않음)
//   tag-wrap-fixed    폭 100  [아시아나카드 · 신용 (0) · 마일리지 (0)]           → 2줄. 1줄 "아시아나카드 · 신용 ·"(구분은 1줄 끝,
//                     카드사는 최소 27.3 이 아니라 남은 폭 57.9 로 다시 넓어짐) · 2줄 "마일리지"(잘리지 않음)
//   tag-wrap-run      폭 110  [오후 2:10 (0) · 식비 · 숲길카드 새싹 체크]        → 2줄. 1줄 "오후 2:10 ·" · 2줄 "식비 · 숲길카드…"
//                     (이어진 이름 항목은 한 묶음으로 넘어간다)
//   tag-120           폭 120  [교통 · 숲길카드 새싹 체크(1234) · 오후 2:10 도착] → 1줄(모두 이름 항목 — 한 묶음, 최소 폭이면 줄 끝이 잘림)
describe("truncate — 줄어도 넘치면 항목째 다음 줄(groo-design#344)", () => {
  const slots = (group: HTMLElement) =>
    Array.from(group.children).map((c) => c.getAttribute("data-slot"));
  const textOf = (box: Element) =>
    Array.from(box.querySelectorAll("[data-slot=tag-group-item]")).map(
      (i) => i.textContent,
    );

  it("묶음은 flex-wrap — 들어가지 못한 칸이 다음 줄로 간다", () => {
    const group = render(
      <TagGroup size="t3" truncate>
        <TagGroupItem>식비</TagGroupItem>
      </TagGroup>,
    );
    expect(group.className).toContain("flex-wrap");
  });

  it("이어진 이름 항목은 RUN 한 칸, 줄지 않는 항목은 FIXED 한 칸 — 차례대로", () => {
    const group = render(
      <TagGroup size="t3" truncate>
        <TagGroupItem shrink={0}>오후 2:10</TagGroupItem>
        <TagGroupItem>식비</TagGroupItem>
        <TagGroupItem shrink={2}>숲길카드 새싹 체크</TagGroupItem>
        <TagGroupItem shrink={0}>5,600원</TagGroupItem>
        <TagGroupItem>메모</TagGroupItem>
      </TagGroup>,
    );
    expect(slots(group)).toEqual([
      "tag-group-fixed",
      "tag-group-run",
      "tag-group-fixed",
      "tag-group-run",
    ]);
    const boxes = Array.from(group.children);
    expect(boxes.map(textOf)).toEqual([
      ["오후 2:10"],
      ["식비", "숲길카드 새싹 체크"],
      ["5,600원"],
      ["메모"],
    ]);
    // 읽는 글은 그대로 — 칸을 나눠도 항목마다 쉼표
    expect(spokenText(group)).toBe(
      "오후 2:10, 식비, 숲길카드 새싹 체크, 5,600원, 메모",
    );
  });

  it("이름만 길 때 통째로 넘어가지 않고 먼저 줄어든다 — RUN 은 바탕 폭 0 · 최소 폭 min-content, 글 칸의 최소 폭은 0", () => {
    const group = render(
      <TagGroup size="t3" truncate>
        <TagGroupItem shrink={0}>오후 2:10</TagGroupItem>
        <TagGroupItem>카페 · 간식 · 디저트 모임 장소</TagGroupItem>
      </TagGroup>,
    );
    const run = group.querySelector("[data-slot=tag-group-run]")!;
    // 줄을 나눌 때 RUN 은 줄어든 폭(min-content = 항목마다 최소 폭의 합)으로 세고, 줄 안에서는 글 폭(max-content)까지 넓어진다
    for (const c of [
      "flex-[1_1_0px]",
      "min-w-[min-content]",
      "max-w-[max-content]",
    ])
      expect(run.className).toContain(c);
    const name = items(group)[1]!;
    // 항목의 최소 폭은 첫 글자 + "…"(2.1em), 글 칸은 grid 열 minmax(0, max-content) — min-content 가 글 폭이 아니라 최소 폭이 된다
    expect(name.style.minWidth).toBe("2.1em");
    const label = name.querySelector("[data-slot=tag-group-item-label]")!;
    expect(label.className).toContain("grid-cols-[minmax(0,max-content)]");
    expect(label.firstElementChild!.className).toContain("truncate");
    expect(label.textContent).toBe("카페 · 간식 · 디저트 모임 장소");
  });

  it("줄지 않는 항목(FIXED)은 줄지도 넓어지지도 않는다 — 구분은 그 칸 끝에 붙어 앞 줄 끝에 남는다", () => {
    const group = render(
      <TagGroup size="t3" truncate>
        <TagGroupItem>아시아나카드</TagGroupItem>
        <TagGroupItem shrink={0}>신용</TagGroupItem>
        <TagGroupItem shrink={0}>마일리지</TagGroupItem>
      </TagGroup>,
    );
    const [run, credit, mileage] = Array.from(group.children);
    expect(run!.getAttribute("data-slot")).toBe("tag-group-run");
    expect(credit!.className).toContain("flex-none");
    // 항목 + 뒤 구분이 한 칸(칸 안의 묶음 칸은 contents) — 칸째 넘어가므로 구분만 다음 줄 머리로 가지 않는다
    const inner = (box: Element) =>
      Array.from(box.querySelectorAll("[data-slot=tag-group-unit] > *")).map(
        (c) => c.getAttribute("data-slot"),
      );
    expect(inner(credit!)).toEqual(["tag-group-item", "tag-group-separator"]);
    expect(inner(run!)).toEqual(["tag-group-item", "tag-group-separator"]);
    expect(inner(mileage!)).toEqual(["tag-group-item"]);
  });

  it("wrap(기본)은 칸을 나누지 않는다", () => {
    const group = render(
      <TagGroup size="t3">
        <TagGroupItem shrink={0}>오후 2:10</TagGroupItem>
        <TagGroupItem>식비</TagGroupItem>
      </TagGroup>,
    );
    expect(slots(group)).toEqual(["tag-group-unit", "tag-group-unit"]);
    expect(group.className).not.toContain("flex-wrap");
  });
});
