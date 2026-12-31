// 내보내기 화면 — ds 부품으로 옮긴 구조와 동작(I-05 40 ~ 47). 모양 값은 ds:check 가 잰다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LoadingAnnouncer } from "@/shared/ds/skeleton";
import { stripInvisibleBreaks } from "@/shared/lib/copy-clean";

/** 보이는 글 — 잇기 · 끊을 자리 글자(U+2060 · U+200B)를 걷은 글(복사한 글과 같다) */
const shown = (el: Element) => stripInvisibleBreaks(el.textContent ?? "");

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const state = vi.hoisted(() => ({
  countsFail: false,
  download: null as null | (() => Promise<Blob>),
  preview: [] as unknown[],
  previewFail: false,
  previewBodies: [] as { mask?: boolean }[],
  previewGate: null as null | Promise<void>,
  toastError: [] as { msg: string; opts: { action?: { label: string } } }[],
  toastSuccess: [] as string[],
}));

vi.mock("@/features/export/api/exportApi", () => {
  class ExportStalledError extends Error {}
  return {
    ExportStalledError,
    fetchExportCounts: () =>
      state.countsFail
        ? Promise.reject(new Error("x"))
        : Promise.resolve([
            { type: "expense", count: 123456 },
            { type: "asset", count: 3 },
          ]),
    fetchExportPreview: async (body: { mask?: boolean }) => {
      state.previewBodies.push(body);
      if (state.previewGate) await state.previewGate;
      if (state.previewFail) throw new Error("서버 원문");
      return state.preview;
    },
    downloadExport: () => state.download!(),
  };
});
vi.mock("@/features/import/api/importApi", () => ({
  analyzeImport: () => Promise.resolve(null),
  executeImport: () => Promise.resolve(null),
}));
vi.mock("@/shared/ds/snackbar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/ds/snackbar")>()),
  useSnackbar: () => ({
    show: (o: {
      message: string;
      tone?: string;
      action?: { label: string };
    }) => {
      if (o.tone === "critical")
        state.toastError.push({ msg: o.message, opts: o });
      else state.toastSuccess.push(o.message);
    },
    dismiss: () => {},
  }),
}));
vi.mock("@/shared/lib/download", () => ({ downloadBlob: () => {} }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: object) => (o ? k + JSON.stringify(o) : k),
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

const { DataExportSection } = await import("./DataExportSection");
const { ExportStalledError } = await import("@/features/export/api/exportApi");

let container: HTMLDivElement;
let root: Root;
/** 화면을 옮긴 자리 — jsdom 에는 scrollIntoView 가 없다 */
const seen: { el: Element; opts: ScrollIntoViewOptions }[] = [];

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  seen.length = 0;
  Element.prototype.scrollIntoView = function (
    this: Element,
    opts?: boolean | ScrollIntoViewOptions,
  ) {
    seen.push({ el: this, opts: opts as ScrollIntoViewOptions });
  };
  state.countsFail = false;
  state.previewFail = false;
  state.previewBodies = [];
  state.previewGate = null;
  state.toastError = [];
  state.toastSuccess = [];
  window.matchMedia = (() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function render(mobile: boolean) {
  await act(async () => {
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <LoadingAnnouncer>
            <DataExportSection mobile={mobile} />
          </LoadingAnnouncer>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
}
const click = (el: Element) =>
  act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
const btn = (needle: string) =>
  [...container.querySelectorAll("button")].find((b) =>
    (b.textContent ?? "").includes(needle),
  )!;
const btnExact = (text: string) =>
  [...container.querySelectorAll('[data-slot="data-action-bar"] button')].find(
    (b) => (b.textContent ?? "").trim() === text,
  )!;
const maskBox = () =>
  [...container.querySelectorAll('[role="checkbox"]')].find((c) =>
    c.closest("div")?.textContent?.includes("section.maskSensitive"),
  )!;
const groups = () => [
  ...container.querySelectorAll<HTMLElement>('[data-slot="select-box-group"]'),
];

describe("내보내기 · 가져오기 전환 (I-05 40)", () => {
  it("기간 카드의 날짜 구간은 구간 기호 뒤에서 먼저 줄을 바꾼다(ds DateRangeText — DESIGN.md 2859), 이름은 원문 한 벌", async () => {
    await render(true);
    const cards = [
      ...groups()[0]!.querySelectorAll('[data-slot="select-box-description"]'),
    ];
    const ranges = groups()[0]!.querySelectorAll("[data-slot=date-range-text]");
    // 이번 달 · 지난 달 · 최근 3개월 · 올해 — "직접"만 글이다
    expect(ranges.length).toBe(cards.length - 1);
    for (const r of ranges) {
      expect(r.querySelector("[data-range-break]")).not.toBeNull();
      expect(r.querySelector("[data-readable-text]")!.textContent).toMatch(
        /^[^~]+~[^~]+$/,
      );
    }
  });

  it("ds Tabs Line 두 칸이고 목록 이름이 있다", async () => {
    await render(false);
    const list = container.querySelector('[role="tablist"]')!;
    expect(list.getAttribute("aria-label")).toBe("section.tabsLabel");
    expect(list.querySelectorAll('[role="tab"]')).toHaveLength(2);
  });

  it("가져오기 칸을 눌러도 내보내기 칸은 지워지지 않는다(숨김만)", async () => {
    await render(false);
    await click(btn("import.tab"));
    expect(container.querySelectorAll('[role="tabpanel"]').length).toBe(2);
  });
});

describe("기간 · 형식 Select Box (I-05 41 · 43)", () => {
  it("기간은 하나 고르기 radiogroup 5개, 형식은 3개", async () => {
    await render(false);
    const [period, format] = groups();
    expect(period!.getAttribute("role")).toBe("radiogroup");
    expect(period!.querySelectorAll('[role="radio"]')).toHaveLength(5);
    expect(format!.querySelectorAll('[role="radio"]')).toHaveLength(3);
  });

  it("기간은 모든 폭 1열, 형식은 폰 1열 · 데스크톱 3열이다(Q5 5B · 사용자 결정 Q1-A)", async () => {
    await render(true);
    for (const g of groups().slice(0, 2)) {
      expect(g.className).toContain("grid-cols-1");
    }
    act(() => root.unmount());
    root = createRoot(container);
    await render(false);
    const [period, format] = groups();
    expect(period!.className).toContain("grid-cols-1");
    expect(period!.className).not.toContain("grid-cols-5");
    expect(format!.className).toContain("grid-cols-3");
  });

  it("'직접' 을 고르면 상자 아래로 기간 칸이 펼쳐진다", async () => {
    await render(false);
    const radios = groups()[0]!.querySelectorAll<HTMLElement>('[role="radio"]');
    expect(radios[4]!.getAttribute("aria-checked")).toBe("false");
    await click(radios[4]!);
    expect(radios[4]!.getAttribute("aria-checked")).toBe("true");
    // 펼침은 고른 상자 안에 있고, 그 안에 기간 칸(Date Picker 기간)이 하나 있다
    const box = radios[4]!.closest('[data-slot="select-box"]')!;
    expect(shown(box)).toContain("section.customRangeLabel");
  });
});

describe("데이터 종류 (I-05 42)", () => {
  it("맨 위 부모 '모두' + 7종, 오른쪽에 체크, 줄 전체가 누르는 자리", async () => {
    await render(false);
    const checks = [
      ...container.querySelectorAll<HTMLElement>('[data-slot="list-mark"]'),
    ];
    expect(checks).toHaveLength(1 + 7);
    expect(checks[0]!.getAttribute("aria-checked")).toBe("mixed");
    // 체크는 줄의 뒤(list-suffix) 안에 있다
    expect(checks[0]!.closest('[data-slot="list-suffix"]')).not.toBeNull();
    expect(checks[0]!.closest("label,[data-list-action]")).not.toBeNull();
  });

  it("부모는 세 상태 — 일부면 mixed, 모두 켜면 true, 끄면 false", async () => {
    await render(false);
    const parent = () =>
      container.querySelector<HTMLElement>('[data-slot="list-mark"]')!;
    expect(parent().getAttribute("aria-checked")).toBe("mixed");
    await click(parent());
    expect(parent().getAttribute("aria-checked")).toBe("true");
    await click(parent());
    expect(parent().getAttribute("aria-checked")).toBe("false");
  });

  it("개수를 받으면 값 자리에 건수가, 못 받으면 오류 글 + 다시 시도가 보인다", async () => {
    await render(false);
    expect(shown(container)).toContain('section.countGeon{"count":"123,456"}');
    act(() => root.unmount());
    root = createRoot(container);
    state.countsFail = true;
    await render(false);
    expect(shown(container)).toContain("section.countsFailed");
    expect(shown(container)).toMatch(/common\.retry|다시 시도|Try again/);
  });
});

describe("민감 정보 가리기 · 버튼 (I-05 44 · 45)", () => {
  it("마스크는 Checkbox 이고 Switch 가 아니다", async () => {
    await render(false);
    expect(container.querySelectorAll('[role="switch"]')).toHaveLength(0);
    expect(
      [...container.querySelectorAll('[role="checkbox"]')].some((c) =>
        c.closest("div")?.textContent?.includes("section.maskSensitive"),
      ),
    ).toBe(true);
  });

  // QA 12-30 3 — 가리기를 켜면 미리보기도 파일과 똑같이 가린다(서버가 같은 표 경로로 가린다)

  it("미리보기 요청에 가리기 값을 함께 보낸다", async () => {
    await render(false);
    await click(btnExact("preview"));
    await click(maskBox());
    await click(btnExact("preview"));
    expect(state.previewBodies.map((b) => b.mask)).toEqual([false, true, true]);
  });

  it("미리보기가 떠 있을 때 가리기를 켜고 끄면 미리보기를 다시 받는다", async () => {
    state.preview = [
      {
        type: "expense",
        columns: [{ key: "amount", kind: "text" }],
        rows: [["12000"]],
        totalCount: 1,
      },
    ];
    await render(false);
    // 미리보기를 안 띄웠으면 가리기만 바꾸고 요청하지 않는다
    await click(maskBox());
    expect(state.previewBodies).toHaveLength(0);
    await click(btnExact("preview"));
    await click(maskBox());
    await click(maskBox());
    expect(state.previewBodies.map((b) => b.mask)).toEqual([true, false, true]);
  });

  it("가리기를 빨리 두 번 바꾸면 늦게 온 앞 응답이 뒤 응답을 덮지 않는다", async () => {
    const tbl = (v: string) => [
      {
        type: "expense",
        columns: [{ key: "amount", kind: "text" }],
        rows: [[v]],
        totalCount: 1,
      },
    ];
    state.preview = tbl("12000");
    await render(false);
    await click(btnExact("preview"));
    // 앞 요청(켬)은 붙잡아 두고, 뒤 요청(끔)이 먼저 끝난다
    let release!: () => void;
    state.previewGate = new Promise((r) => (release = r));
    state.preview = tbl("****");
    await click(maskBox());
    state.previewGate = null;
    state.preview = tbl("12000");
    await click(maskBox());
    state.preview = tbl("****");
    await act(async () => release());
    expect(shown(container)).toContain("12000");
    expect(shown(container)).not.toContain("****");
  });

  // QA 12-30 3 이어 — 가리기를 바꾸는 순간 옛 값을 지우고 표 자리에서 기다린다(skeleton.md "다른 내용을 받을 때" · table.md
  // "불러오는 동안"). 제목 · 탭 · 머리 줄 · 표 아래 글은 그대로, 본문만 0 ~ 1초 빈 줄 → 1초부터 같은 줄 수의 스켈레톤
  describe("가리기를 바꿔 다시 받는 동안", () => {
    const twoTables = (a: string, b: string, c: string) => [
      {
        type: "expense",
        columns: [
          { key: "date", kind: "text" },
          { key: "amount", kind: "text" },
        ],
        rows: [
          ["2026-12-01", a],
          ["2026-12-02", b],
        ],
        totalCount: 2,
      },
      {
        type: "asset",
        columns: [{ key: "balance", kind: "text" }],
        rows: [[c]],
        totalCount: 1,
      },
    ];
    const body = () => document.body.textContent ?? "";
    // 보고 있는 탭(지출) 표의 기다리는 줄 — 숨은 탭(자산)은 따로 센다
    const skeletonRows = () =>
      [...allSkeletonRows()].filter(
        (r) =>
          r.closest('[role="tabpanel"]')?.getAttribute("data-state") ===
          "active",
      );
    function allSkeletonRows() {
      return container.querySelectorAll('[data-slot="table-skeleton-row"]');
    }
    let release!: () => void;
    const holdNext = () => {
      state.previewGate = new Promise((r) => (release = r));
    };

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it("켠 직후 표 · 숨은 탭 · 낭독 글 어디에도 옛 금액이 없고, 제목 · 탭 · 머리 줄 · 표 아래 글은 그대로다", async () => {
      state.preview = twoTables("12000", "34000", "5000000");
      await render(false);
      await click(btnExact("preview"));
      expect(body()).toContain("12000");
      holdNext();
      state.preview = twoTables("****", "****", "****");
      await click(maskBox());
      for (const v of ["12000", "34000", "5000000", "2026-12-01"])
        expect(body()).not.toContain(v);
      const text = shown(container);
      expect(text).toContain("section.column.date");
      expect(text).toContain("section.column.amount");
      expect(text).toContain("section.dataType.EXPENSE");
      expect(text).toContain("section.previewFooter");
      // 0 ~ 1초 — 지금 줄 수(지출 2 · 숨은 자산 1)만큼 빈 줄, 보이지 않게(높이는 지킨다)
      expect(skeletonRows()).toHaveLength(2);
      expect(allSkeletonRows()).toHaveLength(3);
      const tbody = skeletonRows()[0]!.closest("tbody")!;
      expect(tbody.className).toContain("invisible");
      expect(
        container
          .querySelector('[data-slot="loading-region"]')!
          .getAttribute("aria-busy"),
      ).toBe("true");
      await act(async () => release());
    });

    it("1초부터 같은 줄 수의 스켈레톤이 보이고 '불러오는 중…' 을 알린다, 응답이 오면 새 값", async () => {
      state.preview = twoTables("12000", "34000", "5000000");
      await render(false);
      await click(btnExact("preview"));
      holdNext();
      state.preview = twoTables("****", "****", "****");
      await click(maskBox());
      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
      expect(skeletonRows()).toHaveLength(2);
      expect(skeletonRows()[0]!.closest("tbody")!.className).not.toContain(
        "invisible",
      );
      expect(
        document.querySelector('[data-slot="loading-announcer"]')!.textContent,
      ).not.toBe("");
      await act(async () => release());
      expect(allSkeletonRows()).toHaveLength(0);
      expect(shown(container)).toContain("****");
      expect(
        container
          .querySelector('[data-slot="loading-region"]')!
          .getAttribute("aria-busy"),
      ).toBeNull();
    });

    it("끌 때도 같다 — 가린 값도 그 순간 지운다", async () => {
      state.preview = twoTables("****", "****", "****");
      await render(false);
      await click(maskBox());
      await click(btnExact("preview"));
      expect(shown(container)).toContain("****");
      holdNext();
      state.preview = twoTables("12000", "34000", "5000000");
      await click(maskBox());
      expect(body()).not.toContain("****");
      expect(skeletonRows()).toHaveLength(2);
      await act(async () => release());
      expect(shown(container)).toContain("12000");
    });

    it("다시 받다 실패하면 실패 상자 + 다시 시도, 옛 금액은 남지 않는다", async () => {
      state.preview = twoTables("12000", "34000", "5000000");
      await render(false);
      await click(btnExact("preview"));
      holdNext();
      state.previewFail = true;
      await click(maskBox());
      await act(async () => release());
      expect(shown(container)).toContain("section.previewFailed");
      expect(body()).not.toContain("12000");
      expect(allSkeletonRows()).toHaveLength(0);
    });

    it("처음 받는 중에 가리기를 바꾸면 바뀐 값으로 다시 받는다 — 앞 요청의 옛 값을 그리지 않는다", async () => {
      await render(false);
      holdNext();
      state.preview = twoTables("12000", "34000", "5000000");
      await click(btnExact("preview"));
      const first = release;
      state.previewGate = null;
      state.preview = twoTables("****", "****", "****");
      await click(maskBox());
      expect(state.previewBodies.map((b) => b.mask)).toEqual([false, true]);
      await act(async () => first());
      expect(shown(container)).toContain("****");
      expect(body()).not.toContain("12000");
    });
  });

  it("[내보내기] 는 neutralSolid, [미리보기] 는 neutralWeak", async () => {
    await render(false);
    expect(btnExact("export").className).toContain("bg-bg-neutral-inverted");
    expect(btnExact("preview").className).toContain("bg-bg-neutral-weak");
  });

  it("폰은 바닥 고정 짝(ResponsivePair), 데스크톱은 오른쪽 정렬", async () => {
    await render(true);
    expect(
      container.querySelector(
        '[data-slot="data-action-bar"] [data-slot="responsive-pair"]',
      ),
    ).not.toBeNull();
    act(() => root.unmount());
    root = createRoot(container);
    await render(false);
    const bar = container.querySelector('[data-slot="data-action-bar"]')!;
    expect(bar.className).toContain("justify-end");
  });
});

describe("내보내기 결과 알림 (I-05 47)", () => {
  it("성공은 '내보냈어요' neutral 스낵바", async () => {
    state.download = () => Promise.resolve(new Blob(["x"]));
    await render(false);
    await click(btnExact("export"));
    expect(state.toastSuccess).toEqual(["section.exportDone"]);
  });

  it("받기가 멈추면 실패 띠에 '다시 시도' 동작이 붙는다", async () => {
    state.download = () => Promise.reject(new ExportStalledError());
    await render(false);
    await click(btnExact("export"));
    expect(state.toastError).toHaveLength(1);
    expect(state.toastError[0]!.msg).toBe("section.exportStalled");
    expect(state.toastError[0]!.opts.action?.label).toBeTruthy();
  });

  it("미리보기가 실패하면 그 자리에 고정 글 + 다시 시도(서버 글 없음)", async () => {
    state.previewFail = true;
    await render(false);
    await click(btnExact("preview"));
    expect(shown(container)).toContain("section.previewFailed");
    expect(shown(container)).not.toContain("서버 원문");
    // [다시 시도] 는 ds 고정 글(dsT("common.retry"))이라 목 키가 아니라 한국어로 나온다
    const retry = [...container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("다시 시도"),
    );
    expect(retry).toBeTruthy();
  });

  // QA fix30g — 폰 맨 위에서 바닥의 [미리보기] 를 누르면 결과 · 실패가 화면 아래에 서서 아무 일도 없는 것처럼 보였다
  describe("[미리보기] 를 누른 결과를 보여 준다", () => {
    const table = {
      type: "expense",
      columns: [{ key: "amount", kind: "text" }],
      rows: [["12000"]],
      totalCount: 1,
    };
    const retry = () =>
      [...container.querySelectorAll("button")].find((b) =>
        b.textContent?.includes("다시 시도"),
      )!;

    for (const mobile of [true, false]) {
      for (const fail of [true, false]) {
        it(`${mobile ? "폰" : "데스크톱"} · ${fail ? "실패" : "성공"} — 그 구역으로 한 번 옮긴다`, async () => {
          state.previewFail = fail;
          state.preview = [table];
          await render(mobile);
          expect(seen).toHaveLength(0);
          await click(btnExact("preview"));
          expect(seen).toHaveLength(1);
          expect(shown(seen[0]!.el)).toContain(
            fail ? "section.previewFailed" : "12000",
          );
          expect(seen[0]!.opts).toEqual({ block: "start", behavior: "smooth" });
        });
      }
    }

    it("[다시 시도] 로 또 실패해도 실패 자리는 그대로이고, 답이 온 뒤에만 옮긴다", async () => {
      state.previewFail = true;
      await render(true);
      await click(btnExact("preview"));
      const place = seen[0]!.el;
      let open = () => {};
      state.previewGate = new Promise<void>((r) => (open = r));
      await click(retry());
      expect(place.isConnected).toBe(true);
      expect(seen).toHaveLength(1);
      await act(async () => open());
      expect(place.isConnected).toBe(true);
      expect(seen.map((x) => x.el)).toEqual([place, place]);
    });

    it("결과나 실패가 있을 때 가리기만 바꾸면 옮기지 않는다", async () => {
      state.previewFail = true;
      state.preview = [table];
      await render(true);
      await click(btnExact("preview"));
      await click(maskBox());
      state.previewFail = false;
      await click(maskBox());
      await click(maskBox());
      expect(state.previewBodies).toHaveLength(4);
      expect(seen).toHaveLength(1);
    });

    it("처음 받는 중에 가리기를 바꿔 다시 받아도 받은 뒤 옮긴다", async () => {
      state.preview = [table];
      let open = () => {};
      state.previewGate = new Promise<void>((r) => (open = r));
      await render(true);
      await click(btnExact("preview"));
      await click(maskBox());
      await act(async () => open());
      expect(state.previewBodies).toHaveLength(2);
      expect(seen).toHaveLength(1);
    });

    it("모션 줄이기면 미끄러지지 않고 바로 간다", async () => {
      window.matchMedia = ((q: string) => ({
        matches: q.includes("prefers-reduced-motion"),
        addEventListener: () => {},
        removeEventListener: () => {},
      })) as unknown as typeof window.matchMedia;
      state.previewFail = true;
      await render(true);
      await click(btnExact("preview"));
      expect(seen[0]!.opts.behavior).toBe("auto");
    });
  });

  it("미리보기 [다시 시도] — 받는 동안 실패 그대로, 성공하면 초점은 새로 나타난 '미리보기' 제목", async () => {
    state.previewFail = true;
    await render(false);
    await click(btnExact("preview"));
    const retry = () =>
      [...container.querySelectorAll("button")].find((b) =>
        b.textContent?.includes("다시 시도"),
      );
    state.previewFail = false;
    let open = () => {};
    state.previewGate = new Promise<void>((r) => (open = r));
    act(() => retry()!.focus());
    await click(retry()!);
    expect(retry()?.getAttribute("aria-busy")).toBe("true");
    await act(async () => {
      open();
      await new Promise((r) => setTimeout(r, 20));
    });
    // 초점은 바뀐 화면이 선 뒤에 옮긴다
    await act(() => new Promise((r) => setTimeout(r, 20)));
    expect(retry()).toBeUndefined();
    expect(document.activeElement?.tagName).toBe("H2");
    expect(document.activeElement?.textContent).toBe("preview");
  });

  it("서버가 거절하면 서버 글이 아니라 고정 글 + 다시 시도", async () => {
    state.download = () =>
      Promise.reject({ response: { data: { message: "서버 원문 오류" } } });
    await render(false);
    await click(btnExact("export"));
    expect(state.toastError).toHaveLength(1);
    expect(state.toastError[0]!.msg).toBe("section.exportFailed");
    expect(state.toastError[0]!.opts.action?.label).toBeTruthy();
  });
});

describe("검수 반영 — 카드 안 바닥 · 폰 바 · 오류 들임 · 형식 컨트롤(I-05 42 · 43 · 45)", () => {
  it("데스크톱 체크와 버튼 줄은 마지막 카드 안 바닥 오른쪽이다(회색 바닥 위가 아니다)", async () => {
    await render(false);
    const bar = container.querySelector('[data-slot="data-action-bar"]')!;
    expect(bar.closest('[data-slot="card"]')).not.toBeNull();
    expect(bar.className).toContain("justify-end");
    const cards = [
      ...container
        .querySelector('[role="tabpanel"]')!
        .querySelectorAll('[data-slot="card"]'),
    ];
    expect(cards[cards.length - 1]!.contains(bar)).toBe(true);
  });

  it("폰 바는 sticky 로 자기 높이만큼 자리를 차지한다 — 고정 자리 비움 숫자가 없다", async () => {
    await render(true);
    const bar = container.querySelector('[data-slot="data-action-bar"]')!;
    expect(bar.className).toContain("sticky");
    expect(bar.className).not.toContain("fixed");
    expect(bar.closest('[data-slot="card"]')).toBeNull();
    expect(container.innerHTML).not.toContain(
      "spacing-x16)+var(--spacing-x12)",
    );
  });

  it("데스크톱 3열 형식 상자는 라디오 컨트롤이 없고, 폰 1열은 있다(select-box.md:47)", async () => {
    await render(false);
    const marks = (g: HTMLElement) =>
      g.querySelectorAll(
        '[data-slot="select-box-control"], [data-slot="radiomark"]',
      ).length;
    const desktopFormat = groups()[1]!;
    const desktopPeriod = groups()[0]!;
    expect(marks(desktopFormat)).toBeLessThan(marks(desktopPeriod));
    act(() => root.unmount());
    root = createRoot(container);
    await render(true);
    expect(marks(groups()[1]!)).toBe((marks(groups()[0]!) / 5) * 3);
  });

  it("건수 불러오기 실패 오류 글은 줄과 같은 왼쪽 24(px-global-gutter)다", async () => {
    state.countsFail = true;
    await render(false);
    const field = container.querySelector('[data-slot="field"][data-invalid]')!;
    expect(field.className).toContain("px-global-gutter");
  });
});

describe("표기 한 벌(사용자 결정 · date-picker.md:181)", () => {
  it("기간 구분은 물결표를 앞뒤에 붙여 쓴다 — ' — ' 가 아니다", async () => {
    await render(false);
    const text = groups()[0]!.textContent!;
    // 한국어 표기는 "11월 1일~11월 30일" — 물결표 앞뒤에 빈칸이 없다
    expect(text).toMatch(/\S~\S/);
    expect(text).not.toMatch(/\s~|~\s/);
    expect(text).not.toContain(" — ");
  });

  it("형식 이름은 'CSV (.csv)' 꼴이다", async () => {
    await render(false);
    expect(shown(groups()[1]!)).toContain("CSV (.csv)");
  });

  it("'직접' 기간 칸은 한 줄 값(말줄임) 그대로이고 달력 아이콘이 있다 — 줄바꿈으로 덮지 않는다", async () => {
    await render(false);
    const radios = groups()[0]!.querySelectorAll<HTMLElement>('[role="radio"]');
    await click(radios[4]!);
    const field = radios[4]!
      .closest('[data-slot="select-box"]')!
      .querySelector('[data-slot="input-button"]')!;
    expect(field.className).not.toContain("break-keep");
    expect(field.querySelector("svg")).not.toBeNull();
  });
});

describe("검수 재반영 — 폰 바닥 바 · 목록 카드 바닥 · 빈 미리보기(W2 · W3 · W4)", () => {
  it("폰 바닥 바는 pane 의 마지막 자식이다 — 미리보기가 떠도 바닥을 떠나지 않는다", async () => {
    await render(true);
    const pane =
      container.querySelector('[role="tabpanel"]')!.firstElementChild!;
    expect(pane.lastElementChild!.getAttribute("data-slot")).toBe(
      "data-action-bar",
    );
  });

  it("목록 카드의 바닥 아래 여백은 카드 몫 하나다(36 이 아니라 24)", async () => {
    await render(false);
    expect(container.innerHTML).not.toContain('pb-x6"');
  });
});

describe("미리보기 바닥 글의 셈(재검수 B2)", () => {
  it("N 은 고른 종류 수라 서버가 빈 종류의 표를 빼도 바뀌지 않고, 합계는 고른 종류 건수 합(빈 종류 0)이다", async () => {
    // 고른 종류 셋(거래 · 자산 · 예산) 중 서버가 표 하나만 돌려준다 — 둘은 비어 빠졌다
    state.preview = [
      {
        type: "expense",
        totalCount: 123456,
        columns: [{ key: "date", kind: "text" }],
        rows: [["2026-10-01"]],
      },
    ];
    await render(false);
    await click(btnExact("preview"));
    const text = container.textContent ?? "";
    expect(text).toContain(
      'section.previewFooter{"rows":"1","types":"3","total":"123,459",',
    );
    // 영어 조각 — 행 · 종류 수마다 따로 단 · 복수(count 는 숫자)
    expect(text).toContain(
      'section.previewRows{\\"count\\":1,\\"countText\\":\\"1\\"}',
    );
    expect(text).toContain(
      'section.previewTypes{\\"count\\":3,\\"countText\\":\\"3\\"}',
    );
  });

  it("빈 표의 안내 아이콘은 FileText 다(앱과 같은 아이콘)", async () => {
    state.preview = [
      {
        type: "memo",
        totalCount: 0,
        columns: [{ key: "title", kind: "text" }],
        rows: [],
      },
    ];
    await render(false);
    await click(btnExact("preview"));
    const asset = container.querySelector(
      '[data-slot="result-section-asset"] svg',
    )!;
    expect(asset.getAttribute("class")).toContain("lucide-file-text");
  });
});

describe("미리보기 표는 카드 가장자리까지(table.md 머리 · 줄)", () => {
  const one = [
    {
      type: "expense",
      columns: [{ key: "amount", kind: "text" }],
      rows: [["12000"]],
      totalCount: 1,
    },
  ];

  it("768 이상은 카드 여백 24 를 되돌려 표 상자가 카드 안 끝에서 끝까지 선다", async () => {
    state.preview = one;
    await render(false);
    await click(btnExact("preview"));
    const box = container.querySelector<HTMLElement>('[data-slot="table"]')!;
    expect(box.className).toContain("-mx-x6");
    expect(box.className).toContain("w-auto");
  });
});

// 거래 내역 표 — 날짜 · 유형 · 카테고리 · 금액 · 결제수단 · 수수료 · 받는 금액(서버 열 순서)
const expenseTable = (amount: string, fee = "500") => ({
  type: "expense",
  columns: [
    { key: "date", kind: "text" },
    { key: "type", kind: "expenseType" },
    { key: "category", kind: "text" },
    { key: "amount", kind: "text" },
    { key: "paymentMethod", kind: "paymentMethod" },
    { key: "fee", kind: "text" },
    { key: "receivedAmount", kind: "text" },
  ],
  rows: [
    ["2026-12-01", "EXPENSE", "식비", amount, "CARD", "", ""],
    ["2026-12-02", "TRANSFER", "", amount, "", fee, "990000"],
  ],
  totalCount: 2,
});

describe("767 이하 미리보기는 표가 아니라 목록 줄(table.md 768 미만은 List 줄로 — 앱 내보내기 미리보기와 같은 줄)", () => {
  const rows = () => [
    ...container.querySelectorAll<HTMLElement>(
      '[role="tabpanel"][data-state="active"] [data-section="export-preview-row"]',
    ),
  ];

  it("표를 그리지 않고 줄마다 제목 = 첫 칸, 설명 = 나머지 칸(t3 Tag Group), 뒤 = 금액 칸 값 그대로", async () => {
    state.preview = [expenseTable("12000")];
    await render(true);
    await click(btnExact("preview"));
    expect(container.querySelector('[data-slot="table"]')).toBeNull();
    expect(rows()).toHaveLength(2);
    const [a, b] = rows();
    expect(shown(a!.querySelector('[data-slot="list-title"]')!)).toBe(
      "2026-12-01",
    );
    const detail = a!.querySelector<HTMLElement>('[data-slot="list-detail"]')!;
    const tags = detail.querySelector<HTMLElement>('[data-slot="tag-group"]')!;
    expect(tags.className).toContain("text-t3");
    // 말줄임하지 않고 줄을 바꾼다 — 파일에 들어갈 값을 확인하는 자리
    expect(tags.querySelector(".truncate")).toBeNull();
    // 유형 · 결제수단은 화면 언어로, 빈 칸(수수료 · 받는 금액)은 빼고, 금액은 설명에 두지 않는다
    expect(shown(detail)).toContain("expense");
    expect(shown(detail)).toContain("식비");
    expect(shown(detail)).toContain("form.paymentMethod.CARD");
    expect(shown(detail)).not.toContain("12000");
    // 금액은 파일 값 그대로(쉼표를 붙이지 않는다)
    expect(shown(a!.querySelector('[data-slot="list-suffix"]')!)).toBe("12000");
    // 이체 줄의 수수료 · 받는 금액은 열 머리가 없어 이체 화면과 같은 이름을 붙인다
    const bDetail = shown(b!.querySelector('[data-slot="list-detail"]')!);
    expect(bDetail).toContain('transferFeePrefix{"ns":"expense"} 500');
    expect(bDetail).toContain("transferReceivedTag");
    expect(bDetail).toContain("990000");
  });

  // 핵심 숫자 하나는 오른쪽 값(table.md "768 미만은 List 줄로") — 거래 금액 · 자산 잔액 · 예산 예산액
  it.each([
    {
      type: "asset",
      keys: ["assetName", "balance", "currency"],
      row: ["생활 통장", "1523400", "KRW"],
      suffix: "1523400",
      detail: "KRW",
    },
    {
      type: "budget",
      keys: ["year", "month", "category", "budgetAmount"],
      row: ["2026", "12", "식비", "450000"],
      suffix: "450000",
      detail: "식비",
    },
  ])(
    "$type 표의 핵심 숫자도 설명이 아니라 줄 오른쪽 값",
    async ({ type, keys, row, suffix, detail }) => {
      state.preview = [
        {
          type,
          columns: keys.map((key) => ({ key, kind: "text" })),
          rows: [row],
          totalCount: 1,
        },
      ];
      await render(true);
      await click(btnExact("preview"));
      const el = rows()[0]!;
      expect(shown(el.querySelector('[data-slot="list-suffix"]')!)).toBe(
        suffix,
      );
      const text = shown(el.querySelector('[data-slot="list-detail"]')!);
      expect(text).toContain(detail);
      expect(text).not.toContain(suffix);
    },
  );

  it("금액 열이 없는 표(할 일 · 메모)는 뒤 값이 없다", async () => {
    state.preview = [
      {
        type: "memo",
        columns: ["title", "content"].map((key) => ({ key, kind: "text" })),
        rows: [["장보기", "우유 · 달걀"]],
        totalCount: 1,
      },
    ];
    await render(true);
    await click(btnExact("preview"));
    expect(rows()[0]!.querySelector('[data-slot="list-suffix"]')).toBeNull();
  });

  it("빈 표는 표 자리처럼 비어 있음 안내", async () => {
    state.preview = [{ ...expenseTable("1"), rows: [], totalCount: 0 }];
    await render(true);
    await click(btnExact("preview"));
    expect(rows()).toHaveLength(0);
    expect(shown(container)).toContain("section.previewEmptyTitle");
  });

  describe("가리기를 바꿔 다시 받는 동안 — 목록 줄 스켈레톤, 줄 높이는 지운 순간의 높이", () => {
    let release!: () => void;
    const holdNext = () => {
      state.previewGate = new Promise((r) => (release = r));
    };
    const skeletonRows = () => [
      ...container.querySelectorAll<HTMLElement>(
        '[role="tabpanel"][data-state="active"] [data-section="export-preview-skeleton-row"]',
      ),
    ];
    let heights: Map<string, number>;
    beforeEach(() => {
      vi.useFakeTimers();
      heights = new Map([
        ["2026-12-01", 64],
        ["2026-12-02", 82],
      ]);
      // 줄 높이 — 첫 칸 글로 줄을 알아본다(jsdom 은 배치를 하지 않는다)
      vi.spyOn(
        HTMLElement.prototype,
        "getBoundingClientRect",
      ).mockImplementation(function (this: HTMLElement) {
        const title = (
          this.querySelector?.('[data-slot="list-title"]')?.textContent ?? ""
        ).replace(/[\u200B\u2060]/g, "");
        const h = [...heights].find(([k]) => title.includes(k))?.[1] ?? 0;
        return {
          width: 0,
          height: h,
          top: 0,
          left: 0,
          right: 0,
          bottom: h,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        } as DOMRect;
      });
    });
    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
      document.documentElement.style.fontSize = "";
    });

    it("지운 순간 줄 수 그대로, 줄마다 잰 높이로 — 0 ~ 1초는 보이지 않게, 1초부터 스켈레톤, 응답이 오면 새 값", async () => {
      state.preview = [expenseTable("12000")];
      await render(true);
      await click(btnExact("preview"));
      holdNext();
      state.preview = [expenseTable("****", "****")];
      await click(maskBox());
      expect(document.body.textContent).not.toContain("12000");
      expect(rows()).toHaveLength(0);
      expect(container.querySelector('[data-slot="table"]')).toBeNull();
      const sk = skeletonRows();
      expect(sk).toHaveLength(2);
      expect(sk.map((r) => r.style.height)).toEqual(["64px", "82px"]);
      expect(sk[0]!.parentElement!.className).toContain("invisible");
      // 뒤 금액 자리도 기다린다(금액 열이 있다)
      expect(sk[0]!.querySelectorAll('[data-slot="skeleton"]').length).toBe(3);
      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
      expect(skeletonRows()[0]!.parentElement!.className).not.toContain(
        "invisible",
      );
      expect(skeletonRows().map((r) => r.style.height)).toEqual([
        "64px",
        "82px",
      ]);
      await act(async () => release());
      expect(skeletonRows()).toHaveLength(0);
      expect(
        shown(rows()[0]!.querySelector('[data-slot="list-suffix"]')!),
      ).toBe("****");
    });

    it("설명이 없던 줄은 스켈레톤에도 설명 자리가 없다", async () => {
      const table = expenseTable("12000");
      table.rows[1] = ["2026-12-02", "", "", "12000", "", "", ""];
      state.preview = [table];
      await render(true);
      await click(btnExact("preview"));
      expect(rows()[1]!.querySelector('[data-slot="list-detail"]')).toBeNull();
      holdNext();
      await click(maskBox());
      // 제목 · 설명 · 금액 / 제목 · 금액
      const parts = () =>
        skeletonRows().map(
          (r) => r.querySelectorAll('[data-slot="skeleton"]').length,
        );
      expect(parts()).toEqual([3, 2]);
      document.documentElement.style.fontSize = "32px";
      await act(async () => {
        window.dispatchEvent(new Event("resize"));
      });
      expect(parts()).toEqual([3, 2]);
      await act(async () => release());
    });

    it("카테고리 없는 전체 예산 줄은 연-월과 금액뿐 — 빈 설명 · 빈 구분이 없고 스켈레톤에도 설명 자리가 없다", async () => {
      state.preview = [
        {
          type: "budget",
          columns: ["year", "month", "category", "budgetAmount"].map((key) => ({
            key,
            kind: "text",
          })),
          rows: [
            ["2026", "12", "", "1500000"],
            ["2026", "12", "식비", "600000"],
          ],
          totalCount: 2,
        },
      ];
      await render(true);
      await click(btnExact("preview"));
      const [total, food] = rows();
      expect(total!.querySelector('[data-slot="list-detail"]')).toBeNull();
      expect(total!.querySelector('[data-slot="tag-group"]')).toBeNull();
      expect(shown(total!)).toBe("2026-121500000");
      expect(shown(food!.querySelector('[data-slot="list-detail"]')!)).toBe(
        "식비",
      );
      holdNext();
      await click(maskBox());
      // 제목 · 금액 / 제목 · 설명 · 금액
      expect(
        skeletonRows().map(
          (r) => r.querySelectorAll('[data-slot="skeleton"]').length,
        ),
      ).toEqual([2, 3]);
      await act(async () => release());
    });

    it("기다리는 중에 가리기를 한 번 더 바꿔도 처음 잰 높이를 지킨다", async () => {
      state.preview = [expenseTable("12000")];
      await render(true);
      await click(btnExact("preview"));
      holdNext();
      await click(maskBox());
      await click(maskBox());
      expect(skeletonRows().map((r) => r.style.height)).toEqual([
        "64px",
        "82px",
      ]);
      await act(async () => release());
      expect(rows()).toHaveLength(2);
    });

    it("기다리는 중에 글자 크기가 바뀌면 잰 높이는 버린다", async () => {
      state.preview = [expenseTable("12000")];
      await render(true);
      await click(btnExact("preview"));
      holdNext();
      await click(maskBox());
      expect(skeletonRows()[0]!.style.height).toBe("64px");
      document.documentElement.style.fontSize = "32px";
      await act(async () => {
        window.dispatchEvent(new Event("resize"));
      });
      expect(skeletonRows()).toHaveLength(2);
      expect(skeletonRows().map((r) => r.style.height)).toEqual(["", ""]);
      await act(async () => release());
    });
  });
});

describe("768 이상 표 — 숫자 열 · 기다리는 동안의 고정 틀", () => {
  it("금액 같은 숫자 열은 머리까지 오른쪽, 값 글(쉼표 없는 파일 값)은 그대로", async () => {
    state.preview = [expenseTable("12000")];
    await render(false);
    await click(btnExact("preview"));
    const heads = [
      ...container.querySelectorAll<HTMLElement>(
        '[role="tabpanel"][data-state="active"] thead th',
      ),
    ];
    const align = heads.map((h) => h.getAttribute("data-align"));
    // 날짜 · 유형 · 카테고리 · 금액 · 결제수단 · 수수료 · 받는 금액
    expect(align).toEqual([
      "start",
      "start",
      "start",
      "end",
      "start",
      "end",
      "end",
    ]);
    const cells = [
      ...container.querySelectorAll<HTMLElement>(
        '[role="tabpanel"][data-state="active"] tbody tr:first-child td',
      ),
    ];
    expect(cells[3]!.className).toContain("tabular-nums");
    expect(cells[3]!.textContent).toBe("12000");
    expect(cells[0]!.className).not.toContain("tabular-nums");
  });

  describe("가리기를 바꿔 기다리는 동안 열 폭 · 가로로 민 자리를 지킨다(skeleton.md 다른 내용을 받을 때)", () => {
    let release!: () => void;
    const holdNext = () => {
      state.previewGate = new Promise((r) => (release = r));
    };
    const heads = () => [
      ...container.querySelectorAll<HTMLElement>(
        '[role="tabpanel"][data-state="active"] thead th',
      ),
    ];
    const box = () =>
      container.querySelector<HTMLElement>(
        '[role="tabpanel"][data-state="active"] [data-slot="table"]',
      )!;
    // 열 폭 — 머리 글로 열을 알아본다. 가로 스크롤 자리 — 요소마다 기억한다(jsdom 은 배치를 하지 않는다)
    const widths: Record<string, number> = {
      "section.column.date": 120.5,
      "section.column.type": 80,
      "section.column.category": 96,
      "section.column.amount": 110,
      "section.column.paymentMethod": 130,
      "section.column.fee": 90,
      "section.column.receivedAmount": 140,
    };
    const scroll = new WeakMap<Element, number>();
    beforeEach(() => {
      vi.useFakeTimers();
      vi.spyOn(
        HTMLElement.prototype,
        "getBoundingClientRect",
      ).mockImplementation(function (this: HTMLElement) {
        const w =
          this.tagName === "TH" ? (widths[this.textContent ?? ""] ?? 0) : 0;
        return {
          width: w,
          height: 0,
          top: 0,
          left: 0,
          right: w,
          bottom: 0,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        } as DOMRect;
      });
      vi.spyOn(Element.prototype, "scrollLeft", "get").mockImplementation(
        function (this: Element) {
          return scroll.get(this) ?? 0;
        },
      );
      vi.spyOn(Element.prototype, "scrollLeft", "set").mockImplementation(
        function (this: Element, v: number) {
          scroll.set(this, v);
        },
      );
    });
    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it("기다리는 동안 표를 더 밀면 응답 뒤에도 그 자리다", async () => {
      state.preview = [expenseTable("12000")];
      await render(false);
      await click(btnExact("preview"));
      box().scrollLeft = 240;
      holdNext();
      await click(maskBox());
      box().scrollLeft = 90;
      box().dispatchEvent(new Event("scroll"));
      await act(async () => release());
      expect(box().scrollLeft).toBe(90);
    });

    it("켠 직후 · 1초 뒤 열 폭과 가로 자리가 그대로, 응답 뒤에는 내용에 맞춰 풀린다", async () => {
      state.preview = [expenseTable("12000")];
      await render(false);
      await click(btnExact("preview"));
      expect(heads().map((h) => h.style.width)).toEqual(Array(7).fill(""));
      box().scrollLeft = 240;
      holdNext();
      state.preview = [expenseTable("****", "****")];
      await click(maskBox());
      const frozen = [
        "120.5px",
        "80px",
        "96px",
        "110px",
        "130px",
        "90px",
        "140px",
      ];
      expect(heads().map((h) => h.style.width)).toEqual(frozen);
      expect(heads().map((h) => h.style.minWidth)).toEqual(frozen);
      expect(box().scrollLeft).toBe(240);
      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
      expect(heads().map((h) => h.style.width)).toEqual(frozen);
      expect(box().scrollLeft).toBe(240);
      await act(async () => release());
      expect(heads().map((h) => h.style.width)).toEqual(Array(7).fill(""));
      expect(shown(container)).toContain("****");
      expect(box().scrollLeft).toBe(240);
    });
  });
});
