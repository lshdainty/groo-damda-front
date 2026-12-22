// 더치페이 요약(폰 요약 줄 · 넓은 화면 지표 카드) — 목록을 처음 받지 못하면 값 자리를 비운다.
// 실패를 "0원" · "받을 돈 없음" · "0건" 으로 보이지 않는다(groo-design content-placeholder.md
// "숫자 자리를 '—' · '0원' 으로 채우지 않습니다"). 실패는 아래 목록의 Result Section 이 말한다.
// 번역은 CSV 원본에서 읽는다.
import { readFileSync } from "node:fs";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { stripInvisibleBreaks } from "@/shared/lib/copy-clean";
import type { DutchView } from "./dutch-view";

/** 보이는 글 — 잇기 · 끊을 자리 글자(U+2060 · U+200B)를 걷은 글(복사한 글과 같다) */
const shown = (el: Element) => stripInvisibleBreaks(el.textContent ?? "");

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

function koCopy(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of readFileSync("i18n/translations.csv", "utf-8").split(
    "\n",
  )) {
    const cells: string[] = [];
    let cur = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') {
        if (quoted && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else quoted = !quoted;
      } else if (c === "," && !quoted) {
        cells.push(cur);
        cur = "";
      } else cur += c;
    }
    cells.push(cur);
    const [ns, key, ko] = cells;
    if ((ns === "dutchPay" || ns === "common") && key)
      out[`${ns}:${key}`] = ko ?? "";
  }
  return out;
}
const COPY = koCopy();

vi.mock("react-i18next", () => ({
  useTranslation: (ns?: string) => ({
    t: (k: string, opts?: Record<string, unknown>) => {
      // 복수형 키(`_one` · `_other`)는 한국어에서 늘 `_other` 다
      const raw =
        COPY[`${ns ?? "common"}:${k}`] ?? COPY[`${ns ?? "common"}:${k}_other`];
      if (raw == null) return k;
      return raw.replace(/\{\{(\w+)\}\}/g, (_m, name: string) =>
        String(opts?.[name] ?? ""),
      );
    },
    i18n: { language: "ko" },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

const { DutchDesktop } = await import("./DutchDesktop");
const { DutchMobile } = await import("./DutchMobile");

const view = (o: Partial<DutchView> = {}): DutchView => ({
  list: [],
  active: [],
  past: [],
  tab: "active",
  setTab: () => {},
  receivable: { amount: 0, people: 0 },
  month: { count: 0, totalAmount: 0, avg: 0 },
  loading: false,
  failed: false,
  query: {
    data: undefined,
    isError: false,
    isFetching: false,
    isFetchedAfterMount: false,
    refetch: async () => {},
  },
  open: () => {},
  create: () => {},
  ...o,
});

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  window.matchMedia ??= ((q: string) => ({
    matches: false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const render = (node: React.ReactNode) =>
  act(() => root.render(<MemoryRouter>{node}</MemoryRouter>));
/** 요약 자리 — 넓은 화면은 지표 카드 넷의 격자, 폰은 첫 띠 */
const desktopSummary = () =>
  container.querySelector<HTMLElement>("[data-slot=dutch-desktop] .grid")!;
const mobileSummary = () => container.querySelector<HTMLElement>("section")!;

/**
 * 결과 자리가 남은 높이를 채우는가 — Result Section(grow)의 부모부터 [root] 까지 조상마다 세로 flex · 늘어남(flex-1 · grow)이어야
 * 결과가 남은 자리의 가운데에 선다(groo-design result-section.md "놓인 자리의 가운데"). 끊는 조상의 class 를 돌려준다
 */
function fillBreaks(rs: Element, root: Element): string[] {
  const broken: string[] = [];
  for (let el = rs.parentElement; el; el = el.parentElement) {
    const c = el.classList;
    const fills =
      c.contains("flex") &&
      c.contains("flex-col") &&
      (c.contains("flex-1") || c.contains("grow"));
    if (!fills) broken.push(el.className || el.tagName);
    if (el === root) break;
  }
  return broken;
}

describe("더치페이 요약 — 처음 받기 실패는 값 자리를 비운다", () => {
  it("넓은 화면: 지표 이름은 남고 0원 · 0건 · 받을 돈 없음이 없다 — 실패는 목록이 말한다", () => {
    render(<DutchDesktop v={view({ failed: true })} />);
    const s = desktopSummary();

    expect(shown(s)).toContain("받을 돈");
    expect(shown(s)).toContain("보낼 돈");
    expect(shown(s)).not.toMatch(/\d원/);
    expect(shown(s)).not.toMatch(/\d건/);
    expect(shown(s)).not.toContain("받을 돈 없음");
    expect(shown(s)).not.toContain("—");
    expect(
      container.querySelector("[data-slot=result-section]"),
    ).not.toBeNull();
  });

  it("폰: 요약 줄 이름은 남고 0원 · 받을 돈 없음이 없다", () => {
    render(<DutchMobile v={view({ failed: true })} />);
    const s = mobileSummary();

    expect(shown(s)).toContain("받을 돈");
    expect(shown(s)).toContain("보낼 돈");
    expect(shown(s)).not.toMatch(/\d원/);
    expect(shown(s)).not.toContain("받을 돈 없음");
    expect(shown(s)).not.toContain("—");
  });

  it("받았으면 값은 그대로다 — 정말 0 이면 0원", () => {
    const ok = view({
      receivable: { amount: 61_333, people: 2 },
      month: { count: 3, totalAmount: 240_000, avg: 3 },
    });
    render(<DutchDesktop v={ok} />);
    const d = stripInvisibleBreaks(desktopSummary().textContent!);
    expect(d).toContain("61,333원");
    expect(d).toContain("2명에게서");
    expect(d).toContain("3건");
    expect(d).toContain("240,000원");
    // 보낼 돈은 정말 0 — 0원 그대로
    expect(d).toContain("0원");

    render(<DutchMobile v={ok} />);
    const m = stripInvisibleBreaks(mobileSummary().textContent!);
    expect(m).toContain("61,333원");
    expect(m).toContain("2명에게서");
  });
});

describe("탭 — 받는 중 · 실패에는 건수를 빼고 이름만(content-placeholder.md, groo-design #293)", () => {
  const items = () =>
    Array.from(
      container.querySelectorAll<HTMLElement>(
        "[data-slot=segmented-control-item]",
      ),
    );
  const labels = () => items().map((b) => b.textContent);

  for (const [name, Screen] of [
    ["넓은 화면", DutchDesktop],
    ["폰", DutchMobile],
  ] as const) {
    it(`${name}: 받는 중 · 실패에는 "진행 중 · 완료 · 친구" — 숫자가 없고 탭은 누를 수 있다`, () => {
      for (const o of [{ loading: true }, { failed: true }]) {
        const setTab = vi.fn();
        render(<Screen v={view({ ...o, setTab })} />);
        expect(labels()).toEqual(["진행 중", "완료", "친구"]);
        for (const b of items()) {
          expect(shown(b)).not.toMatch(/\d/);
          expect(b.hasAttribute("disabled")).toBe(false);
          expect(b.getAttribute("aria-disabled")).not.toBe("true");
        }
        act(() => items()[1]!.click());
        expect(setTab).toHaveBeenCalledWith("past");
      }
    });

    it(`${name}: 받았으면 건수를 붙이고, 진짜 0 이면 0 을 보인다`, () => {
      render(<Screen v={view()} />);
      expect(labels()).toEqual(["진행 중 0", "완료 0", "친구 0"]);
    });
  }
});

describe("더치페이 폰 — 결과는 탭 아래 남은 자리의 세로 가운데(result-section.md 33)", () => {
  const band = () =>
    container.querySelector<HTMLElement>("[data-slot=dutch-list-band]")!;
  const result = () =>
    container.querySelector<HTMLElement>("[data-slot=result-section]")!;

  it("실패 — 목록 띠가 세로 flex 로 남은 높이를 채우고 Result Section 이 그 안에서 늘어난다", () => {
    render(<DutchMobile v={view({ failed: true })} />);
    expect(result()).not.toBeNull();
    expect(fillBreaks(result(), band())).toEqual([]);
    // 결과일 때는 [+] 여백(96)을 두지 않는다 — 가운데가 48 위로 밀린다
    expect(band().className).not.toContain("pb-[96px]");
  });

  it("탭이 비면 — 같은 자리 가운데", () => {
    render(<DutchMobile v={view()} />);
    expect(fillBreaks(result(), band())).toEqual([]);
  });

  it("줄이 있으면 — 위부터 쌓이고 [+] 여백 96 을 둔다", () => {
    const d = {
      rowId: 1,
      title: "회식",
      totalAmount: 30_000,
      dutchPayDate: "2026-10-14",
      isSettled: false,
      participants: [],
    } as unknown as DutchView["list"][number];
    render(<DutchMobile v={view({ list: [d], active: [d] })} />);
    expect(container.querySelector("[data-slot=result-section]")).toBeNull();
    expect(band().className).toContain("pb-[96px]");
  });
});
