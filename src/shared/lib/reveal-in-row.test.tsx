import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { Chip, ChipGroup, InputChip } from "@/shared/ds/chip";
import { ChipTabsList, ChipTabsTrigger, Tabs } from "@/shared/ds/tabs";
import { pressKey, pressPointer } from "./input-modality.test-utils";
import {
  resetInputModalityForTest,
  trackInputModality,
} from "./input-modality";

/*
 * 가로 줄에서 키보드로 옮긴 칸 — 크롬은 반쯤 보이는 칸에 초점이 오면 스크롤하지 않아 초점 링이 줄 끝에서 잘렸다. 칸을 줄의
 * scroll-padding 24 안으로 드러낸다. jsdom 은 배치를 재지 않으므로 칸 하나 100 · 줄 폭 360 으로 둔다.
 */
let host: HTMLDivElement;
let root: Root;
const saved: [object, string, PropertyDescriptor | undefined][] = [];
const define = (o: object, key: string, d: PropertyDescriptor) => {
  saved.push([o, key, Object.getOwnPropertyDescriptor(o, key)]);
  Object.defineProperty(o, key, { configurable: true, ...d });
};

beforeEach(() => {
  resetInputModalityForTest();
  trackInputModality();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  define(HTMLElement.prototype, "offsetLeft", {
    get(this: HTMLElement) {
      const all = this.parentElement
        ? Array.from(this.parentElement.children)
        : [];
      return 24 + all.indexOf(this) * 108;
    },
  });
  define(HTMLElement.prototype, "offsetWidth", { get: () => 100 });
  define(Element.prototype, "clientWidth", { get: () => 360 });
  define(Element.prototype, "scrollWidth", { get: () => 900 });
  define(Element.prototype, "scrollTo", {
    writable: true,
    value(this: Element, o: ScrollToOptions) {
      this.scrollLeft = o.left ?? 0;
    },
  });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  for (const [o, key, d] of saved.splice(0).reverse()) {
    if (d) Object.defineProperty(o, key, d);
    else delete (o as Record<string, unknown>)[key];
  }
  resetInputModalityForTest();
});

const render = (ui: React.ReactNode, slot: string) => {
  act(() => root.render(ui));
  const row = host.querySelector<HTMLElement>(`[data-slot=${slot}]`)!;
  row.style.scrollPaddingLeft = "24px";
  return row;
};
const names = ["하나", "둘", "셋", "넷", "다섯", "여섯"];

describe("가로 줄 — 키보드 초점이 온 칸을 드러낸다", () => {
  it("칩 — 오른쪽 · 왼쪽 끝에서 24 를 띄운다", () => {
    const row = render(
      <ChipGroup layout="scroll" aria-label="거르기">
        {names.map((n) => (
          <Chip key={n}>{n}</Chip>
        ))}
      </ChipGroup>,
      "chip-scroll-row",
    );
    const chips = row.querySelectorAll<HTMLElement>("button");
    act(() => {
      pressKey(document, "Tab");
      chips[1]!.focus();
    });
    expect(row.scrollLeft).toBe(0); // 다 보이면 그대로
    act(() => chips[3]!.focus());
    // 넷째 칩 348 ~ 448 + 24 − 360
    expect(row.scrollLeft).toBe(112);
    act(() => chips[0]!.focus());
    expect(row.scrollLeft).toBe(0);
  });

  it("입력값 칩 — 지우기에 초점이 와도 칩 전체를 드러낸다(링은 칩 둘레다)", () => {
    const row = render(
      <ChipGroup layout="scroll" aria-label="걸린 조건">
        {names.map((n) => (
          <InputChip key={n} onRemove={() => {}}>
            {n}
          </InputChip>
        ))}
      </ChipGroup>,
      "chip-scroll-row",
    );
    act(() => {
      pressKey(document, "Tab");
      row.querySelectorAll<HTMLElement>("button")[3]!.focus();
    });
    expect(row.scrollLeft).toBe(112);
  });

  it("눌러서 온 초점은 줄을 옮기지 않는다", () => {
    const row = render(
      <ChipGroup layout="scroll" aria-label="거르기">
        {names.map((n) => (
          <Chip key={n}>{n}</Chip>
        ))}
      </ChipGroup>,
      "chip-scroll-row",
    );
    act(() => {
      pressPointer();
      row.querySelectorAll<HTMLElement>("button")[3]!.focus();
    });
    expect(row.scrollLeft).toBe(0);
  });

  it("Chip Tabs — 밀어 둔 줄에 Tab 으로 들어오면 고른 탭을 드러낸다", () => {
    const row = render(
      <Tabs defaultValue="하나">
        <ChipTabsList aria-label="보기">
          {names.map((n) => (
            <ChipTabsTrigger key={n} value={n}>
              {n}
            </ChipTabsTrigger>
          ))}
        </ChipTabsList>
      </Tabs>,
      "chip-tabs-list",
    );
    row.scrollLeft = 60;
    act(() => {
      pressKey(document, "Tab");
      row.querySelectorAll<HTMLElement>("[role=tab]")[0]!.focus();
    });
    expect(row.scrollLeft).toBe(0);
  });
});
