import * as React from "react";

/** 이만큼 넘게 가려야 키보드로 본다 — 주소창이 접히고 펴지는 정도(수십 px)는 키보드가 아니다. */
export const KEYBOARD_MIN_PX = 60;

/**
 * iPhone 사파리에서 바닥 고정 버튼(시트 · 대화상자 바닥)을 보이는 영역 아래 끝에서 늘 띄우는 높이 — 입력 도구줄(∧ · ∨ · 완료)
 * 높이 56. DESIGN.md Layout › Safe Area "화면 키보드"(groo-design #241): "브라우저가 입력 도구줄을 보이는 영역에서 뺐는지
 * 알려 주지 않는 경우(iPhone 사파리), 바닥 고정 버튼은 보이는 영역 아래 끝에서 도구줄 높이(56)만큼 늘 띄웁니다."
 *
 * iPhone 17 Pro · Safari 26 실기기(2026-11-17 QA)는 키보드를 올릴 때마다 두 상태가 번갈아 나오고 둘을 가를 값을 주지 않는다 —
 *   (A) 주소 알약 · 도구줄이 뜨고 보이는 영역이 둘 다 빼고 준다(보이는 높이 384) — 56 을 띄우면 그만큼 빈틈이 생긴다.
 *   (B) 알약이 없고 보이는 영역이 키보드 윗변까지인데(보이는 높이 484) 도구줄이 그 안에 떠 바닥 [저장] · [다음] 을 덮어 누를 수
 *       없다(도구줄 자리의 터치를 OS 가 먹는다).
 * (A) 의 빈틈은 결함이 아니다 — 누를 수 없는 것(기능)을 빈틈(모양)보다 먼저 막는다(#613 의 "빈틈은 결함" 판정을 이 경우에 한해
 * 거뒀다). 토큰이 없어 스펙 값을 그대로 둔다.
 */
export const IPHONE_SAFARI_TOOLBAR_RESERVE_PX = 56;

/**
 * 바닥 고정 버튼을 보이는 영역 아래 끝에서 더 띄울 높이 — iPhone 사파리 26 이상이면 56, 아니면 0.
 *
 * 사파리만 가린다 — `Version/` 이 있고 다른 브라우저 표시(CriOS · FxiOS · EdgiOS · OPiOS)가 없는 iPhone. 26 부터 도구줄이 키보드
 * 위에 떠서 위 (A) · (B) 가 번갈아 난다(25 이하는 도구줄이 키보드에 붙어 보이는 영역이 늘 뺀다 — #606 때의 판정 그대로). 26 은
 * UA 의 OS 판이 18_6 으로 묶여 있어 `Version/` 으로 본다. iPad(데스크톱 UA) · 안드로이드 · 데스크톱은 0.
 */
export function keyboardToolbarReserve(
  ua: string = typeof navigator === "undefined" ? "" : navigator.userAgent,
) {
  if (!/iPhone/.test(ua) || /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)) return 0;
  const version = /Version\/(\d+)/.exec(ua);
  return version && Number(version[1]) >= 26
    ? IPHONE_SAFARI_TOOLBAR_RESERVE_PX
    : 0;
}

/**
 * 레이아웃 뷰포트 높이 — `position: fixed` 의 기준. `documentElement.clientHeight` 로 잰다.
 *
 * `innerHeight` 가 아니다 — iOS Safari 는 키보드가 뜬 채 페이지가 스크롤되면 innerHeight 를 스크롤만큼 줄인다
 * (실측 714 → 625). 그걸로 재면 키보드 높이가 그만큼 모자라 시트 아래 변이 키보드 밑으로 들어간다
 * (그루 계정 웹 GA-02 와 같은 함정). clientHeight 는 그대로다. 레이아웃 뷰포트가 키보드와 함께 줄어드는
 * 브라우저(삼성 인터넷)는 clientHeight 도 같이 줄어 판정이 그대로다. 스낵바 · 하단 탭 바도 같은 값을 쓴다.
 */
export function layoutViewportHeight() {
  return document.documentElement.clientHeight;
}

/** 키보드가 떠 있을 때 쓸 수 있는 영역 — 레이아웃 뷰포트 기준 위치(top)와 높이(= 보이는 영역). */
export type KeyboardViewport = { top: number; height: number };

/** 안드로이드인가 — 아래 안전 영역 보정(readKeyboardViewport)을 거는 브라우저. 크롬 · 삼성 인터넷 · 웹뷰 모두 UA 에 Android 가 있다 */
function isAndroid(
  ua: string = typeof navigator === "undefined" ? "" : navigator.userAgent,
) {
  return /Android/i.test(ua);
}

/** 아래 안전 영역(env(safe-area-inset-bottom))을 읽는 숨은 요소 — 처음 읽을 때 한 번 만들어 둔다 */
let safeAreaProbe: HTMLElement | null = null;

/**
 * 지금의 아래 안전 영역 높이(px) — `env(safe-area-inset-bottom)` 은 JS 로 바로 읽을 수 없어 숨은 요소의 padding-bottom 으로 잰다.
 * viewport-fit=cover(index.html)일 때만 0 이 아니다.
 */
function readSafeAreaBottom() {
  if (typeof document === "undefined" || !document.body) return 0;
  if (!safeAreaProbe?.isConnected) {
    safeAreaProbe = document.createElement("div");
    safeAreaProbe.setAttribute("aria-hidden", "true");
    safeAreaProbe.setAttribute("data-slot", "safe-area-probe");
    safeAreaProbe.style.cssText =
      "position:fixed;left:0;bottom:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-bottom:env(safe-area-inset-bottom,0px)";
    document.body.appendChild(safeAreaProbe);
  }
  return parseFloat(getComputedStyle(safeAreaProbe).paddingBottom) || 0;
}

/** 키보드가 없을 때 잰 아래 안전 영역 — 안드로이드에서 키보드가 뜨면 이 값과 지금 값을 견준다(readKeyboardViewport) */
let restingSafeAreaBottom = 0;

/** 테스트 전용 — 기억해 둔 아래 안전 영역과 숨은 요소를 걷는다(파일마다 · 테스트마다 처음부터) */
export function __resetSafeAreaForTest() {
  restingSafeAreaBottom = 0;
  safeAreaProbe?.remove();
  safeAreaProbe = null;
}

/**
 * 지금 키보드가 화면을 가리고 있으면 쓸 수 있는 영역(보이는 영역 그대로)을, 아니면 null 을 준다.
 *
 * 보이는 영역(visualViewport) 그대로다 — 여기서는 도구줄 몫 같은 것을 더 빼지 않는다(안드로이드 edge-to-edge 의 측정 보정 하나만 — 아래). iPhone Safari 26 은 키보드 위에 떠 있는 주소
 * 알약 · 입력 도구줄(∧ · ∨ · 완료)을 뺀 때와 안 뺀 때(도구줄이 보이는 영역 안에 뜬다)가 번갈아 나오는데, 바닥 고정 버튼만
 * 그 몫을 늘 띄운다(keyboardToolbarReserve — 시트 · 대화상자의 useKeyboardViewport 가 건다).
 *
 * 가린 높이는 `레이아웃 높이 − visualViewport.height × scale` 이다 — 손가락으로 확대(scale > 1)하면 보이는
 * 높이가 배율만큼 줄 뿐 가린 것은 없으므로 배율을 되돌려 잰다. 레이아웃 뷰포트까지 함께 줄어드는
 * 브라우저(삼성 인터넷)는 두 값이 같이 줄어 0 이 된다 — 그때는 dvh 가 이미 줄어 손댈 일이 없다.
 * `layoutHeight` 는 레이아웃 뷰포트 높이(기본 layoutViewportHeight — documentElement.clientHeight).
 *
 * **브라우저별 측정 보정 — 안드로이드 크롬 edge-to-edge(2026-12-04 실측, 에뮬레이터 Pixel · 크롬).** 스펙 값이 아니라 bottom-sheet.md
 * "시트가 키보드 위로 올라간다" 를 지키려고 브라우저가 잘못 주는 값을 바로잡는 것이다(스펙 본문에는 넣지 않는다).
 *   - viewport-fit=cover 면 레이아웃 뷰포트가 아래 탐색 막대 밑까지 내려가고(806) 아래 안전 영역이 막대 높이(24)가 된다.
 *   - 키보드가 뜨면 아래 안전 영역은 0 이 되는데, visualViewport 는 키보드 높이에서 그 24 를 뺀 만큼만 줄어(494) 실제
 *     키보드 윗변(470)보다 24 아래까지를 "보인다" 고 준다 — 그대로 쓰면 시트 아래 24 가 키보드에 깔린다(바닥 버튼이 잘린다).
 *   - 그래서 키보드가 없을 때의 아래 안전 영역을 기억해 두고(restingSafeAreaBottom), 안드로이드에서 키보드가 떠 그 값이
 *     줄었으면 준 만큼을 보이는 높이에서 뺀다. 안전 영역이 그대로면(edge-to-edge 가 아님 · 브라우저가 고침) 빼지 않는다.
 *   - iOS · 데스크톱은 재지도 빼지도 않는다(iOS 는 키보드가 떠도 홈 막대 안전 영역이 그대로라 다른 일이다 — 위 도구줄 몫 참고).
 */
export function readKeyboardViewport(
  layoutHeight: number = layoutViewportHeight(),
): KeyboardViewport | null {
  const vv = window.visualViewport;
  if (!vv) return null;
  const scale = vv.scale || 1;
  const covered = layoutHeight - vv.height * scale;
  const android = isAndroid();
  const safeBottom = android ? readSafeAreaBottom() : 0;
  if (covered <= KEYBOARD_MIN_PX) {
    // 키보드가 없을 때의 아래 안전 영역을 기억한다(돌리면 · 막대 방식을 바꾸면 다음 번에 새로 잰다)
    if (android) restingSafeAreaBottom = safeBottom;
    return null;
  }
  // 안드로이드 크롬 edge-to-edge — 키보드가 떠 줄어든 아래 안전 영역만큼 보이는 영역이 키보드 밑으로 내려가 있다
  const lost = android ? Math.max(restingSafeAreaBottom - safeBottom, 0) : 0;
  return {
    top: vv.offsetTop || 0,
    height: Math.max(vv.height - lost / scale, 0),
  };
}

/**
 * 레이아웃 뷰포트 아래에서 보이는 영역 밖으로 가려진 높이(키보드와 그 위에 떠 있는 알약 · 도구줄) —
 * `position: fixed; bottom` 에 그대로 쓴다.
 * 키보드가 없으면 0. 바닥에 서는 것(시트 · 스낵바)이 같은 값을 쓴다.
 */
export function keyboardBottomInset(
  layoutHeight: number = layoutViewportHeight(),
) {
  const kb = readKeyboardViewport(layoutHeight);
  if (!kb) return 0;
  return Math.max(Math.round(layoutHeight - (kb.top + kb.height)), 0);
}

/**
 * 키보드가 떠 있는 동안 표면(시트 · 대화상자)을 **보이는 영역** 안에 두고, 초점 칸 전체가 키보드 · 바닥 버튼 위에
 * 보이게 본문을 스크롤한다.
 *
 * iOS Safari(그리고 안드로이드 크롬 108+ 의 기본값)는 키보드가 떠도 레이아웃 뷰포트 — `100vh` · `100dvh` ·
 * `position: fixed` 의 기준 — 를 줄이지 않고 보이는 영역(visual viewport)만 줄인다. 그래서 `bottom: 0` ·
 * `max-height: 90dvh` 로 선 시트는 키보드 뒤에 깔리고, 브라우저가 초점 칸을 보이려고 보이는 영역을 아래로
 * 밀어 올리면(offsetTop) 시트 머리가 화면 위로 나간다. 문서 스크롤은 잠겨 있어 끌어도 돌아오지 않는다
 * (2026-11-16 QA — 거래 추가 시트의 머리 · 종류 칩 · 금액 칸이 사라짐, 2단계 [추가] 가 도구줄 밑).
 *
 * 규칙(Layout › Safe Area "화면 키보드" · bottom-sheet.md 키보드(폰) · "키보드로 넘친 것 — 본문만 스크롤, 머리 · 바닥은
 * 그대로", dialog.md "머리 · 바닥이 화면 밖으로 나가지 않습니다")을 쓸 수 있는 영역(readKeyboardViewport)에 건다.
 *   - 쓸 수 있는 영역 — 보이는 영역에서 아래 끝의 도구줄 몫(keyboardToolbarReserve — iPhone 사파리 56, 그 밖 0)을 뺀 것.
 *   - 높이 상한은 **쓸 수 있는 높이 × ratio**(시트 0.9 · 대화상자 0.8 — 클래스의 dvh 비율과 같다). 넘치는 만큼
 *     본문(min-h-0 flex-1)만 줄어 스크롤하고 머리 · 바닥은 남는다.
 *   - bottom — 시트의 아래 변을 보이는 영역의 아래 변(OS 가 그린 것 가운데 가장 위 — 떠 있는 주소 알약 · 도구줄 ·
 *     키보드)에 붙이고(keyboardBottomInset) 도구줄 몫만큼 더 띄운다. 보이는 영역이
 *     밀려 올라가도(offsetTop) 그만큼 따라간다.
 *   - center — 대화상자의 가운데를 쓸 수 있는 영역의 가운데에 둔다(클래스의 −translate-y-1/2 는 그대로).
 *   - 초점 칸 — 키보드가 뜰 때 · 높이가 바뀔 때 · 초점이 옮겨 갈 때, 초점 칸 전체가 본문의 보이는 칸(scroll-padding —
 *     끝 흐림 위 20 · 아래 80 — 을 뺀 안쪽) 안에 오게 본문을 스크롤한다(revealFocused — Field 안이면 라벨부터 꼬리까지
 *     Field 한 벌, 보이는 칸보다 크면 입력 요소). 바닥 버튼은 본문 밖이라 칸이 바닥 위에 선다. 보이는 영역을 밀기만 할 때(scroll)는 하지 않는다 — 손으로 본문을 보는 중에 끌어당기지 않게.
 *   - 키보드가 내려가면 그렇게 넣은 스크롤을 되돌린다 — 본문이 다시 길어졌는데 넣은 스크롤이 남으면 칸 위 라벨이
 *     머리 밑에 가린 채로 있다(2026-11-17 QA — 거래 추가 2단계 "거래처"). 넣은 뒤 사용자가 직접 민 스크롤은 그대로 둔다.
 *     초점이 본문에 남은 채 내려갔으면 되돌린 자리에서 초점 칸(Field 한 벌)을 한 번 더 보이게 한다 — 되돌린 자리가
 *     라벨이 가렸던 처음 자리일 수 있다(groo-design #282 "초점이 남은 채 키보드가 닫힌 뒤에도 다시 맞춘다").
 *   - 머리가 본문과 함께 스크롤(시트 — headScroll, bottom-sheet.md 키보드(폰) groo-design #313 · DESIGN.md 화면 키보드 #314) —
 *     초점이 본문 안 글 입력 칸이고, 지금 짜임의 본문 보이는 자리(높이 상한 − 머리 − 바닥 − 본문 스크롤 여유, 끝 흐림 위 20 + 아래 80 ·
 *     흐림 없는 본문 위 4 + 아래 4)가 초점 칸(Field 한 벌, 없으면 입력칸 상자)보다 작으면 표면이 스크롤 상자가 되고 바닥은 그
 *     아래 끝에 붙는다(sticky) — 머리(← · 제목 · 설명 · 머리 동작 · 닫기)가 본문과 함께 위로 밀려나고 맨 위로 올리면 다시
 *     보인다. 머리는 숨기지 않아 낭독 · 초점 차례가 그대로다. 큰 글자(200% 이상)에서 머리가 시트 절반을 넘게 차지할 때다 —
 *     보통 글자에서는 걸리지 않는다. 조건이 풀리면 원래 짜임으로 돌아온다(DOM 을 옮기지 않아 입력값 · 초점이 그대로다).
 *   - 머리를 밀어낸 뒤에도 바닥만으로 차 본문에 초점 칸 하나도 안 들어가면(가로 화면의 폰) — 가장 가까운 대비책으로 바닥까지
 *     표면 전체가 스크롤하고 초점 칸을 그 안에서 보이게 한다(cramped). 대화상자는 머리 밀어내기 없이 이 규칙만 건다.
 *   - 넘침(시트 — headScroll, groo-design #313 · #315) — 키보드가 없어도 머리 + 바닥 + 여백이 높이 상한(보이는 높이 × ratio,
 *     클래스의 90dvh)을 넘어 본문 보이는 자리가 0 이하이면 같은 head-scroll 이다(가로 폰 812 × 375 · 확대 200% 처럼). 키보드가
 *     떴다 내려가도 여전히 넘치면 짜임이 풀리지 않고 이어진다 — 표면 스크롤 위치를 이어받고, 넣은 스크롤도 되돌리지 않는다.
 * 키보드가 없으면 박은 값(bottom · top · max-height)을 모두 걷는다 — 그때는 클래스(dvh)가 정한다. 넘치지 않으면 짜임도 걷는다.
 * 키보드가 떠 있는 동안 표면에 `data-keyboard`(fit · head-scroll · cramped)를, 키보드 없이 넘치는 동안 `data-overflow`
 * (head-scroll · cramped)를 단다. 딤은 손대지 않는다 — 늘 화면 위아래로 넘쳐 키보드 아래 띠까지 덮는다(dim-bounds.ts).
 *
 * 듣는 것: visualViewport `resize` · `scroll`(iOS 는 높이를 바꾸지 않고 밀기만 하거나 resize 없이 끝난다) ·
 * window `resize` · 문서 `focusin` · `focusout`. 표면이 붙을 때도 한 번 — 키보드가 떠 있는 채 열린 겹친 시트가 바로 맞게,
 * 키보드 없이 넘치는 시트가 연 직후부터 head-scroll 이게(2026-12-20 QA 5차 20).
 *   - 표면은 요소(`target`)로 받는다 — ref 객체로 받으면 표면이 포털에 붙는 때를 모른다. Radix 포털은 첫 그림에서 비어 있다가
 *     다음 그림에 표면을 붙이고(누름으로 연 시트는 그 사이에 이 효과가 먼저 돈다), 자동 초점 칸의 `focusin` 도 표면의 ref 가
 *     붙기 전에 난다(자식 먼저). 그래서 연 직후의 셈이 모두 빈 표면에서 끝나 다음 resize · 초점 이동까지 넘침이 걸리지 않았다.
 *     부르는 쪽은 표면을 상태(useState)에 담아 넘긴다 — 붙으면 효과가 그 표면으로 다시 돈다.
 *   - 표면과 그 바로 아래 자식(머리 · 본문 · 바닥)의 크기 변화(ResizeObserver) — 글꼴이 늦게 와 바뀌거나 글 · 단계가 바뀌어 머리 ·
 *     바닥 높이가 달라지면 이벤트가 없어도 다시 센다. 한 프레임에 한 번으로 모은다(짜임을 건 것이 다시 크기를 바꿔 관찰자가 같은
 *     프레임에 거듭 불리는 고리를 피한다). 바로 아래 자식이 바뀌면(MutationObserver) 새 자식을 지켜본다.
 * 그때그때 바로 고친다(다음 프레임으로 미루면 밀리는 동안 시트가 한 박자씩 늦게 따라와 흔들린다).
 *
 * vaul 의 `repositionInputs` 는 끈다(bottom-sheet.tsx) — 이 일을 vaul 도 하는데, 키보드 높이(innerHeight − height)만
 * 보고 보이는 영역이 밀린 것(offsetTop)은 보지 않으며, "열렸나" 를 뒤집기로 기억해 숫자 키패드 ↔
 * 글자 키보드에서 어긋났다(2026-09-18 · 11-10). 한 자리에서 한 규칙으로만 정한다.
 */
export function useKeyboardViewport(
  target: HTMLElement | null,
  placement: "bottom" | "center",
  ratio: number,
  {
    headScroll = false,
  }: {
    /**
     * 본문 자리가 초점 칸보다 작으면(키보드) · 0 이하이면(넘침, 키보드와 상관없이) 머리가 본문과 함께 스크롤되게 한다(시트 —
     * bottom-sheet.md 키보드(폰) · 넘침, groo-design #313 · #315 · DESIGN.md 화면 키보드 #314). 대화상자는 지금 규칙 그대로다.
     */
    headScroll?: boolean;
  } = {},
) {
  React.useEffect(() => {
    // 구독은 마운트 시점의 객체에 건다. 값은 부를 때마다 다시 읽는다.
    const vvAtMount = window.visualViewport;
    // 지난번에 맞춘 쓸 수 있는 높이 — 키보드가 막 떴는지 · 높이가 바뀌었는지(초점 칸을 다시 보일 때)
    let lastHeight: number | null = null;
    // 키보드가 떠 있는 동안 초점 칸을 보이려고 넣은 스크롤 — 상자 · 넣기 전 자리(from) · 넣은 뒤 자리(to)
    let revealed: { scroller: HTMLElement; from: number; to: number } | null =
      null;
    // 지난번에 건 짜임 — 키보드 조건과 넘침 조건 사이를 오갈 때 짜임이 이어지는지 본다(처음은 클래스 그대로인 fit)
    let lastLayout: KeyboardLayout = "fit";
    // 키보드가 없을 때의 높이 상한 — 보이는 높이 × ratio(클래스의 90dvh · 80dvh 와 같은 값). 손가락 확대로 준 높이는 되돌린다
    const restingMaxHeight = (layoutHeight: number) => {
      const vv = window.visualViewport;
      const visible = vv ? vv.height * (vv.scale || 1) : layoutHeight;
      return Math.floor(visible * ratio);
    };
    const apply = (reveal: boolean) => {
      const el = target;
      if (!el) return;
      const body = bodyOf(el);
      const layoutHeight = layoutViewportHeight();
      const kb = readKeyboardViewport(layoutHeight);
      if (!kb) {
        // 키보드가 막 내려갔는가 — 지난번엔 떠 있었다. 처음부터 없던 때(마우스 · 하드웨어 키보드)는 아무것도 맞추지 않는다
        const closed = lastHeight !== null;
        lastHeight = null;
        // 넘침(시트) — 키보드가 없어도 머리 + 바닥이 높이 상한(보이는 높이 × ratio — 클래스의 90dvh)을 넘으면 머리가 본문과 함께
        // 스크롤된다. 박은 값을 걷기 전에 센다 — 머리 · 바닥 높이는 짜임과 상관없고, 표면 스크롤을 한 번 걷으면 그 위치를 잃는다
        const layout: KeyboardLayout =
          headScroll && body
            ? keyboardLayout(
                el,
                body,
                restingMaxHeight(layoutHeight),
                true,
                false,
              )
            : "fit";
        const was = lastLayout;
        lastLayout = layout;
        el.style.removeProperty("max-height");
        el.style.removeProperty(placement === "bottom" ? "bottom" : "top");
        setKeyboardLayout(el, body, layout);
        el.removeAttribute("data-keyboard");
        if (layout === "fit") el.removeAttribute("data-overflow");
        else el.setAttribute("data-overflow", layout);
        // 표면 스크롤이 그대로 이어지는가 — 키보드 조건 → 넘침 조건(키보드를 내려도 여전히 넘친다). 같은 스크롤 상자가 위치를
        // 이어받고 머리도 함께 스크롤되므로 넣은 스크롤을 되돌리지 않는다(라벨이 머리 밑에 가릴 일이 없다)
        const continued = layout !== "fit" && was !== "fit";
        // 넣은 스크롤을 되돌린다 — 높이 상한을 걷은 뒤라 본문이 다시 길어진 상태에서 맞춘다. 넣은 뒤 자리에서
        // 움직였으면(사용자가 직접 밀었다) 손대지 않는다
        if (
          !continued &&
          revealed &&
          revealed.scroller.scrollTop === revealed.to
        ) {
          revealed.scroller.scrollTop = revealed.from;
        }
        revealed = null;
        // 초점이 본문에 남은 채 키보드만 내려갔으면(안드로이드 뒤로 · 키보드 내림 단추) 되돌린 자리에서 칸을 한 번 더
        // 맞춘다 — 되돌린 자리가 라벨이 머리 밑에 가렸던 처음 자리일 수 있다(라벨이 가린 칸을 눌러 들어간 경우).
        // DESIGN.md 「화면 키보드」(groo-design #282) "초점이 남은 채 키보드가 닫힌 뒤에도 다시 맞춘다". 이미 보이면 그대로.
        // 넘쳐 머리가 함께 스크롤되면 표면이 스크롤 상자다
        const scroller = layout === "fit" ? body : el;
        if (closed && scroller) revealFocused(el, scroller);
        return;
      }
      // 바닥 고정 버튼을 도구줄 몫만큼 띄운다 — 그만큼 쓸 수 있는 높이도 준다
      const reserve = keyboardToolbarReserve();
      const usable = Math.max(kb.height - reserve, 0);
      const maxHeight = Math.floor(usable * ratio);
      el.style.maxHeight = `${maxHeight}px`;
      if (placement === "bottom") {
        el.style.bottom = `${keyboardBottomInset(layoutHeight) + reserve}px`;
      } else {
        el.style.top = `${Math.round(kb.top + usable / 2)}px`;
      }
      const layout =
        body == null ? "fit" : keyboardLayout(el, body, maxHeight, headScroll);
      const wasLayout = lastLayout;
      lastLayout = layout;
      setKeyboardLayout(el, body, layout);
      el.setAttribute("data-keyboard", layout);
      el.removeAttribute("data-overflow");
      const resized = lastHeight !== kb.height;
      lastHeight = kb.height;
      if (reveal || resized || layout !== wasLayout) {
        // 머리가 함께 스크롤되거나 좁을 때는 표면이, 아니면 본문이 스크롤 상자다
        const scroller = layout === "fit" ? body : el;
        if (scroller) {
          const before = scroller.scrollTop;
          revealFocused(el, scroller);
          const after = scroller.scrollTop;
          if (after !== before) {
            // 지난번에 넣은 자리 그대로면 처음 자리를 이어 간다 — 사이에 사용자가 밀었으면 그 자리부터 센다
            const from =
              revealed?.scroller === scroller && revealed.to === before
                ? revealed.from
                : before;
            revealed = { scroller, from, to: after };
          }
        }
      }
    };
    const onFocus = () => apply(true);
    const onChange = () => apply(false);
    vvAtMount?.addEventListener("resize", onChange);
    vvAtMount?.addEventListener("scroll", onChange);
    window.addEventListener("resize", onChange);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onChange);
    // 크기 변화 — 표면 · 머리 · 본문 · 바닥. 다음 프레임에 한 번으로 모은다
    let frame = 0;
    const onResize = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        onChange();
      });
    };
    const sizes =
      target && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(onResize)
        : null;
    const watchParts = () => {
      if (!sizes || !target) return;
      sizes.disconnect();
      sizes.observe(target);
      for (const child of Array.from(target.children)) sizes.observe(child);
    };
    watchParts();
    const parts =
      sizes && target && typeof MutationObserver !== "undefined"
        ? new MutationObserver(() => {
            watchParts();
            onResize();
          })
        : null;
    if (target) parts?.observe(target, { childList: true });
    onChange();
    return () => {
      vvAtMount?.removeEventListener("resize", onChange);
      vvAtMount?.removeEventListener("scroll", onChange);
      window.removeEventListener("resize", onChange);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onChange);
      if (frame) cancelAnimationFrame(frame);
      sizes?.disconnect();
      parts?.disconnect();
    };
  }, [target, placement, ratio, headScroll]);
}

/** 표면의 본문 — 바로 아래 자식 중 data-slot 이 "-body" 로 끝나는 것(bottom-sheet-body · dialog-body). */
function bodyOf(el: HTMLElement) {
  for (const child of Array.from(el.children)) {
    if (child.getAttribute("data-slot")?.endsWith("-body")) {
      return child as HTMLElement;
    }
  }
  return null;
}

/**
 * 초점 칸 전체가 스크롤 상자의 보이는 칸 안에 오게 상자만 스크롤한다. 보이는 칸은 상자에서 scroll-padding(끝 흐림이면
 * 위 20 · 아래 80)을 뺀 안쪽이다. 문서 · 보이는 영역은 건드리지 않는다(scrollIntoView 는 잠긴 문서까지 움직인다).
 * 키보드로 옮긴 초점(useRevealKeyboardFocus)도 이 셈을 쓴다.
 *
 * 드러낼 상자는 revealBox — 초점 요소가 Field 안이면 그 Field 한 벌(머리 라벨 · 입력 · 꼬리)이다. 이미 보이면 움직이지
 * 않고, 위로 숨었으면 윗변을, 아래로 숨었으면 아랫변을 보이는 칸 끝에 맞춘다(가까운 쪽까지만). 상자가 보이는 칸보다
 * 크면 위를 맞춘다.
 */
export function revealFocused(surface: HTMLElement, scroller: HTMLElement) {
  const focused = document.activeElement;
  if (!(focused instanceof HTMLElement) || !surface.contains(focused)) return;
  if (focused === scroller || !scroller.contains(focused)) return;
  const box = scroller.getBoundingClientRect();
  const style = getComputedStyle(scroller);
  const top = box.top + (parseFloat(style.scrollPaddingTop) || 0);
  const bottom = box.bottom - (parseFloat(style.scrollPaddingBottom) || 0);
  const target = revealBox(focused, scroller, bottom - top);
  if (target.height > bottom - top || target.top < top) {
    scroller.scrollTop -= top - target.top;
  } else if (target.bottom > bottom) {
    scroller.scrollTop += target.bottom - bottom;
  }
}

/**
 * 드러낼 상자 — 초점 요소가 Field(`data-slot="field"`) 안이면 가장 가까운 Field 한 벌(머리: 라벨 · 필수 표시 · 보조 액션 →
 * 입력 → 꼬리: 설명 · 오류 · 글자 수), 아니면 초점 요소. DESIGN.md Layout › Safe Area "화면 키보드" "초점 칸 전체가 …
 * 보입니다 · 칸이 반쯤이라도 가리지 않습니다" — 입력만 맞추면 칸 이름표(라벨)가 머리 밑에 가린다(2026-12-03 QA, 이음 부서
 * 수정 대화상자 끝 → Tab 넘김에 "한글 이름" 라벨이 위로 숨음).
 * Field 가 보이는 칸(`visible`)보다 크면(긴 Textarea 등) 한 벌을 다 보일 수 없으니 초점 요소로 되돌린다 — 입력 위를 맞춘다.
 */
function revealBox(
  focused: HTMLElement,
  scroller: HTMLElement,
  visible: number,
) {
  const field = focused.closest<HTMLElement>('[data-slot="field"]');
  if (field && field !== scroller && scroller.contains(field)) {
    const rect = field.getBoundingClientRect();
    if (rect.height <= visible) return rect;
  }
  return focused.getBoundingClientRect();
}

/**
 * 표면의 짜임 — 본문만 스크롤(fit) · 머리가 본문과 함께 스크롤(head-scroll) · 표면 전체가 스크롤(cramped). 키보드가 떠 있는 동안,
 * 그리고 시트(headScroll)는 키보드가 없어도 머리 + 바닥이 높이 상한을 넘으면(넘침) 고른다.
 */
export type KeyboardLayout = "fit" | "head-scroll" | "cramped";

/** 글 입력 칸인가 — 글을 치는 input(체크 · 라디오 · 단추 · 범위 등 빼고) · textarea · contenteditable. */
function isTextInput(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el instanceof HTMLTextAreaElement) return true;
  if (!(el instanceof HTMLInputElement)) return false;
  return !/^(checkbox|radio|button|submit|reset|range|color|file|image|hidden)$/.test(
    el.type,
  );
}

/** 표면의 머리 · 바닥 높이 — 본문이 아닌 흐름 안 자식(절대 위치인 ← · 머리 동작 · 닫기 · 손잡이는 뺀다). 바닥은 data-slot 이 "-footer" 로 끝나는 것 */
function chromeHeights(el: HTMLElement, body: HTMLElement) {
  let header = 0;
  let footer = 0;
  for (const child of Array.from(el.children)) {
    if (child === body) continue;
    const position = getComputedStyle(child).position;
    if (position === "absolute" || position === "fixed") continue;
    const h = child.getBoundingClientRect().height;
    if (child.getAttribute("data-slot")?.endsWith("-footer")) footer += h;
    else header += h;
  }
  return { header, footer };
}

/**
 * 짜임을 고른다. `keyboard` — 화면 키보드가 떠 있다.
 *
 * head-scroll(headScroll 일 때만) — 지금 짜임의 본문 보이는 자리(높이 상한 − 머리 − 바닥 − 표면 위아래 안 여백 − 본문 스크롤
 * 여유 위 · 아래)가 둘 중 하나면 머리를 본문과 함께 스크롤한다.
 *   - 넘침 — 보이는 자리가 0 이하다(머리 + 바닥 + 여백이 높이 상한을 넘는다). 키보드 · 초점과 상관없다 — 가로 폰 큰 글자처럼
 *     키보드 없이도 본문 자리가 없을 때다(groo-design #313 · #315).
 *   - 키보드 — 키보드가 떠 있고 ① 초점이 본문 안 글 입력 칸이고 ② 보이는 자리가 ③ 초점 칸(Field 한 벌, Field 밖이면 입력칸 상자)
 *     높이보다 작다.
 * 셈은 짜임과 상관없는 값(높이 상한 · 머리 · 바닥 · 칸 높이 · 본문의 scroll-padding)이라 두 짜임을 오가며 떨지 않는다.
 *
 * cramped — 쓸 수 있는 영역이 머리 · 바닥만으로(머리를 밀어냈으면 바닥만으로) 거의 차서 본문에 입력 중인 칸 하나도 들어가지
 * 않는다(가로 화면의 폰 — 보이는 높이가 100px 남짓). 입력 중인 칸이 본문 안에 있으면 그 칸의 높이, 없으면 1px 이 들어가야 한다.
 * 키보드가 없으면 넘쳐 머리를 밀어낸 때만 이 대비책을 본다 — 그 밖은 지금 짜임(클래스) 그대로다.
 */
function keyboardLayout(
  el: HTMLElement,
  body: HTMLElement,
  maxHeight: number,
  headScroll: boolean,
  keyboard = true,
): KeyboardLayout {
  const style = getComputedStyle(el);
  const padding =
    (parseFloat(style.paddingTop) || 0) +
    (parseFloat(style.paddingBottom) || 0);
  const { header, footer } = chromeHeights(el, body);
  const focused = document.activeElement;
  const inBody = focused instanceof HTMLElement && body.contains(focused);
  const need = inBody ? focused.getBoundingClientRect().height : 1;
  if (headScroll) {
    const bodyStyle = getComputedStyle(body);
    const scrollPadding =
      (parseFloat(bodyStyle.scrollPaddingTop) || 0) +
      (parseFloat(bodyStyle.scrollPaddingBottom) || 0);
    // 넘침 — 본문 자리가 없다. 키보드 · 초점과 상관없다
    if (maxHeight - header - footer - padding - scrollPadding <= 0) {
      return maxHeight - footer - padding < need ? "cramped" : "head-scroll";
    }
  }
  if (!keyboard) return "fit";
  if (headScroll && inBody && isTextInput(focused)) {
    const box =
      focused.closest<HTMLElement>('[data-slot="field"]') ??
      focused.closest<HTMLElement>(
        '[data-slot="text-input"], [data-slot="textarea"]',
      ) ??
      focused;
    const field = body.contains(box)
      ? box.getBoundingClientRect().height
      : need;
    const bodyStyle = getComputedStyle(body);
    const scrollPadding =
      (parseFloat(bodyStyle.scrollPaddingTop) || 0) +
      (parseFloat(bodyStyle.scrollPaddingBottom) || 0);
    if (maxHeight - header - footer - padding - scrollPadding < field) {
      // 머리를 밀어낸 뒤에도 바닥만으로 차면 가장 가까운 대비책(표면 전체 스크롤)
      return maxHeight - footer - padding < need ? "cramped" : "head-scroll";
    }
    return "fit";
  }
  return maxHeight - header - footer - padding < need ? "cramped" : "fit";
}

/**
 * 짜임을 건다. fit 은 박은 값을 모두 걷는다(본문만 스크롤 — 클래스 그대로).
 *
 * head-scroll · cramped 는 표면을 스크롤 상자로 바꾸고 본문은 내용 높이로 편다 — 머리는 그 스크롤 안이다. head-scroll 은 바닥을
 * 표면 아래 끝에 붙여(sticky · 시트 바탕) 키보드 위에 그대로 두고, 표면의 scroll-padding 을 본문 스크롤 여유(위) · 바닥 높이 + 본문
 * 스크롤 여유(아래)로 둔다 — 초점 칸 드러내기(revealFocused)가 바닥 위 · 끝 흐림 밖에 칸을 세운다. cramped 는 바닥까지 함께
 * 스크롤한다.
 */
function setKeyboardLayout(
  el: HTMLElement,
  body: HTMLElement | null,
  layout: KeyboardLayout,
) {
  const footers = Array.from(el.children).filter(
    (child): child is HTMLElement =>
      child instanceof HTMLElement &&
      !!child.getAttribute("data-slot")?.endsWith("-footer"),
  );
  if (layout === "fit") {
    el.style.removeProperty("overflow-y");
    el.style.removeProperty("overscroll-behavior");
    el.style.removeProperty("scroll-padding-top");
    el.style.removeProperty("scroll-padding-bottom");
    body?.style.removeProperty("flex");
    body?.style.removeProperty("overflow-y");
    footers.forEach(unstick);
    return;
  }
  el.style.overflowY = "auto";
  el.style.overscrollBehavior = "contain";
  body?.style.setProperty("flex", "none");
  body?.style.setProperty("overflow-y", "visible");
  if (layout === "cramped") {
    el.style.removeProperty("scroll-padding-top");
    el.style.removeProperty("scroll-padding-bottom");
    footers.forEach(unstick);
    return;
  }
  let footerHeight = 0;
  for (const footer of footers) {
    footer.style.position = "sticky";
    footer.style.bottom = "0px";
    footer.style.zIndex = "2";
    footer.style.backgroundColor = "var(--color-bg-layer-floating)";
    footerHeight += footer.getBoundingClientRect().height;
  }
  const bodyStyle = body ? getComputedStyle(body) : null;
  el.style.scrollPaddingTop = `${parseFloat(bodyStyle?.scrollPaddingTop ?? "") || 0}px`;
  el.style.scrollPaddingBottom = `${footerHeight + (parseFloat(bodyStyle?.scrollPaddingBottom ?? "") || 0)}px`;
}

function unstick(footer: HTMLElement) {
  footer.style.removeProperty("position");
  footer.style.removeProperty("bottom");
  footer.style.removeProperty("z-index");
  footer.style.removeProperty("background-color");
}
