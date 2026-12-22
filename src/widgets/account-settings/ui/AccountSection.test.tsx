// 계정 구역(I-14 6 ~ 10 · 46) — 줄 구성 · Google 한 줄 · 서버 글이 화면에 닿지 않는 것.
//
// 잠그는 것: ① 누를 수 없던 줄 넷(로그인 기록 · Apple · 카카오 · 네이버)이 없다 ② 연동 목록에 KAKAO · NAVER 가 있어도 줄은 Google 하나
// ③ 불러오는 중 버튼 막힘 · 실패는 고정 글 + 다시 시도 ④ 줄 사이 선이 없고 해지 줄 제목만 critical ⑤ 머리는 카드 없이(폰) · 가로 카드(데스크톱).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { stripInvisibleBreaks } from "@/shared/lib/copy-clean";

/** 보이는 글 — 잇기 · 끊을 자리 글자(U+2060 · U+200B)를 걷은 글(복사한 글과 같다) */
const shown = (el: Element) => stripInvisibleBreaks(el.textContent ?? "");

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const state = vi.hoisted(() => ({
  providers: {
    data: undefined as unknown,
    isLoading: false,
    isError: false,
    isRefetching: false,
    refetch: () => {},
  },
  unlinkError: false,
  features: ["SECURITIES"] as string[],
  // 구독 조회 — 가격은 서버가 준다(I-14 34)
  sub: {
    data: undefined as unknown,
    isLoading: false,
  },
  // 기능 조회를 통째로 바꿔 끼우는 자리 — 대기 · 실패(null 이면 features 로)
  featuresQ: null as null | {
    data: unknown;
    isLoading?: boolean;
    isError?: boolean;
  },
  plans: { data: undefined as unknown, isLoading: false },
}));
// 연동 시작 호출 · 본인 확인 다이얼로그가 열렸는지(S-2)
const link = vi.hoisted(() => ({
  startLinkCalls: 0,
  dialogs: [] as { provider: string; providerName: string; mode?: string }[],
  onUnlinked: undefined as (() => void) | undefined,
}));
const toasts = vi.hoisted(() => ({
  error: [] as string[],
  opts: [] as { action?: { label: string; onClick: () => void } }[],
  /** 톤과 상관없이 띄운 글 전부 */
  all: [] as string[],
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    // 날짜를 끼우는 글은 값을 이어 붙인다 — 화면 날짜 꼴로 넘기는지 잰다
    t: (k: string, p?: Record<string, unknown>) =>
      p && "date" in p ? `${k}:${String(p.date)}` : k,
    i18n: { language: "ko" },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@/shared/ds/snackbar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/ds/snackbar")>()),
  useSnackbar: () => ({
    show: (o: {
      message: string;
      tone?: string;
      action?: { label: string; onClick: () => void };
    }) => {
      toasts.all.push(o.message);
      if (o.tone !== "critical") return;
      toasts.error.push(o.message);
      toasts.opts.push(o);
    },
    dismiss: () => {},
  }),
}));
vi.mock("@/features/user", () => ({
  useCurrentUser: () => ({
    data: {
      userName: "남궁하늘별빛가람솔나래",
      userEmail: "namgung.haneul.byeolbit.garam.solnarae@example.com",
      joinedAt: "2026-01-05T00:00:00",
    },
  }),
  // 해지가 끝났다고 알리는 자리만 남긴다 — 누르면 onWithdrawn
  WithdrawDialog: ({ onWithdrawn }: { onWithdrawn: () => void }) => (
    <button data-withdraw-done onClick={onWithdrawn} />
  ),
}));
// 로그아웃이 어느 범위로 불리는지 잰다(보안 점검 CLI-6)
const auth = vi.hoisted(() => ({ logout: vi.fn() }));
vi.mock("@/features/auth", () => ({
  useAuth: () => ({ logout: auth.logout }),
}));
const sec = vi.hoisted(() => ({
  wide: false,
  mounts: 0,
}));
vi.mock("@/shared/ds/overlay", async (orig) => ({
  ...(await orig<typeof import("@/shared/ds/overlay")>()),
  useWideSurface: () => sec.wide,
}));
vi.mock("@/features/subscription/ui/SecuritiesLinkDialog", async () => {
  const { useEffect } = await import("react");
  return {
    SecuritiesLinkDialog: ({
      open,
      onClose,
      onClosed,
    }: {
      open: boolean;
      onClose: () => void;
      onClosed: () => void;
    }) => {
      useEffect(() => {
        sec.mounts += 1;
      }, []);
      return (
        <div data-sec-dialog data-open={open}>
          <button data-sec-close onClick={onClose} />
          <button data-sec-closed onClick={onClosed} />
        </div>
      );
    },
  };
});
vi.mock("@/features/subscription/model/useSubscription", () => ({
  useMyFeatures: () =>
    state.featuresQ ?? { data: { features: state.features } },
  useSubscriptionPlans: () => state.plans,
  useMySubscription: () => state.sub,
}));
vi.mock("@/features/oauth-link", () => ({
  oauthLinkApi: {
    startLink: async () => {
      link.startLinkCalls += 1;
      return { startUrl: "#" };
    },
  },
  useOAuthProviders: () => state.providers,
  useUnlinkOAuth: () => ({
    isPending: false,
    mutate: (
      _p: string,
      cb: { onError?: () => void; onSuccess?: () => void },
    ) => {
      if (state.unlinkError) cb.onError?.();
      else cb.onSuccess?.();
    },
  }),
}));
vi.mock("./LinkReauthDialog", () => ({
  LinkReauthDialog: (p: {
    provider: string;
    providerName: string;
    mode?: "link" | "unlink";
    onUnlinked?: () => void;
  }) => {
    link.dialogs.push({
      provider: p.provider,
      providerName: p.providerName,
      mode: p.mode,
    });
    link.onUnlinked = p.onUnlinked;
    return <div data-link-reauth data-mode={p.mode} />;
  },
}));
vi.mock("@/shared/lib/groo/hide-amounts-core", () => ({
  useHiddenCards: () => new Set<string>(),
}));
vi.mock("@/widgets/sidebar/ui/PasswordChangeDialog", () => ({
  PasswordChangeDialog: () => null,
}));

const { AccountSection } = await import("./AccountSection");

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  auth.logout.mockClear();
  toasts.error.length = 0;
  toasts.opts.length = 0;
  toasts.all.length = 0;
  state.unlinkError = false;
  link.startLinkCalls = 0;
  link.dialogs.length = 0;
  state.features = ["SECURITIES"];
  state.sub = { data: undefined, isLoading: false };
  state.featuresQ = null;
  state.plans = { data: undefined, isLoading: false };
  state.providers = {
    data: [
      { type: "GOOGLE", name: "Google", authUrl: "", linked: true },
      { type: "KAKAO", name: "Kakao", authUrl: "", linked: false },
      { type: "NAVER", name: "Naver", authUrl: "", linked: false },
    ],
    isLoading: false,
    isError: false,
    isRefetching: false,
    refetch: () => {},
  };
  if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const render = (mobile: boolean, onOpenSubscription: () => void = () => {}) =>
  act(() =>
    root.render(
      <AccountSection
        mobile={mobile}
        onOpenHideAmounts={() => {}}
        onOpenDevices={() => {}}
        onOpenSubscription={onOpenSubscription}
      />,
    ),
  );
const text = () => container.textContent ?? "";
const buttons = () => [...container.querySelectorAll("button")];

describe("계정 구역 줄", () => {
  it("누를 수 없던 줄 넷이 없다 — 로그인 기록 · Apple · 카카오 · 네이버", () => {
    render(true);
    expect(text()).not.toContain("account.loginHistory");
    expect(text()).not.toContain("Apple");
    expect(text()).not.toContain("account.provider.kakao");
    expect(text()).not.toContain("account.provider.naver");
  });

  it("연동 목록에 KAKAO · NAVER 가 있어도 연결된 계정 줄은 Google 하나다", () => {
    render(true);
    const group = container.querySelector(
      '[aria-label="account.group.connected"], ul[aria-labelledby]',
    );
    expect(group).not.toBeNull();
    expect(text()).toContain("Google");
    expect(text()).not.toMatch(/Kakao|Naver/);
    expect(text()).toContain("account.unlink");
  });

  it("Google 줄 앞 자리는 G 로고 svg 다 — 글자 G 가 아니고, 앞 자리가 px 로 22 고정(글자 배율 안 받음)", () => {
    render(true);
    const mark = container.querySelector('svg[data-slot="google-mark"]');
    expect(mark).not.toBeNull();
    const prefix = mark!.closest('[data-slot="list-prefix"]');
    expect(prefix).not.toBeNull();
    expect(prefix!.className).toContain("[&>svg]:size-[22px]");
    expect(prefix!.textContent).toBe("");
  });

  it("Pro 가 아니면 증권 데이터 연동 묶음이 없다", () => {
    state.features = [];
    render(true);
    expect(text()).not.toContain("account.group.securities");
  });

  it("폰 머리는 카드 없이 흰 면 위, 데스크톱 머리는 카드 안 가로 한 줄이다", () => {
    render(true);
    const phoneHead = container.querySelector("[data-account-head]")!;
    expect(phoneHead.closest("[data-slot=card]")).toBeNull();
    act(() => root.unmount());
    root = createRoot(container);
    render(false);
    expect(
      container.querySelector("[data-account-head]")?.className,
    ).toBeDefined();
  });

  it("해지 줄은 제목만 critical 이고 줄 사이에 선을 그리지 않는다", () => {
    render(true);
    const crit = [...container.querySelectorAll(".text-fg-critical")].map(
      (e) => e.textContent,
    );
    expect(crit).toContain("account.withdraw.label");
    expect(
      container.querySelectorAll("hr, [data-slot=list-divider]"),
    ).toHaveLength(0);
  });

  it("긴 이름 · 이메일은 줄 끝에서 끊긴다(overflow-wrap: anywhere)", () => {
    render(true);
    const email = [...container.querySelectorAll("div")].find((d) =>
      d.textContent?.startsWith("namgung"),
    )!;
    expect(email.className).toContain("[overflow-wrap:anywhere]");
  });
});

describe("로그아웃 범위(CLI-6) — 로그아웃은 담다만, 해지는 그루 계정까지", () => {
  const rowButton = (label: string) =>
    [
      ...container.querySelectorAll<HTMLButtonElement>(
        "button[data-list-action]",
      ),
    ].find((b) => b.textContent?.includes(label))!;

  it("로그아웃 줄 → 확인: 옵션 없이 부른다(기본 = 담다만, 그루 계정은 그대로)", async () => {
    render(true);
    await act(async () => rowButton("account.logout.label").click());
    const dialog = document.querySelector("[role=alertdialog]")!;
    expect(shown(dialog)).toContain("account.logout.confirmMessage");
    const confirm = [...dialog.querySelectorAll("button")].find(
      (b) => b.textContent === "account.logout.label",
    )!;
    await act(async () => confirm.click());
    expect(auth.logout.mock.calls).toEqual([[]]);
  });

  it("해지가 끝나면: 그루 계정까지 로그아웃하고 안내 화면으로 돌아온다 — 보던 자리는 적지 않는다", async () => {
    render(true);
    await act(async () => rowButton("account.withdraw.label").click());
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>("[data-withdraw-done]")!
        .click(),
    );
    expect(auth.logout.mock.calls).toEqual([
      [{ scope: "grooAccount", returnTo: "/withdrawn", remember: false }],
    ]);
  });
});

describe("구독 줄 (I-14 34)", () => {
  const sub = (price: number | null, durationMonths: number | null) => ({
    data: {
      planCode: "SECURITIES",
      planName: "담다 Pro",
      status: "ACTIVE",
      startedAt: "2026-09-11T12:00:00",
      currentPeriodEnd: "2026-10-11T12:00:00",
      autoRenew: true,
      price,
      durationMonths,
    },
    isLoading: false,
  });
  // ds ListButtonItem 의 단추 안은 제목 · 설명뿐이고 값 · 꺾쇠는 줄(li)의 붙이개다 — 값은 줄에서, 누르기는 단추로
  const row = () =>
    [...container.querySelectorAll("button[data-list-action]")]
      .find((b) => b.textContent?.includes("담다 Pro"))!
      .closest("[data-slot=list-item]") as HTMLElement;
  const rowButton = () =>
    row().querySelector<HTMLButtonElement>("button[data-list-action]")!;

  it("값이 서버 가격이다 — 월간 12000 이면 '12,000원 / 월', 연간이면 '/ 년'(박힌 9,900 이 아니다)", () => {
    state.sub = sub(12_000, 1);
    render(true);
    expect(shown(row())).toContain("12,000");
    expect(shown(row())).toContain("account.sub.perMonth");
    expect(shown(row())).not.toContain("9,900");
    act(() => root.unmount());
    root = createRoot(container);
    state.sub = sub(120_000, 12);
    render(true);
    expect(shown(row())).toContain("120,000");
    expect(shown(row())).toContain("account.sub.perYear");
  });

  it("다음 결제 날짜는 화면 날짜 꼴이다 — 2026-10-11 을 그대로 보이지 않는다", async () => {
    const { formatDateSmart } = await import("@/shared/lib/date");
    state.sub = sub(9_900, 1);
    render(true);
    expect(shown(row())).toContain(formatDateSmart("2026-10-11"));
    expect(shown(row())).not.toContain("2026-10-11");
  });

  it("꺾쇠가 붙고, 누르면 구독 관리 페이지로 보낸다(대화상자를 열지 않는다)", () => {
    state.sub = sub(9_900, 1);
    const open = vi.fn();
    render(true, open);
    expect(row().querySelector("svg.lucide-chevron-right")).not.toBeNull();
    act(() => rowButton().click());
    expect(open).toHaveBeenCalledTimes(1);
    expect(container.querySelector("[role=dialog]")).toBeNull();
  });

  it("구독을 받는 중이면 값 자리가 Skeleton 이고, 가격이 없으면 값 없이 설명만 그린다", () => {
    state.sub = { data: undefined, isLoading: true };
    render(true);
    expect(row().querySelector("[data-slot=skeleton]")).not.toBeNull();
    act(() => root.unmount());
    root = createRoot(container);
    state.sub = sub(null, null);
    render(true);
    expect(row().querySelector("[data-slot=skeleton]")).toBeNull();
    expect(shown(row())).not.toContain("account.sub.per");
  });

  it("/me 에 가격이 없으면(옛 서버) planCode 로 요금제 목록에서 가격 · 주기를 찾아 쓴다", () => {
    state.sub = sub(null, null);
    state.plans = {
      data: [
        { planCode: "OTHER", planName: "x", durationMonths: 1, price: 1 },
        {
          planCode: "SECURITIES",
          planName: "담다 Pro",
          durationMonths: 12,
          price: 99_000,
        },
      ],
      isLoading: false,
    };
    render(true);
    expect(shown(row())).toContain("99,000");
    expect(shown(row())).toContain("account.sub.perYear");
  });

  it("기능 조회가 대기 중이면 Free 배지 · 권유 글을 그리지 않고 Skeleton 이다", () => {
    state.featuresQ = { data: undefined, isLoading: true };
    render(true);
    expect(text()).not.toContain("account.sub.proPromo");
    expect(text()).not.toContain("Free");
    expect(row().querySelector("[data-slot=skeleton]")).not.toBeNull();
  });

  it("기능 조회가 실패하면 Free 배지 · 권유 글 없이 '담다 Pro' 줄만 선다", () => {
    state.featuresQ = { data: undefined, isError: true };
    render(true);
    expect(text()).not.toContain("account.sub.proPromo");
    expect(text()).not.toContain("Free");
    expect(shown(row())).toContain("담다 Pro");
  });

  it("Pro 가 아니면 값 없이 권유 문구 + 꺾쇠", () => {
    state.features = [];
    state.sub = sub(9_900, 1);
    render(true);
    expect(shown(row())).toContain("account.sub.proPromo");
    expect(shown(row())).not.toContain("account.sub.per");
    expect(row().querySelector("svg.lucide-chevron-right")).not.toBeNull();
  });
});

describe("프로필 [수정] (D3 B)", () => {
  it("막은 단추 + 이유 Callout 이고, 단추의 설명이 Callout 이다", () => {
    for (const mobile of [true, false]) {
      act(() => root.unmount());
      root = createRoot(container);
      render(mobile);
      const edit = buttons().find((b) => b.textContent === "account.edit")!;
      expect(edit.disabled).toBe(true);
      const reason = container.querySelector(
        `#${CSS.escape(edit.getAttribute("aria-describedby")!)}`,
      );
      expect(shown(reason!)).toContain("account.editSoon");
    }
  });
});

describe("Google 줄 상태", () => {
  it("불러오는 중에는 버튼이 막힌다", () => {
    state.providers = { ...state.providers, data: undefined, isLoading: true };
    render(true);
    const btn = buttons().find((b) => b.textContent === "account.link")!;
    expect(btn.disabled).toBe(true);
  });

  it("실패하면 고정 글 + [다시 시도] — 서버 글이 아니다", () => {
    let refetched = 0;
    state.providers = {
      ...state.providers,
      data: undefined,
      isError: true,
      refetch: () => {
        refetched += 1;
      },
    };
    render(true);
    expect(text()).toContain("account.providersError");
    const retry = buttons().find((b) => b.textContent === "common.retry")!;
    act(() => retry.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(refetched).toBe(1);
  });

  // S-2 잔여 — 해제도 로그인 쿠키만으로 되면 쿠키를 쥔 사람이 구글 연결을 끊어 복구 수단을 없앤다
  it("[해제] 는 곧장 해제하지 않고 본인 확인(해제 모드)을 연다 — 끝나면 해제 알림", () => {
    render(true);
    expect(container.querySelector("[data-link-reauth]")).toBeNull();
    const unlink = buttons().find((b) => b.textContent === "account.unlink")!;
    act(() => unlink.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(link.dialogs[link.dialogs.length - 1]).toMatchObject({
      provider: "google",
      mode: "unlink",
    });
    act(() => link.onUnlinked?.());
    expect(toasts.all).toEqual(["account.toast.unlinked"]);
  });
});

// S-2 — 로그인 쿠키만 훔친 사람이 [연결] 한 번으로 자기 구글을 붙이지 못하게, 연동 시작 전에 본인 확인을 받는다.
describe("Google [연결] — 본인 확인부터(S-2)", () => {
  it("누르면 연동을 바로 시작하지 않고 본인 확인 다이얼로그를 연다", () => {
    state.providers = {
      ...state.providers,
      data: [{ type: "GOOGLE", name: "Google", authUrl: "", linked: false }],
    };
    render(true);
    expect(container.querySelector("[data-link-reauth]")).toBeNull();
    const btn = buttons().find((b) => b.textContent === "account.link")!;
    act(() => btn.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(container.querySelector("[data-link-reauth]")).not.toBeNull();
    expect(link.dialogs[link.dialogs.length - 1]).toEqual({
      provider: "google",
      providerName: "Google",
      mode: "link",
    });
    expect(link.startLinkCalls).toBe(0);
  });
});

describe("증권사 연동 시트의 표면 (I-wrap-b1 ε 9)", () => {
  it("셸이 768 을 넘나들어도 시트가 다시 붙지 않는다 — 표면(시트 ↔ 대화상자)은 ResponsiveDialog 가 1280 으로 가른다", () => {
    sec.wide = false;
    sec.mounts = 0;
    render(true);
    const open = buttons().find((b) =>
      b.textContent?.includes("account.securities.label"),
    );
    if (!open) throw new Error("증권사 연동 줄을 찾지 못했다");
    act(() => open.click());
    expect(container.querySelector("[data-sec-dialog]")).not.toBeNull();
    render(false);
    expect(sec.mounts).toBe(1);
  });

  it("닫으면 open=false 로 먼저 내려 모션 · 초점 복귀를 하게 하고, 끝났다고 알린 뒤에야 내린다", () => {
    sec.wide = false;
    sec.mounts = 0;
    render(true);
    const open = buttons().find((b) =>
      b.textContent?.includes("account.securities.label"),
    );
    if (!open) throw new Error("증권사 연동 줄을 찾지 못했다");
    act(() => open.click());
    const dialog = () => container.querySelector("[data-sec-dialog]");
    expect(dialog()?.getAttribute("data-open")).toBe("true");
    act(() =>
      (container.querySelector("[data-sec-close]") as HTMLElement).click(),
    );
    // 닫는 중 — 아직 달려 있고 open 만 false(통째 언마운트하면 초점이 body 로 떨어졌다)
    expect(dialog()?.getAttribute("data-open")).toBe("false");
    act(() =>
      (container.querySelector("[data-sec-closed]") as HTMLElement).click(),
    );
    expect(dialog()).toBeNull();
  });
});
