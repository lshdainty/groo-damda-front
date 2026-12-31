// 설정 > 담다 챗봇(④-a)을 상태별로 고정한다. 요청은 api 한 겹만 가짜로 두고 **진짜 훅 + 진짜 QueryClient** 로 돈다 —
// 키가 쿼리 캐시 · 뮤테이션 캐시 · 입력 상태 · 저장소 · 콘솔에 남지 않는 것을 실제 캐시로 봐야 해서다.
// - 쓸 수 없음 · 꺼짐(처음) · 다시 동의 필요 · 켜짐/키 없음 · 켜짐/키 있음
// - 처음 켜기는 알림 한 장 → 동의해야 `{enabled, consent}` · 끄기는 바로 `{enabled:false}`
// - 키 모양 틀림은 보내지 않는다 · 거절은 코드별 글 + 칸을 비운다 · 지우기는 확인창 뒤
// - 하루 상한은 글자로 보낸다 · 범위 밖은 오류 글 + 저장 막힘 · 기본으로
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WriteUnconfirmedError } from "@/shared/api";
import { waitUntil } from "@/shared/lib/wait-until.test-utils";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const KEY = "sk-ant-api03-SECRETSECRETSECRET_0123456789";

type Toast = {
  message: string;
  tone?: string;
  action?: { label: string; onClick: () => void };
};
const state = vi.hoisted(() => ({
  status: null as Record<string, unknown> | null,
  statusError: false,
  settings: [] as Record<string, unknown>[],
  keys: [] as string[],
  keyFail: null as unknown,
  /** 있으면 putKey 가 이 약속이 풀릴 때까지 답하지 않는다 — 시계가 아니라 테스트가 "확인 끝" 을 정한다 */
  keyGate: null as Promise<void> | null,
  keyDeleted: 0,
  settingsFail: null as unknown,
  /** 있으면 설정 저장 · 키 지우기가 이 약속이 풀릴 때까지 답하지 않는다 */
  gate: null as Promise<void> | null,
  deleteFail: null as unknown,
  statusReads: 0,
  toasts: [] as Toast[],
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      o ? `${k}(${Object.values(o).join(",")})` : k,
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@/shared/ds/snackbar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/ds/snackbar")>()),
  useSnackbar: () => ({
    show: (o: Toast) => state.toasts.push(o),
    dismiss: () => {},
  }),
}));
vi.mock("@/shared/config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/config")>()),
  config: { apiBaseUrl: "/api" },
}));
vi.mock("@/features/assistant/api/assistantApi", () => ({
  assistantApi: {
    getStatus: async () => {
      state.statusReads += 1;
      if (state.statusError) throw new Error("x");
      return state.status;
    },
    updateSettings: async (body: Record<string, unknown>) => {
      state.settings.push(body);
      if (state.gate) await state.gate;
      if (state.settingsFail) throw state.settingsFail;
      const s = { ...state.status! };
      if (body.enabled === true) s.enabled = true;
      if (body.enabled === false) s.enabled = false;
      if (body.consent) {
        s.consentAt = "2026-11-30T05:02:00";
        s.consentRequired = false;
      }
      if (typeof body.dailyCostLimit === "string") {
        s.dailyCostLimit = body.dailyCostLimit;
        s.dailyCostCustom = true;
      }
      if (body.resetDailyCostLimit) {
        s.dailyCostLimit = "0.30";
        s.dailyCostCustom = false;
      }
      state.status = s;
      return s;
    },
    putKey: async (apiKey: string) => {
      state.keys.push(apiKey);
      if (state.keyGate) await state.keyGate;
      else await new Promise((r) => setTimeout(r, 30));
      if (state.keyFail) throw state.keyFail;
      state.status = {
        ...state.status!,
        keyRegistered: true,
        keyRegisteredAt: "2026-11-30T05:03:00",
      };
      return state.status;
    },
    deleteKey: async () => {
      state.keyDeleted += 1;
      if (state.gate) await state.gate;
      if (state.deleteFail) throw state.deleteFail;
      state.status = {
        ...state.status!,
        keyRegistered: false,
        keyRegisteredAt: null,
      };
      return state.status;
    },
  },
}));

const { AssistantSection } = await import("./AssistantSection");

const BASE = {
  available: true,
  enabled: false,
  consentAt: null,
  consentRequired: true,
  dailyCostLimit: "0.30",
  dailyCostCustom: false,
  dailyCostMax: "1.00",
  keyRegistered: false,
  keyRegisteredAt: null,
};

let container: HTMLDivElement;
let root: Root;
let qc: QueryClient;

const tick = (ms = 0) =>
  act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  window.matchMedia = ((query: string) => ({
    matches: query.includes("1280px"),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  state.status = { ...BASE };
  state.statusError = false;
  state.settings = [];
  state.keys = [];
  state.keyFail = null;
  state.keyGate = null;
  state.keyDeleted = 0;
  state.settingsFail = null;
  state.gate = null;
  state.deleteFail = null;
  state.statusReads = 0;
  state.toasts = [];
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  document.body.removeAttribute("style");
  await new Promise((r) => setTimeout(r, 50));
});

async function render(status: Record<string, unknown> | null = state.status) {
  state.status = status ? { ...BASE, ...status } : null;
  act(() =>
    root.render(
      <QueryClientProvider client={qc}>
        <AssistantSection mobile={false} />
      </QueryClientProvider>,
    ),
  );
  // 상태를 다 받을 때까지(옛 10ms 고정 대기)
  await until(() => qc.isFetching() === 0);
  expect(qc.isFetching()).toBe(0);
}

/** 조건이 설 때까지 기다린다(상태 기준) — 정해 둔 시간에 기대지 않는다. 넘치면 그대로 두고 뒤의 expect 가 말한다 */
const until = (cond: () => boolean) => waitUntil(cond);

const click = (el: Element) =>
  act(() => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
const text = () => document.body.textContent ?? "";
const buttonNamed = (name: string) =>
  [...document.body.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === name,
  );
const sw = () =>
  document.body.querySelector<HTMLButtonElement>('[role="switch"]');
function type(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  )!.set!;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const keyInput = () =>
  document.body.querySelector<HTMLInputElement>(
    '[role="dialog"] input[type="password"], [role="dialog"] input[autocomplete="off"]',
  );
/** 키 줄(키가 있을 때 — 줄 전체가 버튼) */
const keyRow = () =>
  [...document.body.querySelectorAll("button")].find((b) =>
    b.textContent?.includes("key.label"),
  );
const limitInput = () =>
  document.body.querySelector<HTMLInputElement>('input[inputmode="decimal"]');

describe("상태별 화면", () => {
  it("쓸 수 없음 — 스위치 · 키 줄 없이 '쓸 수 없어요' 한 장", async () => {
    await render({ available: false });
    expect(text()).toContain("error.ASSIST_001");
    expect(sw()).toBeNull();
    expect(text()).not.toContain("key.label");
  });

  it("불러오지 못함 — 실패 한 장 + 다시 시도", async () => {
    state.statusError = true;
    await render();
    expect(text()).toContain("settings.loadError");
    // 제목이 이미 무엇이 안 됐는지 말한다 — 설명은 "잠시 뒤 다시 시도해주세요." 만
    expect(text()).toContain("loadFailedDesc");
    expect(text()).not.toContain("error.unknown");
  });

  it("꺼짐(처음) — 스위치 꺼짐 · 설명은 무엇을 하는지 · 키 없음 · 상한 0.30", async () => {
    await render();
    expect(sw()!.getAttribute("aria-checked")).toBe("false");
    expect(text()).toContain("settings.switchOff");
    expect(text()).toContain("key.none");
    expect(buttonNamed("key.add")).toBeTruthy();
    expect(limitInput()!.value).toBe("0.30");
    expect(text()).toContain("settings.maskNote");
    // 기본값이면 [기본으로] 없음
    expect(buttonNamed("limit.reset")).toBeUndefined();
  });

  it("다시 동의 필요(켜짐 + 낮은 판) — Callout 한 줄 → 같은 알림 → {consent:true} 하나", async () => {
    await render({
      enabled: true,
      consentAt: "2026-11-01T00:00:00",
      consentRequired: true,
    });
    expect(text()).toContain("consent.again");
    click(buttonNamed("consent.review")!);
    await tick();
    expect(text()).toContain("consent.title");
    click(buttonNamed("consent.agreeAgain")!);
    await until(() => state.settings.length > 0);
    expect(state.settings).toEqual([{ consent: true }]);
  });

  it("켜짐 / 키 없음 — 켠 시각 · [키 넣기]", async () => {
    await render({
      enabled: true,
      consentAt: "2026-11-30T05:02:00",
      consentRequired: false,
    });
    expect(sw()!.getAttribute("aria-checked")).toBe("true");
    expect(text()).toContain("settings.consentAt(");
    expect(text()).toContain("key.none");
    expect(buttonNamed("key.add")).toBeTruthy();
  });

  // QA 5차 8 판정 B(list.md "줄의 동작은 들어간 화면에") — 줄 끝에 [바꾸기][지우기] 둘을 두지 않는다. 키가 있으면 줄 전체가
  // 수정 화면을 열고, 바꾸기는 그 화면의 본 일 · 지우기는 바닥 왼쪽 [지우기] → 확인창이다
  it("켜짐 / 키 있음 — '등록됨 · 시각'만, 키의 어떤 글자도 없다 · 줄을 누르면 수정 화면 · [지우기] → 확인창", async () => {
    await render({
      enabled: true,
      consentAt: "2026-11-30T05:02:00",
      consentRequired: false,
      keyRegistered: true,
      keyRegisteredAt: "2026-11-30T05:03:00",
    });
    expect(text()).toContain("key.registered(");
    expect(text()).not.toContain("sk-ant");
    // 줄 끝 글 단추가 없다 — 줄이 버튼이다
    expect(buttonNamed("key.submitReplace")).toBeUndefined();
    expect(buttonNamed("key.delete")).toBeUndefined();
    const row = keyRow()!;
    expect(row).toBeTruthy();
    expect(row.querySelectorAll("button").length).toBe(0);

    click(row);
    await tick();
    expect(text()).toContain("key.replaceTitle");
    expect(keyInput()).toBeTruthy();
    // 바닥 — 왼쪽 [지우기](critical) · 오른쪽 [바꾸기](제목과 같은 동사)
    const del = buttonNamed("key.delete")!;
    expect(del).toBeTruthy();
    const footerButtons = [...del.parentElement!.querySelectorAll("button")];
    expect(footerButtons.indexOf(del)).toBe(0);
    expect(
      footerButtons.some((b) => b.textContent?.trim() === "key.submitReplace"),
    ).toBe(true);
    expect(
      footerButtons.some((b) => b.textContent?.trim() === "key.submitAdd"),
    ).toBe(false);

    // 확인창에서 취소하면 지우지 않고 수정 화면은 그대로
    click(del);
    await tick();
    expect(text()).toContain("key.deleteTitle");
    expect(text()).toContain("key.deleteDesc");
    click(
      [...document.body.querySelectorAll('[role="alertdialog"] button')].find(
        (b) => b.textContent?.trim() === "cancel",
      )!,
    );
    // 부정 대기 — "취소하면 지우지 않는다" 는 설 조건이 없어 잠깐 자고 본다
    await tick(10);
    expect(state.keyDeleted).toBe(0);
    expect(keyInput()).toBeTruthy();

    click(buttonNamed("key.delete")!);
    await tick();
    const confirm = [
      ...document.body.querySelectorAll('[role="alertdialog"] button'),
    ].find((b) => b.textContent?.trim() === "key.delete")!;
    click(confirm);
    await until(() => state.keyDeleted === 1 && text().includes("key.none"));
    expect(state.keyDeleted).toBe(1);
    expect(text()).toContain("key.none");
    // 지운 키의 수정 화면이 남지 않는다
    await until(() => keyInput() == null);
    expect(keyInput()).toBeNull();
    expect(buttonNamed("key.add")).toBeTruthy();
  });

  it("켜짐 / 키 있음 — 수정 화면에서 새 키로 바꾼다(바꾸기 흐름의 검증 · 저장 그대로)", async () => {
    await render({
      enabled: true,
      consentAt: "2026-11-30T05:02:00",
      consentRequired: false,
      keyRegistered: true,
      keyRegisteredAt: "2026-11-30T05:03:00",
    });
    click(keyRow()!);
    await tick();
    type(keyInput()!, "sk-proj-abcdefghijklmn");
    click(
      [...document.body.querySelectorAll("button")]
        .filter((b) => b.textContent?.trim() === "key.submitReplace")
        .pop()!,
    );
    await tick();
    expect(state.keys).toEqual([]);
    expect(text()).toContain("key.invalidFormat");
    type(keyInput()!, KEY);
    click(
      [...document.body.querySelectorAll("button")]
        .filter((b) => b.textContent?.trim() === "key.submitReplace")
        .pop()!,
    );
    await until(() => state.keys.length === 1);
    // 바꾸기의 알림은 "바꿨어요" — 넣기 알림이 아니다
    await until(() => state.toasts.length > 0);
    expect(state.toasts.map((t) => t.message)).toEqual(["key.replaced"]);
    expect(state.keys).toEqual([KEY]);
    expect(state.keyDeleted).toBe(0);
  });
});

describe("켜기 · 끄기", () => {
  it("처음 켜기 — 알림 한 장, 취소하면 아무것도 안 나간다, 동의하면 {enabled, consent}", async () => {
    await render();
    click(sw()!);
    await tick();
    expect(state.settings).toEqual([]);
    expect(text()).toContain("consent.b1");
    expect(text()).toContain("consent.b2($0.30)");
    expect(text()).toContain("consent.b3");
    click(buttonNamed("consent.cancel")!);
    // 부정 대기 — "취소하면 아무것도 안 나간다" 는 설 조건이 없어 잠깐 자고 본다
    await tick(10);
    expect(state.settings).toEqual([]);

    click(sw()!);
    await tick();
    click(buttonNamed("consent.agree")!);
    await until(
      () =>
        state.settings.length > 0 &&
        sw()!.getAttribute("aria-checked") === "true",
    );
    expect(state.settings).toEqual([{ enabled: true, consent: true }]);
    expect(sw()!.getAttribute("aria-checked")).toBe("true");
  });

  it("동의가 지금 판이면 켜기는 바로 {enabled:true}, 끄기는 {enabled:false} + 남는다는 안내", async () => {
    await render({
      consentAt: "2026-11-30T05:02:00",
      consentRequired: false,
    });
    expect(text()).toContain("settings.offNote");
    click(sw()!);
    await until(
      () =>
        state.settings.length === 1 &&
        sw()!.getAttribute("aria-checked") === "true",
    );
    expect(state.settings).toEqual([{ enabled: true }]);
    click(sw()!);
    await until(() => state.settings.length === 2);
    expect(state.settings[1]).toEqual({ enabled: false });
  });

  it("서버가 ASSIST_004(동의 필요)로 거절하면 알림을 띄운다", async () => {
    await render({
      consentAt: "2026-11-30T05:02:00",
      consentRequired: false,
    });
    state.settingsFail = { response: { data: { code: "ASSIST_004" } } };
    click(sw()!);
    await until(() => text().includes("consent.title"));
    expect(text()).toContain("consent.title");
  });
});

describe("키 넣기", () => {
  const openKey = async () => {
    click(buttonNamed("key.add")!);
    await tick();
  };
  const submit = () =>
    click(
      [...document.body.querySelectorAll("button")]
        .filter((b) => b.textContent?.trim() === "key.submitAdd")
        .pop()!,
    );

  it("키 없음 — 제목 · 제출 단추가 같은 동사(넣기)", async () => {
    await render();
    await openKey();
    expect(text()).toContain("key.dialogTitle");
    expect(text()).not.toContain("key.replaceTitle");
    const labels = [...document.body.querySelectorAll("button")].map((b) =>
      b.textContent?.trim(),
    );
    expect(labels).toContain("key.submitAdd");
    expect(labels).not.toContain("key.submitReplace");
  });

  it("모양이 틀리면 보내지 않는다 — 앞머리 · 길이 글이 따로, 친 값은 남긴다", async () => {
    await render();
    await openKey();
    type(keyInput()!, "sk-proj-abcdefghijklmn");
    submit();
    await tick();
    expect(state.keys).toEqual([]);
    expect(text()).toContain("key.invalidFormat");
    expect(keyInput()!.value).toBe("sk-proj-abcdefghijklmn");
    type(keyInput()!, "sk-ant-abc");
    submit();
    await tick();
    expect(state.keys).toEqual([]);
    expect(text()).toContain("key.invalidLength");
  });

  it("키 거절(ASSIST_006) — 코드별 글, 보낸 칸은 비운다 · 확인 못 함(ASSIST_007)도 제 글", async () => {
    await render();
    await openKey();
    state.keyFail = { response: { data: { code: "ASSIST_006" } } };
    type(keyInput()!, KEY);
    submit();
    await until(() => text().includes("error.ASSIST_006"));
    expect(state.keys).toEqual([KEY]);
    expect(text()).toContain("error.ASSIST_006");
    expect(keyInput()!.value).toBe("");

    state.keyFail = { response: { data: { code: "ASSIST_007" } } };
    type(keyInput()!, KEY);
    submit();
    await until(() => text().includes("error.ASSIST_007"));
    expect(text()).toContain("error.ASSIST_007");
  });

  it("등록 중 표시 — 백엔드가 확인하는 동안 '확인하는 중'", async () => {
    // 답을 붙잡아 둔다 — 고정 30ms 답에 기대면 느린 CI 에서 확인 전에 답이 와 버린다
    let release!: () => void;
    state.keyGate = new Promise<void>((r) => {
      release = r;
    });
    await render();
    await openKey();
    type(keyInput()!, KEY);
    submit();
    await tick();
    expect(state.keys).toEqual([KEY]);
    expect(text()).toContain("key.checking");
    // 부정 대기 — 답을 붙잡아 둔 동안 "시간이 지나도 그대로" 는 설 조건이 없어 잠깐 자고 본다
    await tick(60);
    // 답이 오기 전에는 시간이 지나도 계속 확인하는 중이다
    expect(text()).toContain("key.checking");
    expect(text()).not.toContain("key.registered(");
    release();
    await until(() => text().includes("key.registered("));
    expect(text()).not.toContain("key.checking");
    expect(text()).toContain("key.registered(");
  });

  it("키가 남지 않는다 — 쿼리 캐시 · 뮤테이션 캐시 · 입력 · 저장소 · 콘솔 어디에도", async () => {
    const logs: unknown[] = [];
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (m) =>
        vi.spyOn(console, m).mockImplementation((...a) => {
          logs.push(a);
        }),
    );
    await render();
    await openKey();
    type(keyInput()!, `  ${KEY}  `);
    submit();
    await until(() => state.toasts.some((t) => t.message === "key.added"));
    // 앞뒤 공백을 지워 보냈다
    expect(state.keys).toEqual([KEY]);
    expect(state.toasts.map((t) => t.message)).toContain("key.added");

    const dump = JSON.stringify({
      queries: qc
        .getQueryCache()
        .getAll()
        .map((q) => ({ key: q.queryKey, state: q.state })),
      mutations: qc
        .getMutationCache()
        .getAll()
        .map((m) => ({ vars: m.state.variables, ctx: m.state.context })),
    });
    expect(dump).not.toContain("sk-ant");
    expect(dump).toContain("keyRegistered");
    for (const i of document.body.querySelectorAll("input"))
      expect(i.value).not.toContain("sk-ant");
    expect(document.body.innerHTML).not.toContain("sk-ant-api03");
    const stores = JSON.stringify({ ...localStorage, ...sessionStorage });
    expect(stores).not.toContain("sk-ant");
    expect(JSON.stringify(logs.map(String))).not.toContain("sk-ant");
    spies.forEach((s) => s.mockRestore());
  });

  it("닫으면 쓰던 값을 버린다 — 다시 열면 빈 칸", async () => {
    await render();
    await openKey();
    type(keyInput()!, KEY);
    click(buttonNamed("common.cancel") ?? buttonNamed("cancel")!);
    // 닫혀 칸이 내려간 뒤에 다시 연다 — 안 그러면 닫히는 중인 옛 칸을 볼 수 있다
    await until(() => keyInput() == null);
    expect(keyInput()).toBeNull();
    await openKey();
    expect(keyInput()!.value).toBe("");
    expect(state.keys).toEqual([]);
  });
});

describe("하루 요금 상한", () => {
  it("범위 밖은 오류 글 + [저장] 막힘, 맞는 값은 글자로 보낸다('1.' → '1.00')", async () => {
    await render();
    const save = () => buttonNamed("limit.save")!;
    expect(save().disabled).toBe(true);
    type(limitInput()!, "1.50");
    expect(text()).toContain("limit.outOfRange($0.01,$1.00)");
    expect(save().disabled).toBe(true);
    type(limitInput()!, "0.001");
    expect(text()).toContain("limit.badFormat");
    type(limitInput()!, "1.");
    expect(save().disabled).toBe(false);
    click(save());
    await until(
      () => state.settings.length === 1 && limitInput()!.value === "1.00",
    );
    expect(state.settings).toEqual([{ dailyCostLimit: "1.00" }]);
    expect(limitInput()!.value).toBe("1.00");
    // 직접 정한 값이면 [기본으로]
    click(buttonNamed("limit.reset")!);
    await until(
      () => state.settings.length === 2 && limitInput()!.value === "0.30",
    );
    expect(state.settings[1]).toEqual({ resetDailyCostLimit: true });
    expect(limitInput()!.value).toBe("0.30");
  });

  it("범위 밖을 서버가 거절(ASSIST_008)하면 그 글", async () => {
    await render();
    state.settingsFail = { response: { data: { code: "ASSIST_008" } } };
    type(limitInput()!, "0.50");
    click(buttonNamed("limit.save")!);
    await until(() =>
      state.toasts.some((t) => t.message === "error.ASSIST_008($0.01,$1.00)"),
    );
    expect(state.toasts.map((t) => t.message)).toContain(
      "error.ASSIST_008($0.01,$1.00)",
    );
  });
});

describe("바꾸다 실패하면 무엇이 안 됐는지 말한다", () => {
  const ON = {
    enabled: true,
    consentAt: "2026-11-30T05:02:00",
    consentRequired: false,
  };
  const lastNamed = (name: string) =>
    [...document.body.querySelectorAll("button")]
      .filter((b) => b.textContent?.trim() === name)
      .pop()!;
  const typeKey = async (submit: string) => {
    type(keyInput()!, KEY);
    click(lastNamed(submit));
    await tick();
  };
  const cases: [
    name: string,
    status: Record<string, unknown>,
    act: () => Promise<void> | void,
    key: string,
  ][] = [
    ["켜기", { ...ON, enabled: false }, () => click(sw()!), "failRetry.turnOn"],
    [
      "동의하고 켜기",
      {},
      async () => {
        click(sw()!);
        await tick();
        click(buttonNamed("consent.agree")!);
      },
      "failRetry.turnOn",
    ],
    ["끄기", ON, () => click(sw()!), "failRetry.turnOff"],
    [
      "다시 동의",
      { ...ON, consentRequired: true },
      async () => {
        click(buttonNamed("consent.review")!);
        await tick();
        click(buttonNamed("consent.agreeAgain")!);
      },
      "fail.consent",
    ],
    [
      "상한 저장",
      ON,
      () => {
        type(limitInput()!, "0.50");
        click(buttonNamed("limit.save")!);
      },
      "fail.limit",
    ],
    [
      "상한 기본으로",
      { ...ON, dailyCostLimit: "0.50", dailyCostCustom: true },
      () => click(buttonNamed("limit.reset")!),
      "fail.limit",
    ],
    [
      "키 넣기",
      ON,
      async () => {
        click(buttonNamed("key.add")!);
        await tick();
        await typeKey("key.submitAdd");
      },
      "fail.keyAdd",
    ],
    [
      "키 바꾸기",
      { ...ON, keyRegistered: true },
      async () => {
        click(keyRow()!);
        await tick();
        await typeKey("key.submitReplace");
      },
      "fail.keyReplace",
    ],
    [
      "키 지우기",
      { ...ON, keyRegistered: true },
      async () => {
        click(keyRow()!);
        await tick();
        click(buttonNamed("key.delete")!);
        await tick();
        click(
          [
            ...document.body.querySelectorAll('[role="alertdialog"] button'),
          ].find((b) => b.textContent?.trim() === "key.delete")!,
        );
      },
      "fail.keyDelete",
    ],
  ];
  const failWith = (error: unknown) => {
    state.settingsFail = error;
    state.keyFail = error;
    state.deleteFail = error;
  };
  /** 요청을 붙잡아 둔 채 화면을 떠난 뒤 실패로 답한다 */
  const failAfterLeaving = async (act_: () => Promise<void> | void) => {
    let release!: () => void;
    state.gate = new Promise((r) => (release = r));
    state.keyGate = state.gate;
    await act_();
    await until(
      () => state.settings.length + state.keys.length + state.keyDeleted === 1,
    );
    act(() => root.render(<div />));
    await act(async () => release());
    await until(() => state.toasts.length > 0);
    await tick(20);
  };

  it.each(cases)("%s — 까닭을 모르는 실패", async (_n, status, act_, key) => {
    await render(status);
    failWith({ response: { status: 500, data: { code: "COMMON_500" } } });
    await act_();
    await until(() => state.toasts.length > 0 || text().includes("fail."));
    // [다시 시도] 는 켜기 · 끄기에만
    expect(state.toasts.some((t) => t.action != null)).toBe(
      key.startsWith("failRetry."),
    );
    expect([...state.toasts.map((t) => t.message), text()].join()).toContain(
      key,
    );
    expect(text()).not.toContain("error.unknown");
  });

  it.each(cases)(
    "%s — 화면을 떠난 뒤에는 까닭과 상관없이 무엇이 안 됐는지, [다시 시도] 없이",
    async (_n, status, act_, key) => {
      for (const error of [
        { response: { status: 400, data: { code: "ASSIST_004" } } },
        { request: {}, response: undefined },
      ]) {
        state.toasts = [];
        state.settings = [];
        state.keys = [];
        state.keyDeleted = 0;
        await render(status);
        failWith(error);
        await failAfterLeaving(act_);
        expect(state.toasts).toEqual([
          { message: key.replace("failRetry", "fail"), tone: "critical" },
        ]);
      }
    },
  );

  it.each(cases)(
    "%s — 응답 없이 끊기면 됐는지 모른다고 말하고 상태를 다시 받는다, [다시 시도] 없이",
    async (_n, status, act_) => {
      await render(status);
      failWith(new WriteUnconfirmedError(0));
      const reads = state.statusReads;
      await act_();
      const said = () => [...state.toasts.map((t) => t.message), text()].join();
      await until(() => said().includes("error.unconfirmed"));
      expect(said()).toContain("error.unconfirmed");
      expect(said()).not.toMatch(/fail(Retry)?\./);
      expect(state.toasts.every((t) => t.action == null)).toBe(true);
      await until(() => state.statusReads > reads);
      expect(state.statusReads).toBeGreaterThan(reads);
    },
  );

  it("떠난 뒤 됐는지 모르면 실패로 말하지 않는다", async () => {
    await render(ON);
    failWith(new WriteUnconfirmedError(0));
    await failAfterLeaving(() => click(sw()!));
    expect(state.toasts).toEqual([
      { message: "error.unconfirmed", tone: "critical" },
    ]);
  });

  it("화면에 있으면 연결 없음과 서버가 준 까닭은 그대로다", async () => {
    await render(ON);
    for (const error of [
      { request: {}, response: undefined },
      { response: { status: 403, data: { code: "ASSIST_002" } } },
    ]) {
      failWith(error);
      type(limitInput()!, "0.50");
      click(buttonNamed("limit.save")!);
      await tick(20);
    }
    for (const error of [
      { request: {}, response: undefined },
      { response: { status: 403, data: { code: "ASSIST_002" } } },
    ]) {
      failWith(error);
      click(sw()!);
      await tick(20);
    }
    expect(state.toasts.map((t) => [t.message, t.action?.label])).toEqual([
      ["error.network", undefined],
      ["error.ASSIST_002", undefined],
      // 켜기 · 끄기는 [다시 시도] 가 붙어 한 문장이다
      ["failRetry.network", "retry"],
      ["error.ASSIST_002", "retry"],
    ]);
  });

  describe("켜기 · 끄기의 [다시 시도]", () => {
    const again = () => act(() => state.toasts.slice(-1)[0]!.action!.onClick());
    const failedOnce = async (
      status: Record<string, unknown>,
      act_: () => Promise<void> | void,
    ) => {
      await render(status);
      failWith({ response: { status: 500, data: {} } });
      await act_();
      await until(() => state.toasts.length === 1);
    };

    it("누르면 같은 요청을 다시 보내고 되면 됐다고 말한다", async () => {
      await failedOnce(ON, () => click(sw()!));
      expect(sw()!.getAttribute("aria-checked")).toBe("true");
      failWith(null);
      again();
      await until(() => sw()!.getAttribute("aria-checked") === "false");
      expect(state.settings).toEqual([{ enabled: false }, { enabled: false }]);
      expect(state.toasts.slice(-1)[0]!.message).toBe("settings.turnedOff");
    });

    it("동의하고 켜다 실패하면 알림을 닫고, 다시 시도는 동의까지 다시 보낸다", async () => {
      await failedOnce({}, async () => {
        click(sw()!);
        await tick();
        click(buttonNamed("consent.agree")!);
      });
      await until(() => !text().includes("consent.b1"));
      expect(text()).not.toContain("consent.b1");
      failWith(null);
      again();
      await until(() => sw()!.getAttribute("aria-checked") === "true");
      expect(state.settings.slice(-1)[0]).toEqual({
        enabled: true,
        consent: true,
      });
    });

    it("그사이 동의의 판이 바뀌었으면 켜지 않고 알림을 다시 띄운다", async () => {
      await failedOnce({ ...ON, enabled: false }, () => click(sw()!));
      failWith({ response: { status: 400, data: { code: "ASSIST_004" } } });
      again();
      await until(() => text().includes("consent.b1"));
      expect(text()).toContain("consent.b1");
      expect(state.toasts).toHaveLength(1);
    });

    it("그사이 화면을 떠났고 또 실패하면 [다시 시도] 없이 말한다", async () => {
      await failedOnce(ON, () => click(sw()!));
      act(() => root.render(<div />));
      again();
      await until(() => state.toasts.length === 2);
      expect(state.toasts[1]).toEqual({
        message: "fail.turnOff",
        tone: "critical",
      });
    });
  });
});
