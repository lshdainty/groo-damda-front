// 자산을 만든 시각보다 이른 매매 막기(사용자 결정 2026-12-03, 서버 AST_046).
//
// 잠그는 것: ① 폼을 열면 하한만 묻는 첫 미리보기(거래일시 없음)를 부른다 ② 날짜 고르기는 하한 날보다 이른 날을 막는다(그날은 된다)
// ②-b 내일 이후도 막는다(QA 12-25 결정 6) · ②-c 지금 뒤 시각도 — 고르면 지금으로 내리고, 저장 직전에도 지금을 넘으면 지금으로
//      (QA 12-30 1번 — 매매 일시는 지금까지만, 서버도 지금 뒤를 거절)
// ③ 하한 날을 고르면 이른 시각은 하한 시각으로 오른다 · 시각 칸도 "완료" 때 오른다 — 같은 시각은 그대로
// ④ AST_046(미리보기 · 저장)은 화면이 쓴 글(하한 시각 "요일 · 시각" · 없으면 고정 문구)을 날짜 · 시각 짝 아래 한 줄 오류 글로 —
//    서버 문구는 쓰지 않는다(디자인시스템 판정 2026-12-22). 맨 위 Callout · 미리보기 실패 띠가 아니다.
// ⑤ 짝 모양(time-picker.md "날짜와 함께" 69-73 · 93-101) — 날짜 칸은 글이 다 들어가는 폭 이상으로 늘고(min-w-max flex-1),
//    시각 칸은 최소 144 · 글만큼(w-max min-w-[144px] shrink-0), 한 줄에 안 들어가면 감싸기(flex-wrap)로 시각 칸이 다음 줄로.
//    오류 글은 짝 밖 아래 — 날짜 칸 안에 두면 아래 맞춤(items-end) 때문에 시각 칸이 오류 글만큼 내려간다.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { waitUntil } from "@/shared/lib/wait-until.test-utils";
import type {
  Asset,
  AssetHolding,
  AssetTradeFormValues,
} from "@/entities/asset";
import { formatDateValue } from "@/shared/ds/date-picker";
import {
  click,
  installDomStubs,
  lastButton,
  setInput,
} from "./asset-form/test-helpers";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

// 서버 문구 — 시각이 "2026-12-02 19:13" 꼴이다. 화면에 나오면 안 된다
const SERVER_MSG =
  "이 자산은 2026-12-02 19:13에 만들었어요. 그보다 이른 매매는 적을 수 없으니 거래 일시를 2026-12-02 19:13 이후로 골라주세요";
const ast046 = { response: { data: { code: "AST_046", message: SERVER_MSG } } };
// 화면이 쓰는 글 — 하한(2026-12-02 19:13, 올해)을 요일 · 시각 표기로 실은 키(t 목은 키|when 을 돌려준다)
const FLOOR_TEXT = "trade.floorError|12월 2일 (수) 오후 7:13";

const st = vi.hoisted(() => ({
  previewArgs: [] as unknown[],
  earliest: "2026-12-02T19:13:00" as string | null,
  previewError: null as unknown,
  saveError: null as unknown,
  reset: vi.fn(),
  mutate: vi.fn(),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: { when?: string }) => (o?.when ? `${k}|${o.when}` : k),
    i18n: { language: "ko" },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@/features/asset", () => ({
  useCreateTrade: () => ({
    mutate: st.mutate,
    reset: st.reset,
    isPending: false,
    isError: st.saveError != null,
    error: st.saveError,
  }),
  useAssets: () => ({ data: { assets: [] } }),
  useTradePreview: (data: AssetTradeFormValues | null) => {
    st.previewArgs.push(data);
    if (data == null) return { data: undefined, isError: false, error: null };
    // 하한만 묻는 첫 미리보기 — 수량 0(거래일시는 고르기 전이면 본 미리보기에도 없다)
    if (data.quantity === "0")
      return {
        data: { cashDelta: 0, cashAfter: 0, earliestTradeAt: st.earliest },
        isError: false,
        error: null,
      };
    return st.previewError
      ? {
          data: undefined,
          isError: true,
          error: st.previewError,
          refetch: vi.fn(),
        }
      : {
          data: { cashDelta: 0, cashAfter: 0, earliestTradeAt: st.earliest },
          isError: false,
          error: null,
        };
  },
}));

const { TradeStepHost } = await import("./trade-step.test-utils");

const asset = {
  rowId: 11,
  assetName: "증권 계좌",
  assetType: "INVESTMENT",
  currency: "KRW",
  exchangeRate: 1,
} as unknown as Asset;
const holding = {
  rowId: 1,
  linked: false,
  holdingName: "가상 종목",
  holdingType: "STOCK",
  quantity: "10",
  avgPrice: "1000",
} as unknown as AssetHolding;

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  installDomStubs();
  // 지금 = 2026-12-03 20:30(폼의 기본 거래일시), 자산을 만든 시각 = 전날 19:13
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 3, 20, 30));
  st.previewArgs = [];
  st.earliest = "2026-12-02T19:13:00";
  st.previewError = null;
  st.saveError = null;
  st.reset.mockClear();
  st.mutate.mockClear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  document.body.removeAttribute("style");
  vi.useRealTimers();
  await new Promise((r) => setTimeout(r, 50));
});

const mount = () =>
  act(() =>
    root.render(
      <TradeStepHost asset={asset} holding={holding} onClose={vi.fn()} />,
    ),
  );
const pair = () =>
  document.body.querySelector<HTMLElement>("[data-slot=trade-date-pair]");
// 칸의 이름은 "종류, 값"(#336) — t 는 키를 그대로 돌려준다
const named = (kind: string) =>
  document.body.querySelector<HTMLButtonElement>(
    `button[aria-label^="${kind}, "]`,
  )!;
const dateButton = () => named("trade.dateFieldName");
const timeButton = () => named("trade.timeFieldName");
const valueOf = (b: HTMLElement) =>
  b
    .closest("[data-slot=input-button]")
    ?.querySelector("[data-slot=input-button-value]")?.textContent ?? null;
const timeText = () => valueOf(timeButton());
const openDate = () => click(dateButton());
const openTime = () => click(timeButton());
const day = (key: string) =>
  document.body.querySelector<HTMLButtonElement>(`button[data-date="${key}"]`);
const done = () => click(lastButton("done"));
// 시각 휠 — ↓ 는 한 칸 뒤(+1), ↑ 는 한 칸 앞(-1). 굴린 값은 휠이 멈춘 뒤 들어간다 — 200ms 미끄럼(rAF) + 멈춤 판정.
// 정해 둔 시간(옛 450ms)만 기다리지 않고 칼럼의 값 글(aria-valuetext)이 `expected` 가 될 때까지 본다 — 기계가 바쁘면
// rAF · 타이머가 밀려 450ms 안에 값이 안 들어가, 굴리기 전 값으로 '완료' 되고 "오후 7:14" 대신 "오후 7:13" 이 남았다.
// 시계(Date)는 beforeEach 가 멈춰 두니 분이 넘어갈 일은 없다 — 흔들린 것은 실제 시간에 기대는 휠 애니메이션이다.
const wheel = async (
  column: "hour" | "minute",
  key: string,
  expected: string,
) => {
  const col = document.body.querySelector(`[data-column=${column}]`)!;
  act(() => {
    col.dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
    );
  });
  await waitUntil(() => col.getAttribute("aria-valuetext") === expected);
  expect(col.getAttribute("aria-valuetext")).toBe(expected);
};
const pickDay = (key: string) => {
  openDate();
  click(day(key));
  done();
};
const dateError = () =>
  document.body.querySelector("[data-slot=trade-date-error]")?.textContent ??
  null;

const fill = () => {
  const inputs = [
    ...document.body.querySelectorAll<HTMLInputElement>(
      "[data-slot=text-input-value]",
    ),
  ];
  setInput(inputs[0]!, "3");
  setInput(inputs[1]!, "30000");
};
/** 수량 · 금액까지 채운 미리보기 — 하한만 묻는 첫 미리보기(수량 0)는 뺀다 */
const lastPreview = () =>
  (st.previewArgs as (AssetTradeFormValues | null)[])
    .filter((a) => a != null && a.quantity !== "0")
    .slice(-1)[0];
const saved = () => {
  expect(st.mutate).toHaveBeenCalledTimes(1);
  return st.mutate.mock.calls[0]![0] as AssetTradeFormValues;
};

// 보이는 시각은 폼을 연 때 · 분까지라, 그대로 보내면 그 뒤(같은 분의 몇 초 뒤라도)에 고친 예수금보다 앞서 매매가 잔액에서 빠지고
// 사이에 들어온 매매와 순서가 바뀐다(QA 12-31). 건드리지 않았으면 비워 서버가 저장한 때를 쓴다 — 앱 `_tradeDateText` 와 같은 규칙.
describe("거래일시는 직접 골랐을 때만 보낸다", () => {
  it("건드리지 않으면 저장 · 미리보기 모두 거래일시가 없다 — 칸에는 시각이 보인다", async () => {
    mount();
    expect(timeText()).toBe("오후 8:30");
    fill();
    await waitUntil(() => lastPreview() != null);
    expect(lastPreview()!.tradeDate).toBeUndefined();
    vi.setSystemTime(new Date(2026, 11, 3, 20, 50));
    click(lastButton("trade.actionBuy"));
    expect(JSON.parse(JSON.stringify(saved()))).not.toHaveProperty("tradeDate");
  });

  it("건드리지 않았으면 기기 시계가 뒤로 가도 비워 보낸다", () => {
    mount();
    fill();
    vi.setSystemTime(new Date(2026, 11, 3, 20, 25));
    click(lastButton("trade.actionBuy"));
    expect(saved().tradeDate).toBeUndefined();
  });

  it("날짜만 고르면 그 날짜와 보이던 시각을 보낸다 — 미리보기도 같은 값", async () => {
    mount();
    pickDay("2026-12-02");
    fill();
    await waitUntil(() => lastPreview() != null);
    expect(lastPreview()!.tradeDate).toBe("2026-12-02T20:30:00");
    click(lastButton("trade.actionBuy"));
    expect(saved().tradeDate).toBe("2026-12-02T20:30:00");
  });

  it("골랐다가 다시 바꾸면 마지막에 고른 값 — 처음 값으로 되돌려도 고른 값이다", async () => {
    mount();
    openTime();
    await wheel("hour", "ArrowUp", "7"); // 19:30
    done();
    openTime();
    await wheel("hour", "ArrowDown", "8"); // 다시 20:30
    done();
    fill();
    vi.setSystemTime(new Date(2026, 11, 3, 20, 50));
    click(lastButton("trade.actionBuy"));
    expect(saved().tradeDate).toBe("2026-12-03T20:30:00");
  });

  it("고르개를 열었다 닫기만 하면 건드리지 않은 것이다", () => {
    mount();
    openTime();
    act(() => {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    fill();
    click(lastButton("trade.actionBuy"));
    expect(saved().tradeDate).toBeUndefined();
  });
});

// 칸에 보이는 시각이 저장될 때와 맞도록, 고르지 않은 동안 지금을 따라간다(디자인시스템 판정 2026-12-31)
describe("고르지 않은 거래일시는 지금을 따라간다", () => {
  /** 탭으로 돌아왔다 — 분 타이머를 기다리지 않고 바로 맞춘다 */
  const comeBack = () =>
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
  const at = (d: number, h: number, m: number) =>
    vi.setSystemTime(new Date(2026, 11, d, h, m));
  const dateText = () => valueOf(dateButton());

  it("분이 바뀌면 칸의 시각도 바뀐다 — 미리보기는 다시 묻지 않는다", () => {
    vi.useRealTimers();
    vi.useFakeTimers({
      toFake: ["Date", "setTimeout", "clearTimeout"],
      now: new Date(2026, 11, 3, 20, 30, 40),
    });
    mount();
    fill();
    act(() => vi.advanceTimersByTime(1000)); // 20:30:41 — 미리보기(350ms)가 나갔다
    const asked = lastPreview();
    expect(asked).toBeTruthy();
    expect(timeText()).toBe("오후 8:30");
    act(() => vi.advanceTimersByTime(19_000)); // 20:31:00
    expect(timeText()).toBe("오후 8:31");
    act(() => vi.advanceTimersByTime(120_000));
    expect(timeText()).toBe("오후 8:33");
    // 같은 몸통(같은 참조)이라 쿼리 키가 그대로다
    expect(lastPreview()).toBe(asked);
  });

  it("자정을 넘기면 날짜 칸도 같이 바뀐다", () => {
    at(3, 23, 59);
    mount();
    at(4, 0, 0);
    comeBack();
    expect(dateText()).toBe(formatDateValue(new Date(2026, 11, 4), new Date()));
    expect(timeText()).toBe("오전 12:00");
  });

  it("다른 창에 갔다가 돌아와도 바로 맞춘다", () => {
    mount();
    at(3, 20, 45);
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(timeText()).toBe("오후 8:45");
  });

  it("고르면 멈춘다 — 바꾸지 않고 '완료' 를 눌러도", () => {
    mount();
    openTime();
    done();
    at(3, 20, 45);
    comeBack();
    expect(timeText()).toBe("오후 8:30");
  });

  it("고르개를 연 동안 멈추고, '완료' 면 그때 보이던 값 · 닫기만 하면 다시 따라간다", () => {
    mount();
    openTime();
    at(3, 20, 45);
    comeBack();
    expect(timeText()).toBe("오후 8:30");
    act(() => {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    expect(timeText()).toBe("오후 8:45");
    openDate();
    at(3, 20, 50);
    comeBack();
    expect(timeText()).toBe("오후 8:45");
    click(day("2026-12-02"));
    done();
    expect(timeText()).toBe("오후 8:45");
    expect(dateText()).toBe(formatDateValue(new Date(2026, 11, 2), new Date()));
  });

  it("[저장] 을 누르면 멈추고, 실패해 폼이 남으면 다시 따라간다", () => {
    mount();
    fill();
    click(lastButton("trade.actionBuy"));
    at(3, 20, 45);
    comeBack();
    expect(timeText()).toBe("오후 8:30");
    const opts = st.mutate.mock.calls[0]![1] as {
      onError: () => void;
      onSettled: () => void;
    };
    act(() => {
      opts.onError();
      opts.onSettled();
    });
    expect(timeText()).toBe("오후 8:45");
  });

  it("바뀔 때 화면 읽기 프로그램이 저절로 읽지 않는다 — live 영역이 아니다", () => {
    mount();
    expect(
      pair()!.closest("[aria-live], [role=status], [role=alert]"),
    ).toBeNull();
    expect(pair()!.querySelector("[aria-live], [role=status]")).toBeNull();
  });
});

describe("매매 하한 — 날짜 · 시각 고르기", () => {
  it("폼을 열면 하한만 묻는 첫 미리보기를 부른다 — 거래일시 없이(서버의 지금)", () => {
    mount();
    const probe = st.previewArgs.find(
      (a) => a != null && (a as AssetTradeFormValues).tradeDate == null,
    ) as AssetTradeFormValues | undefined;
    expect(probe).toMatchObject({
      assetRowId: 11,
      tradeType: "BUY",
      holdingKey: "가상 종목",
      linked: false,
    });
  });

  it("하한 날보다 이른 날은 막히고 하한 날 · 그 뒤는 된다", () => {
    mount();
    openDate();
    expect(day("2026-12-01")?.getAttribute("aria-disabled")).toBe("true");
    expect(day("2026-12-02")?.getAttribute("aria-disabled")).toBeNull();
    expect(day("2026-12-03")?.getAttribute("aria-disabled")).toBeNull();
  });

  it("내일 이후는 막히고 오늘은 된다 — 매매 일시는 오늘까지만(QA 12-25 결정 6)", () => {
    mount();
    openDate();
    expect(day("2026-12-03")?.getAttribute("aria-disabled")).toBeNull();
    expect(day("2026-12-04")?.getAttribute("aria-disabled")).toBe("true");
    expect(day("2026-12-31")?.getAttribute("aria-disabled")).toBe("true");
  });

  it("하한 날을 고르면 하한보다 이른 시각은 하한 시각으로 오른다", () => {
    vi.setSystemTime(new Date(2026, 11, 3, 10, 0)); // 지금 = 오늘 10:00 — 하한(전날 19:13) 뒤라 그대로
    mount();
    expect(timeText()).toBe("오전 10:00");
    pickDay("2026-12-02");
    expect(timeText()).toBe("오후 7:13");
  });

  it("하한 날의 시각 칸 — 이른 시각은 '완료' 때 하한으로, 같은 시각 · 뒤는 그대로", async () => {
    vi.setSystemTime(new Date(2026, 11, 3, 10, 0));
    mount();
    pickDay("2026-12-02"); // 10:00 → 19:13
    openTime();
    await wheel("hour", "ArrowUp", "6"); // 18:13 — 하한보다 이르다
    done();
    expect(timeText()).toBe("오후 7:13");
    openTime();
    await wheel("minute", "ArrowDown", "14"); // 19:14
    done();
    expect(timeText()).toBe("오후 7:14");
  });

  it("하한이 없으면(기초 보유 · 옛 자산) 막지 않는다", () => {
    st.earliest = null;
    mount();
    openDate();
    expect(day("2026-12-01")?.getAttribute("aria-disabled")).toBeNull();
  });
});

describe("지금 뒤 막기 — 매매 일시는 지금까지만(QA 12-30 1번)", () => {
  it("오늘 시각 칸에서 지금(오후 8:30) 뒤를 고르면 '완료' 때 지금으로 내린다 — 이른 시각은 그대로", async () => {
    mount();
    openTime();
    await wheel("hour", "ArrowDown", "9"); // 21:30 — 지금 뒤
    done();
    expect(timeText()).toBe("오후 8:30");
    openTime();
    await wheel("hour", "ArrowUp", "7"); // 19:30
    done();
    expect(timeText()).toBe("오후 7:30");
  });

  it.each([
    ["시트(1280 미만)", false],
    ["팝오버(1280 이상)", true],
  ])(
    "지금으로 바뀐 채 닫히면 초점이 누른 시각 칸으로 돌아가고 이름은 바뀐 값이다 — %s",
    async (_, wide) => {
      const original = window.matchMedia;
      window.matchMedia = ((query: string) => ({
        ...original(query),
        matches: wide && query.includes("min-width"),
      })) as typeof window.matchMedia;
      try {
        mount();
        act(() => timeButton().focus());
        openTime();
        await wheel("hour", "ArrowDown", "9"); // 21:30 — 지금 뒤
        expect(document.activeElement).not.toBe(timeButton());
        done();
        // jsdom 은 CSS 애니메이션을 돌리지 않는다 — 닫히는 표면의 끝을 직접 알려야 걷히고 초점이 돌아온다
        await act(async () => {
          for (const el of document.querySelectorAll<HTMLElement>(
            "[data-state=closed]",
          )) {
            const e = new Event("animationend", { bubbles: true });
            Object.assign(e, {
              animationName: getComputedStyle(el).animationName,
            });
            el.dispatchEvent(e);
          }
          await new Promise((r) => setTimeout(r, 0));
        });
        await waitUntil(() => document.activeElement === timeButton());
        expect(document.activeElement).toBe(timeButton());
        expect(timeButton().getAttribute("aria-label")).toBe(
          "trade.timeFieldName, 오후 8:30",
        );
      } finally {
        window.matchMedia = original;
      }
    },
  );

  it("지난날에 지금보다 늦은 시각을 둔 채 오늘을 고르면 지금으로 내린다", async () => {
    mount();
    pickDay("2026-12-02");
    openTime();
    await wheel("hour", "ArrowDown", "9"); // 어제 21:30 — 지난날이라 그대로
    done();
    expect(timeText()).toBe("오후 9:30");
    // 닫히는 시각 팝오버가 아직 남아 '완료' 가 둘이다 — 날짜 고르개의 '완료' 를 누른다
    openDate();
    const today = day("2026-12-03")!;
    click(today);
    let host: HTMLElement | null = today.parentElement;
    while (
      host &&
      ![...host.querySelectorAll("button")].some(
        (b) => b.textContent === "done",
      )
    )
      host = host.parentElement;
    click(
      [...host!.querySelectorAll("button")].find(
        (b) => b.textContent === "done",
      )!,
    );
    expect(valueOf(dateButton())).toBe(
      formatDateValue(new Date(2026, 11, 3), new Date()),
    );
    expect(timeText()).toBe("오후 8:30");
  });

  it("저장 직전에 지금을 넘으면(기기 시계가 뒤로 감) 지금으로 바꿔 보낸다", () => {
    mount();
    openTime();
    done(); // 직접 고른 거래일시 = 20:30
    fill();
    vi.setSystemTime(new Date(2026, 11, 3, 20, 25)); // 시계가 5분 뒤로
    click(lastButton("trade.actionBuy"));
    expect(st.mutate).toHaveBeenCalledTimes(1);
    expect(
      (st.mutate.mock.calls[0]![0] as AssetTradeFormValues).tradeDate,
    ).toBe("2026-12-03T20:25:00");
    expect(timeText()).toBe("오후 8:25");
  });

  it("지금 이하면 고른 그대로 보낸다", () => {
    mount();
    openTime();
    done(); // 바꾸지 않고 "완료" 를 눌러도 고른 값이다
    fill();
    vi.setSystemTime(new Date(2026, 11, 3, 20, 50)); // 폼을 연 채 20분 흐름
    click(lastButton("trade.actionBuy"));
    expect(
      (st.mutate.mock.calls[0]![0] as AssetTradeFormValues).tradeDate,
    ).toBe("2026-12-03T20:30:00");
  });
});

describe("AST_046 — 날짜 칸 오류 글", () => {
  it("미리보기가 AST_046 이면 하한 시각을 실은 글을 짝 아래에 — 서버 문구 · 미리보기 실패 띠가 아니다", async () => {
    st.previewError = ast046;
    mount();
    // 입력을 다 채우면 손을 멈춘 뒤(350ms) 거래일시를 실은 미리보기가 간다
    const inputs = [
      ...document.body.querySelectorAll<HTMLInputElement>(
        "[data-slot=text-input-value]",
      ),
    ];
    setInput(inputs[0]!, "3");
    setInput(inputs[1]!, "30000");
    // 정해 둔 400ms 대신 미리보기 답(AST_046)이 칸 오류로 설 때까지
    await waitUntil(() => dateError() === FLOOR_TEXT);
    expect(dateError()).toBe(FLOOR_TEXT);
    expect(document.body.textContent).not.toContain("2026-12-02 19:13");
    expect(document.body.textContent).not.toContain("query.failedNamed");
  });

  it("저장이 AST_046 이면 하한 시각을 실은 글을 짝 아래에 — 서버 문구 · 맨 위 Callout 은 없다", () => {
    st.saveError = ast046;
    mount();
    expect(dateError()).toBe(FLOOR_TEXT);
    expect(document.body.textContent).not.toContain(SERVER_MSG);
    expect(document.querySelector('[role="alert"]')).toBeNull();
  });

  it("하한이 없는데 AST_046 이면 고정 문구 — 서버 문구로 되돌아가지 않는다", () => {
    st.earliest = null;
    st.saveError = ast046;
    mount();
    expect(dateError()).toBe("trade.floorErrorNoTime");
    expect(document.body.textContent).not.toContain(SERVER_MSG);
  });

  it("오류 글은 짝 밖 아래 한 줄 — 날짜 칸 · 시각 칸 어느 안에도 없어 시각 칸이 내려오지 않는다", () => {
    st.saveError = ast046;
    mount();
    const err = document.body.querySelector("[data-slot=trade-date-error]")!;
    const field = pair()!.closest("[data-slot=field]")!;
    expect(field.contains(err)).toBe(false);
    expect(field.nextElementSibling).toBe(err);
    // 칸 꼬리(오류 자리)가 짝 안에 없다 — 있으면 아래 맞춤이 시각 칸을 그만큼 내린다
    expect(field.querySelector("[data-slot=field-footer]")).toBeNull();
    // 두 칸 모두 오류로 그리고, 오류 글을 설명으로 읽는다
    for (const b of [dateButton(), timeButton()]) {
      expect(b.getAttribute("aria-invalid")).toBe("true");
      expect(b.getAttribute("aria-describedby")).toContain(
        err.firstElementChild!.id,
      );
    }
  });

  it("거래일시를 바꾸면 저장 때 받은 AST_046 을 걷는다", () => {
    st.saveError = ast046;
    mount();
    pickDay("2026-12-03");
    expect(st.reset).toHaveBeenCalled();
  });

  it("다른 저장 실패는 종전대로 맨 위 Callout — 날짜 칸 오류 없음", () => {
    st.saveError = { response: { data: { code: "ASSET_012", message: "x" } } };
    mount();
    expect(dateError()).toBeNull();
    expect(document.querySelector('[role="alert"]')?.textContent).toBe(
      "trade.saveInsufficientQty",
    );
  });
});

// 기기 시계가 5분 넘게 빠르면 폼의 "지금" 을 서버가 나중 시각으로 거절한다(AST_047) — 046 과 같은 자리(디자인시스템 판정 2026-12-30)
describe("AST_047 — 지금보다 늦은 매매도 날짜 칸 오류 글", () => {
  const FUTURE_MSG = "아직 오지 않은 날짜의 매매는 적을 수 없어요";
  const ast047 = {
    response: { data: { code: "AST_047", message: FUTURE_MSG } },
  };

  it("미리보기가 AST_047 이면 화면이 쓴 글을 짝 아래에 — 서버 문구 · 미리보기 실패 띠가 아니다", async () => {
    st.previewError = ast047;
    mount();
    const inputs = [
      ...document.body.querySelectorAll<HTMLInputElement>(
        "[data-slot=text-input-value]",
      ),
    ];
    setInput(inputs[0]!, "3");
    setInput(inputs[1]!, "30000");
    await waitUntil(() => dateError() != null);
    expect(dateError()).toBe("trade.futureError");
    expect(document.body.textContent).not.toContain(FUTURE_MSG);
    expect(document.body.textContent).not.toContain("query.failedNamed");
  });

  it("저장이 AST_047 이면 짝 아래에만 — 맨 위 Callout 은 없고 두 칸이 오류 테 · 설명으로 읽는다", () => {
    st.saveError = ast047;
    mount();
    expect(dateError()).toBe("trade.futureError");
    expect(document.querySelector('[role="alert"]')).toBeNull();
    expect(document.body.textContent).not.toContain("trade.saveFailed");
    expect(document.body.textContent).not.toContain(FUTURE_MSG);
    const err = document.body.querySelector("[data-slot=trade-date-error]")!;
    for (const b of [dateButton(), timeButton()]) {
      expect(b.getAttribute("aria-invalid")).toBe("true");
      expect(b.getAttribute("aria-describedby")).toContain(
        err.firstElementChild!.id,
      );
      expect((b as HTMLButtonElement).disabled).toBe(false);
    }
  });

  it("거래일시를 바꾸면 저장 때 받은 AST_047 을 걷는다", () => {
    st.saveError = ast047;
    mount();
    pickDay("2026-12-03");
    expect(st.reset).toHaveBeenCalled();
  });
});

describe("날짜 · 시각 짝 모양(time-picker.md 날짜와 함께)", () => {
  it("짝은 라벨 하나(날짜 칸 위)를 이름으로 한 group — 그 안에 날짜 칸 다음 시각 칸, 시각 칸에 라벨 줄이 따로 없다", () => {
    mount();
    const group = pair()!;
    expect(group.getAttribute("role")).toBe("group");
    // 묶음의 이름 = 보이는 Field 라벨(#336)
    const label = document.getElementById(
      group.getAttribute("aria-labelledby")!,
    );
    expect(label?.textContent).toBe("trade.date");
    expect(label?.closest("[data-slot=field-header]")?.className).not.toBe(
      "sr-only",
    );
    const boxes = group.querySelectorAll(":scope > [data-slot=input-button]");
    expect(boxes).toHaveLength(2);
    expect(boxes[0]!.contains(dateButton())).toBe(true);
    expect(boxes[1]!.contains(timeButton())).toBe(true);
    expect(group.querySelector("[data-slot=field-header]")).toBeNull();
    expect(valueOf(dateButton())).toBe(
      formatDateValue(new Date(2026, 11, 3), new Date()),
    );
  });

  it("넓으면 한 줄 · 좁으면 시각 칸이 다음 줄 — 감싸기 · 아래 맞춤, 날짜 칸은 글 폭 이상으로 늘고 시각 칸은 최소 144", () => {
    mount();
    const cls = (el: Element) => el.className.split(/\s+/);
    expect(cls(pair()!)).toEqual(
      expect.arrayContaining(["flex", "flex-wrap", "items-end"]),
    );
    const [date, time] = pair()!.querySelectorAll(
      ":scope > [data-slot=input-button]",
    );
    expect(cls(date!)).toEqual(expect.arrayContaining(["min-w-max", "flex-1"]));
    expect(cls(time!)).toEqual(
      expect.arrayContaining(["w-max", "min-w-[144px]", "shrink-0"]),
    );
  });
});
