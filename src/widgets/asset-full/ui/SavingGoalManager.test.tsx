// 저축 목표 관리 폰 — 흰 면 하나 · 막대 · % 한 색 · 금액 가림(asset.savingGoals) · 실패(I-08 24 ~ 28)
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { stripInvisibleBreaks } from "@/shared/lib/copy-clean";

/** 보이는 글 — 잇기 · 끊을 자리 글자(U+2060 · U+200B)를 걷은 글(복사한 글과 같다) */
const shown = (el: Element) => stripInvisibleBreaks(el.textContent ?? "");

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const show = vi.hoisted(() => vi.fn());
vi.mock("@/shared/ds/snackbar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/ds/snackbar")>()),
  useSnackbar: () => ({ show, dismiss: vi.fn() }),
}));
const deleteAsync = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      o ? `${k}${JSON.stringify(o)}` : k,
    i18n: { language: "ko" },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("react-router-dom", () => ({
  useLocation: () => ({ pathname: "/", search: "" }),
}));
// 추가 · 수정 시트는 열렸는지(새 목표인지)만 본다 — 안의 폼은 SavingGoalAddDialog.test 가 본다
// 수정 폼 바닥 [삭제] 는 onDelete — 시험이 그 자리를 누르려고 붙잡아 둔다
const sheetProps = vi.hoisted(() => ({
  last: null as null | { goal: unknown; onDelete?: () => void },
}));
vi.mock("./SavingGoalAddDialog", () => ({
  SavingGoalAddDialog: (p: { goal: unknown; onDelete?: () => void }) => {
    sheetProps.last = p;
    return <div data-testid="goal-sheet" data-new={String(p.goal === null)} />;
  },
}));

const goalsState = {
  q: { data: undefined, isError: false, refetch: vi.fn() } as {
    data: unknown;
    isError: boolean;
    refetch: ReturnType<typeof vi.fn>;
  },
};
vi.mock("@/features/savingGoal", () => ({
  useSavingGoals: () => goalsState.q,
  useDeleteSavingGoal: () => ({
    mutate: vi.fn(),
    mutateAsync: deleteAsync,
    isPending: false,
  }),
}));

const { SavingGoalManager } = await import("./SavingGoalManager");
const { setHiddenCardsLocal } =
  await import("@/shared/lib/groo/hide-amounts-core");

const goal = (rowId: number, color: string, extra: object = {}) => ({
  rowId,
  title: `목표 ${rowId}`,
  targetAmount: 1_000_000,
  currentAmount: 250_000,
  color,
  icon: "piggy-bank",
  deadlineDate: null,
  isAchieved: "N",
  ...extra,
});

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  goalsState.q = {
    data: {
      goals: [goal(1, "#ef4444"), goal(2, "#22c55e", { isAchieved: "Y" })],
    },
    isError: false,
    refetch: vi.fn(),
  };
});
afterEach(() => {
  act(() => setHiddenCardsLocal([]));
  act(() => root.unmount());
  container.remove();
});
const render = (mobile = true) =>
  act(() => root.render(<SavingGoalManager mobile={mobile} />));

describe("저축 목표 폰 — 흰 면 하나(I-08 24)", () => {
  it("카드 · 줄 사이 선이 없다", () => {
    render();
    expect(container.querySelector("[data-slot=card]")).toBeNull();
    expect(container.querySelector("hr, [data-slot=list-divider]")).toBeNull();
  });
  it("전체 진행률은 막대 없이 큰 숫자 + %, 목록 제목은 '목표 목록 · N개'", () => {
    render();
    expect(shown(container)).toContain("savingGoal.overallProgress");
    expect(shown(container)).toContain("500,000");
    expect(shown(container)).toContain("2,000,000");
    expect(shown(container)).toContain('savingGoal.goalCount{"n":2}');
    // 막대는 줄마다 하나(둘) — 요약에는 없다
    expect(container.querySelectorAll("[role=meter]")).toHaveLength(2);
  });
});

describe("막대 · % 는 한 색(fg-brand) — 목표 색은 타일에만(I-08 26)", () => {
  it("목표 색이 다른 둘의 막대 채움이 같은 클래스이고 인라인 배경이 없다", () => {
    render();
    const fills = Array.from(
      container.querySelectorAll("[data-slot=progress-fill]"),
    ) as HTMLElement[];
    expect(fills).toHaveLength(2);
    for (const f of fills) {
      expect(f.className).toContain("bg-fg-brand");
      expect(f.style.background).toBe("");
    }
    const pcts = Array.from(container.querySelectorAll("li span")).filter((s) =>
      /^\d+%$/.test(s.textContent ?? ""),
    );
    expect(pcts.length).toBeGreaterThan(0);
    for (const p of pcts) expect(p.className).toContain("text-fg-brand");
  });
  it("달성 목표는 배지 '달성'이 제목 곁에 붙는다", () => {
    render();
    expect(container.querySelectorAll("[data-slot=badge]")).toHaveLength(1);
  });
});

describe("저축 목표 금액 가림(asset.savingGoals) — 웹도 앱처럼(I-08 27)", () => {
  it("켜면 요약 · 줄 금액이 ••••, 막대 · % 는 보인다", () => {
    render();
    expect(shown(container)).toContain("250,000");
    act(() => setHiddenCardsLocal(["asset.savingGoals"]));
    expect(shown(container)).not.toContain("250,000");
    expect(shown(container)).not.toContain("1,000,000");
    expect(shown(container)).toContain("••••");
    expect(container.querySelectorAll("[role=meter]")).toHaveLength(2);
    expect(shown(container)).toContain("25%");
  });
});

describe("저축 목표 — 빈 · 불러오는 중 · 실패(I-08 28)", () => {
  const classes = (el: Element) => el.getAttribute("class")?.split(/\s+/) ?? [];
  const phone = () =>
    container.querySelector<HTMLElement>("[data-slot=saving-goal-phone]")!;
  const empty = () => {
    goalsState.q = {
      data: { goals: [] },
      isError: false,
      refetch: vi.fn(),
    };
  };

  it("목표 0개(폰) — 프리셋과 같은 꼴: 목록 제목 · 글 버튼 없이 결과(large) 하나, 요약 없음", () => {
    empty();
    render();
    const result = container.querySelector<HTMLElement>(
      "[data-slot=result-section]",
    )!;
    expect(shown(result)).toContain("savingGoal.emptyTitle");
    expect(shown(result)).toContain("savingGoal.emptyDesc");
    // 아이콘 piggy-bank
    expect(result.querySelector("svg.lucide-piggy-bank")).not.toBeNull();
    // 제목 22(large)
    expect(result.querySelector("h2")!.className).toContain("text-t8");
    expect(shown(container)).not.toContain("savingGoal.goalCount");
    expect(shown(container)).not.toContain("savingGoal.overallProgress");
    // [목표 추가] 는 결과의 첫 버튼 하나뿐이다(목록 제목의 글 버튼이 없다)
    const adds = Array.from(container.querySelectorAll("button")).filter(
      (b) => b.textContent === "addGoal",
    );
    expect(adds).toHaveLength(1);
    expect(result.contains(adds[0]!)).toBe(true);
  });

  it("목표 0개(폰) — 흰 면의 남은 높이를 채우는 세로 flex 바로 아래에 결과(grow)가 선다", () => {
    empty();
    render();
    expect(classes(phone())).toEqual(
      expect.arrayContaining(["flex", "flex-1", "flex-col"]),
    );
    const result = phone().querySelector(":scope > [data-slot=result-section]");
    expect(result).not.toBeNull();
    expect(classes(result!)).toContain("grow");
  });

  it("[목표 추가] 를 누르면 추가 시트를 바로 연다(폰 · 데스크톱)", () => {
    for (const mobile of [true, false]) {
      empty();
      render(mobile);
      expect(container.querySelector("[data-testid=goal-sheet]")).toBeNull();
      const add = container.querySelector<HTMLButtonElement>(
        "[data-slot=result-section] button",
      )!;
      expect(shown(add)).toBe("addGoal");
      act(() => add.click());
      const sheet = container.querySelector("[data-testid=goal-sheet]");
      expect(sheet?.getAttribute("data-new")).toBe("true");
      act(() => root.render(<></>));
    }
  });

  it("목표 0개(데스크톱) — 목록 카드 안 결과(medium), 목록 제목 없음", () => {
    empty();
    render(false);
    const result = container.querySelector<HTMLElement>(
      "[data-slot=card] [data-slot=result-section]",
    )!;
    expect(shown(result)).toContain("savingGoal.emptyTitle");
    expect(result.querySelector("h2")!.className).toContain("text-t5");
    expect(shown(container)).not.toContain("savingGoal.goalCount");
  });

  it("목록이 있으면(폰) 결과가 없고 늘어나는 자식이 없다 — 요약 · 목록은 위에 그대로", () => {
    render();
    expect(phone().querySelector("[data-slot=result-section]")).toBeNull();
    expect(shown(container)).toContain("savingGoal.goalCount");
    for (const child of Array.from(phone().children)) {
      expect(classes(child)).not.toContain("grow");
      expect(classes(child)).not.toContain("flex-1");
    }
  });

  it("실패(폰) — 실패 결과도 남은 자리를 채우는 세로 flex 안에 선다", () => {
    goalsState.q = { data: undefined, isError: true, refetch: vi.fn() };
    render();
    const wrap = phone().firstElementChild!;
    expect(classes(wrap)).toEqual(
      expect.arrayContaining(["flex", "flex-1", "flex-col"]),
    );
    expect(
      wrap.querySelector(":scope > [data-slot=result-section]"),
    ).not.toBeNull();
  });
  it("실패(데스크톱 768 이상) — 회색 바닥 위가 아니라 머리 없는 카드 한 장 안에 medium", () => {
    goalsState.q = { data: undefined, isError: true, refetch: vi.fn() };
    render(false);
    const result = container.querySelector("[data-slot=result-section]");
    expect(result?.getAttribute("data-kind")).toBe("failure");
    expect(result?.getAttribute("data-size")).toBe("medium");
    const card = result?.closest("[data-slot=card]");
    expect(card).not.toBeNull();
    expect(card?.querySelector("[data-slot=card-header]")).toBeNull();
    expect(container.querySelectorAll("[data-slot=card]")).toHaveLength(1);
  });
  it("실패 → 다시 시도(오류 원문 없음), 누르면 다시 받는다", () => {
    goalsState.q = { data: undefined, isError: true, refetch: vi.fn() };
    render();
    expect(shown(container)).toContain("savingGoal.loadFailed");
    const retry = container.querySelector(
      "[data-slot=result-section] button",
    ) as HTMLButtonElement;
    act(() => retry.click());
    expect(goalsState.q.refetch).toHaveBeenCalled();
  });
});

describe("저축 목표 데스크톱 — 줄을 누르면 수정(list.md · menu.md 줄의 동작)", () => {
  it("줄 끝 수정 · 삭제 아이콘이 없다 — 목록 안 누르는 것은 줄뿐", () => {
    render(false);
    const list = container.querySelector("[data-slot=list]")!;
    const buttons = Array.from(list.querySelectorAll("button"));
    expect(buttons.length).toBeGreaterThan(0);
    for (const x of buttons)
      expect(x.getAttribute("data-slot")).toBe("list-body");
  });

  it("줄을 누르면 그 목표의 수정 시트, 시트 바닥 [삭제] 가 확인창으로 간다", async () => {
    render(false);
    await openDelete();
    // 시트를 닫고 확인창 하나만 — 한 번에 표면 하나
    expect(document.querySelector("[data-testid=goal-sheet]")).toBeNull();
    const d = document.querySelector("[role=alertdialog]");
    expect(d?.textContent).toContain("savingGoal.deleteTitle");
    expect(d?.textContent).toContain("목표 1");
  });
});

/** 줄을 눌러 수정 시트 → 시트 바닥 [삭제] → 확인창(폰 · 데스크톱 같은 길) */
async function openDelete() {
  await act(async () => {
    (container.querySelector("[data-slot=list] button") as HTMLElement).click();
  });
  expect(
    document
      .querySelector("[data-testid=goal-sheet]")
      ?.getAttribute("data-new"),
  ).toBe("false");
  await act(async () => sheetProps.last!.onDelete!());
}

describe("저축 목표 삭제 확인창 — ds Alert Dialog (I-28 3-6)", () => {
  it("제목이 이름을 짚고 확정은 criticalSolid, 끝나면 닫는다", async () => {
    deleteAsync.mockClear();
    render(false);
    await openDelete();
    const d = document.querySelector("[role=alertdialog]");
    expect(d?.getAttribute("aria-modal")).toBe("true");
    expect(shown(d!)).toContain("savingGoal.deleteTitle");
    expect(shown(d!)).toContain("목표 1");
    const ok = document.querySelector("[data-slot=alert-dialog-action]");
    expect(ok?.className).toContain("bg-bg-critical-solid");
    await act(async () => {
      (ok as HTMLElement).click();
    });
    expect(deleteAsync).toHaveBeenCalledWith(1);
    expect(document.querySelector("[role=alertdialog]")).toBeNull();
  });

  it("삭제가 실패하면 확인창을 닫고 critical 스낵바 + 다시 시도", async () => {
    show.mockClear();
    deleteAsync.mockClear();
    deleteAsync.mockRejectedValueOnce(new Error("x"));
    render(false);
    await openDelete();
    await act(async () => {
      (
        document.querySelector("[data-slot=alert-dialog-action]") as HTMLElement
      ).click();
    });
    expect(document.querySelector("[role=alertdialog]")).toBeNull();
    const opt = show.mock.calls[0]![0];
    expect(opt.tone).toBe("critical");
    expect(opt.message).toBe("savingGoal.deleteFailed");
    await act(async () => opt.action.onClick());
    expect(deleteAsync).toHaveBeenCalledTimes(2);
  });
});
