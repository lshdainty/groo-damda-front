import { fitFocusText } from "./focus-text-ring";
import * as React from "react";

/*
 * 겹침 표면(Alert Dialog · Bottom Sheet · Dialog)이 함께 쓰는 작은 도구. groo-design recipes/shadcn/components/ui/
 * {alert-dialog,bottom-sheet,dialog}.tsx 가 파일마다 되풀이하던 것을 한 곳에 모았다.
 */

export type OpenChange = (open: boolean) => void;

export function mergeRefs<T>(...refs: (React.Ref<T> | undefined)[]) {
  return (node: T | null) => {
    for (const ref of refs) {
      if (typeof ref === "function") ref(node);
      else if (ref) (ref as React.MutableRefObject<T | null>).current = node;
    }
  };
}

/**
 * 열림 — open 을 주면 그 값(제어), 아니면 안에서 든다. 같은 값을 거듭 청하면(닫으면서 Radix 도 닫기를 청한다) 한 번만 알린다.
 */
export function useOpenState(
  prop: boolean | undefined,
  defaultOpen: boolean | undefined,
  onChange: OpenChange | undefined,
) {
  const [inner, setInner] = React.useState(defaultOpen ?? false);
  const controlled = prop !== undefined;
  const value = controlled ? prop : inner;
  const onChangeRef = React.useRef(onChange);
  const lastRef = React.useRef(value);
  React.useLayoutEffect(() => {
    onChangeRef.current = onChange;
    lastRef.current = value;
  });
  const setOpen = (next: boolean) => {
    if (next === lastRef.current) return;
    lastRef.current = next;
    if (!controlled) setInner(next);
    onChangeRef.current?.(next);
  };
  return [value, setOpen] as const;
}

/**
 * 바닥 버튼의 크기 — 크기를 주지 않은 바로 아래 자식(컴포넌트)에만 넣는다. Fragment 는 펼친다.
 */
export function withButtonSize(
  children: React.ReactNode,
  size: "small" | "medium" | "large",
): React.ReactNode {
  return React.Children.map(children, (child) => {
    if (
      !React.isValidElement<{ size?: unknown; children?: React.ReactNode }>(
        child,
      )
    )
      return child;
    if (child.type === React.Fragment)
      return withButtonSize(child.props.children, size);
    if (typeof child.type === "string" || child.props.size !== undefined)
      return child;
    return React.cloneElement(child, { size });
  });
}

/**
 * 연 자리의 둘레 — 열 때 잡아 둔다. 연 자리(트리거 · 열 때 초점이 있던 곳)가 닫힌 뒤 사라졌을 때(⋮ 메뉴의 항목이 지운 줄 ·
 * 줄이 지워져 ⋮ 도 없어짐) 초점이 문서 맨 앞(body)으로 빠지지 않도록 그 줄 → 목록 머리 → main 순으로 간다(alert-dialog.md 닫힌 뒤).
 * 줄 · 머리는 열 때 이미 문서에 있던 요소라 지워지면 isConnected 가 거짓이 된다 — 그때는 다음 후보로 넘어간다.
 */
export interface FocusAnchor {
  opener: Element | null;
  row: Element | null;
  head: Element | null;
  /** 연 자리를 품은 겹침 표면(상세 시트 · 대화상자 안의 ⋮ 에서 연 확인창) — 없으면 null */
  surface?: Element | null;
  /** 그 표면이 열 때 잡아 둔 둘레 — 표면째 사라졌으면 여기서 이어 찾는다 */
  parent?: FocusAnchor | null;
}

const SURFACE_SELECTOR = '[role="dialog"],[role="alertdialog"]';
// 열린 겹침 표면(내용 요소) → 그 표면을 열 때의 둘레. 표면이 지워지면 함께 사라진다(WeakMap)
const surfaceAnchors = new WeakMap<Element, FocusAnchor>();

const ROW_SELECTOR =
  '[data-slot="list-item"],[data-slot="list-parent-item"],[data-slot="table-row"],tr,li,[role="row"],[role="listitem"]';
// list-title 은 줄의 제목(List 줄 안)이라 머리가 아니다 — 목록 머리는 list-header
const HEAD_SELECTOR =
  'h1,h2,h3,h4,h5,h6,[role="heading"],[data-slot="list-header"],thead,[data-slot="table-header"]';

/**
 * 줄에서 목록 머리를 찾는다 — 표는 표 머리, 그 밖에는 줄을 품은 상자들을 거슬러 오르며 앞 형제의 제목 · 목록 머리.
 * 앞 줄(과 하위 목록을 품은 부모 줄)은 건너뛴다 — 지운 줄의 앞 줄 제목은 목록 머리가 아니다(alert-dialog.md "닫힌 뒤").
 */
function findHead(row: Element): Element | null {
  const table = row.closest('table,[role="table"],[role="grid"]');
  if (table) {
    return (
      table.querySelector('thead,[data-slot="table-header"]') ??
      table.querySelector('[role="columnheader"]')
    );
  }
  const list = row.closest('[data-slot="list"]');
  const ownHeader = list?.querySelector(':scope > [data-slot="list-header"]');
  if (ownHeader) return ownHeader;
  let node: Element | null = row;
  while (node && node.tagName !== "MAIN" && node.parentElement) {
    for (
      let prev = node.previousElementSibling;
      prev;
      prev = prev.previousElementSibling
    ) {
      if (prev.closest(ROW_SELECTOR)) continue;
      // 다른 구역의 실패 글("시세를 불러오지 못했어요")은 그 구역의 상태지 머리가 아니다 — 곧 사라지기도 한다
      if (prev.closest("[data-result-section]")) continue;
      if (prev.matches(HEAD_SELECTOR)) return prev;
      const inside = Array.from(prev.querySelectorAll(HEAD_SELECTOR)).find(
        (el) => !el.closest("[data-result-section]"),
      );
      if (inside) return inside;
    }
    // 겹침 표면(시트 · 대화상자 · 팝오버)을 넘어 오르지 않는다 — body 로 portal 된 표면의 앞 형제는 뒤 화면 · 뒤 창이라(거래 추가 위
    // 카테고리 팝오버 → 거래 추가 창의 "2 / 2단계 …") 그 제목은 이 구역의 머리가 아니다(QA fix30 #860)
    if (node.matches(SURFACE_SELECTOR)) break;
    node = node.parentElement;
  }
  return null;
}

/**
 * 열 때의 둘레를 잡는다. 겹침 표면은 자기 내용 요소를 `surface` 로 넘겨 둘레를 맡겨 둔다 — 그 표면 안에서 다른 표면을 열면
 * (상세 → ⋮ → 삭제 확인창) 바깥 표면의 둘레를 `parent` 로 이어 둔다. 확인 뒤 상세까지 함께 사라지면 확인창의 연 자리 · 줄 · 머리는
 * 모두 상세 안이라 남은 게 없다 — 그때 상세를 연 줄 → 그 목록 머리로 이어 가야 main 으로 빠지지 않는다.
 */
export function captureAnchor(
  el: Element | null,
  surface?: Element | null,
): FocusAnchor {
  // 열 때 초점이 이미 빠져 있다(body · 떨어져 나간 요소) — 창 바닥 [삭제] 가 창을 닫으며 확인창을 연 경우처럼 연 자리가 같은
  // 그림에서 지워졌거나, 손가락 · 마우스로 눌러 초점이 오지 않았다(Safari · 밀기 트레이). 방금 누른 곳의 둘레를 대신 쓴다
  if (!isLiveElement(el)) {
    const pressed = recentPress();
    if (pressed) {
      if (surface) surfaceAnchors.set(surface, pressed);
      return pressed;
    }
  }
  const opener = el instanceof Element ? el : null;
  // 띄운 메뉴(1280 이상 Menu) 안이면 줄 · 표면은 그 메뉴를 연 트리거 쪽에서 찾는다 — 메뉴는 body 에 따로 그려져 메뉴 줄에서
  // 거슬러 오르면 창 · 줄이 없다. 창의 ⋮ → 삭제가 창을 닫으며 확인창을 열면 연 자리(메뉴 줄)도 창도 사라져 main 으로 빠졌다
  const context = (opener && menuTrigger(opener)) ?? opener;
  const row = context?.closest(ROW_SELECTOR) ?? null;
  const host = context?.closest(SURFACE_SELECTOR) ?? null;
  const anchor: FocusAnchor = {
    opener,
    row,
    head: row ? findHead(row) : null,
    surface: host,
    parent: host ? (surfaceAnchors.get(host) ?? null) : null,
  };
  if (surface) surfaceAnchors.set(surface, anchor);
  return anchor;
}

/** ds Menu(띄운 메뉴) 안의 요소면 그 메뉴를 연 트리거 — 메뉴는 aria-labelledby 로 트리거를 가리킨다. 아니면 null */
function menuTrigger(el: Element): Element | null {
  const menu = el.closest('[data-slot="menu-content"]');
  const id = menu?.getAttribute("aria-labelledby");
  return id ? el.ownerDocument.getElementById(id) : null;
}

function isLiveElement(el: Element | null): el is Element {
  return (
    el instanceof Element && el.isConnected && el !== el.ownerDocument.body
  );
}

/**
 * 방금 누른 곳 — 누르는 순간(문서에 다 붙어 있을 때) 둘레를 잡아 둔다. 누르기(click — 키보드 Enter · Space 도 click 이다)가
 * 겹침 표면을 여는데 그 사이 연 자리가 지워지면(창 [삭제] → 창 닫힘 + 확인창) 열 때는 초점이 body 라 둘레를 잡을 수 없다.
 * 누른 지 오래면 쓰지 않는다 — 그 사이 다른 일로 연 표면에 엉뚱한 자리를 물려주지 않게.
 */
const PRESS_FRESH_MS = 1000;
let lastPress: {
  anchor: FocusAnchor;
  at: number;
  /** 누른 순간의 표지 — React 가 같은 요소를 다음 단계에 고쳐 쓰면 글이 바뀌므로 누를 때 잡는다 */
  signature: PressSignature;
} | null = null;
const PRESSABLE = 'a[href],button,[role="button"],[role="menuitem"],[tabindex]';

function recentPress(): FocusAnchor | null {
  if (!lastPress || Date.now() - lastPress.at > PRESS_FRESH_MS) return null;
  return lastPress.anchor;
}

if (typeof document !== "undefined") {
  document.addEventListener(
    "click",
    (e) => {
      const target = e.target instanceof Element ? e.target : null;
      const pressed = target?.closest(PRESSABLE) ?? target;
      if (!isLiveElement(pressed)) return;
      // 표면 안을 다시 눌렀다 — 앞서 누른 ← 는 지난 일이다(← 자체는 이 다음 onClick 에서 다시 건다)
      const host = pressed.closest(SURFACE_SELECTOR);
      if (host) stepBackSurfaces.delete(host);
      lastPress = {
        anchor: captureAnchor(pressed),
        at: Date.now(),
        signature: pressSignature(pressed),
      };
    },
    true,
  );
}

/**
 * 이 표면 안에서 방금 누른 곳과 누른 순간의 표지 — 두 단계 표면이 단계를 바꿀 때 앞 단계에서 누른 자리를 맡겨 둔다
 * (use-step-focus.ts). 누르기는 click 이라 손가락 · 마우스 · 키보드(Enter · Space) · 화면 낭독의 두 번 탭이 모두 여기 든다. 누른
 * 요소는 단계가 바뀌며 지워졌거나 React 가 다음 단계의 다른 단추로 고쳐 썼을 수 있다 — 그래서 표지는 누를 때 잡아 둔다.
 */
export function recentPressIn(
  surface: Element,
): { el: Element; signature: PressSignature } | null {
  const press = lastPress;
  if (!press || Date.now() - press.at > PRESS_FRESH_MS) return null;
  const el = press.anchor.opener;
  if (!el) return null;
  return press.anchor.surface === surface || surface.contains(el)
    ? { el, signature: press.signature }
    : null;
}

/**
 * 두 단계 표면의 머리 ← 를 눌렀다 — 다음 단계 바뀜은 "돌아오기" 다(use-step-focus.ts). 같은 깊이의 단계끼리 오가는 흐름은 깊이로
 * 방향을 알 수 없어 ← 를 누른 것으로 가른다. 묻는 창([나가기])을 거쳐 늦게 바뀌어도 남고, 그 표면 안을 다시 누르면 지운다.
 */
const stepBackSurfaces = new WeakSet<Element>();

export function noteStepBack(from: Element | null) {
  const host = from?.closest(SURFACE_SELECTOR);
  if (host) stepBackSurfaces.add(host);
}

/** ← 를 누르고 바뀌었는지 — 읽으면 지운다 */
export function takeStepBack(surface: Element): boolean {
  const host = surface.closest(SURFACE_SELECTOR) ?? surface;
  const had = stepBackSurfaces.has(host);
  stepBackSurfaces.delete(host);
  return had;
}

/**
 * 누른 자리의 표지 — 단계가 바뀌어 다시 그려진 앞 단계에서 같은 자리를 찾는다. `key` 는 태그 · 역할 · 읽는 이름 · data-* 속성(열림
 * 상태 · 슬롯 말고), `text` 는 글, `head` 는 첫 글(줄 제목 · 단추 글). key · 글이 모두 같으면 같은 자리다. 안 단계의 [완료] 로 값만
 * 바뀐 줄은 첫 글이 그대로라 같은 이름의 자리로 본다(앱 PStepFocus 와 같다). 같은 표지가 둘이면 앞의 것이다.
 */
export interface PressSignature {
  key: string;
  text: string;
  head: string;
}

const squash = (s: string | null | undefined) =>
  (s ?? "").replace(/\s+/g, " ").trim();

function firstText(el: Element) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = squash(n.textContent);
    if (t) return t;
  }
  return "";
}

export function pressSignature(el: Element): PressSignature {
  const data = Array.from(el.attributes)
    .filter(
      (a) =>
        a.name.startsWith("data-") &&
        a.name !== "data-state" &&
        a.name !== "data-slot" &&
        !a.name.startsWith("data-radix"),
    )
    .map((a) => `${a.name}=${a.value}`)
    .sort()
    .join(",");
  return {
    key: [
      el.tagName,
      el.getAttribute("role") ?? "",
      el.getAttribute("aria-label") ?? "",
      data,
    ].join("|"),
    text: squash(el.textContent),
    head: firstText(el),
  };
}

/** 두 표지가 같은 자리 — key · 글이 모두 같다 */
export function sameSignature(a: PressSignature, b: PressSignature) {
  return a.key === b.key && a.text === b.text;
}

/** 같은 이름의 자리 — key 와 첫 글이 같다(값만 바뀐 줄) */
export function sameHead(a: PressSignature, b: PressSignature) {
  return a.key === b.key && a.head === b.head;
}

/** 표면 안에서 표지가 같은 자리 — 없으면 첫 글이 같은 자리가 하나뿐일 때 그 자리. 누를 수 있는 곳만 본다 */
export function findBySignature(
  surface: Element,
  sig: PressSignature,
): HTMLElement | null {
  const places = Array.from(
    surface.querySelectorAll<HTMLElement>(PRESSABLE),
  ).filter(usable);
  const exact = places.find((el) => sameSignature(pressSignature(el), sig));
  if (exact) return exact;
  if (!sig.head) return null;
  const heads = places.filter((el) => sameHead(pressSignature(el), sig));
  return heads.length === 1 ? heads[0]! : null;
}

/** 표면의 제목(시트 · 대화상자 머리) — 초점을 둘 수 있게 tabindex -1 을 달아 옮긴다 */
export function focusSurfaceTitle(surface: Element): boolean {
  return focusPlace(surface.querySelector('[data-slot$="-title"]'));
}

/** 표면 안의 자리에 초점 — 일반 요소는 tabindex -1 을 달아 준다 */
export function focusWithin(el: Element | null): boolean {
  return focusPlace(el);
}

/** 지금 초점을 받아 보여 줄 수 있는 곳 — 닫힌 밀기 트레이처럼 숨긴(aria-hidden · inert · 안 보임) 단추는 아니다 */
function usable(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement) || !isLiveElement(el)) return false;
  if (el.closest('[aria-hidden="true"],[inert]')) return false;
  return typeof el.checkVisibility === "function" ? el.checkVisibility() : true;
}

/** 초점을 둘 수 있게 — 일반 요소(제목 · 줄 · main)는 tabindex -1 을 달아 준다(탭 순서에는 들어오지 않는다) */
function focusPlace(el: Element | null): boolean {
  if (!usable(el)) return false;
  if (!el.matches("a[href],button,input,select,textarea,[tabindex]")) {
    el.setAttribute("tabindex", "-1");
  }
  el.focus({ preventScroll: true });
  const focused = document.activeElement === el;
  // 글(제목 · 이름)이면 링을 글에 맞춘다
  if (focused) fitFocusText(el);
  return focused;
}

/**
 * 닫힌 뒤 초점을 연 자리로 — 트리거, 없으면 열 때 초점이 있던 곳. 둘 다 사라졌으면 그 줄(안의 첫 초점 가능한 곳, 없으면 줄) →
 * 목록 머리 → main 순으로 남아 있는 첫 곳에 둔다. 아무 데도 없으면 그대로 둔다.
 * opener 에 요소만 주면(둘레를 잡지 않은 옛 호출) 요소만 본다.
 */
export function focusOpener(
  trigger: HTMLElement | null,
  anchor: FocusAnchor | Element | null,
) {
  const a: FocusAnchor =
    anchor && "opener" in anchor
      ? anchor
      : { opener: anchor as Element | null, row: null, head: null };
  const placed = placeFocus(trigger, a);
  // 둔 자리가 곧 지워지면(지운 줄 — 목록을 다시 받아 줄이 빠지는 건 닫힌 뒤다) 남은 다음 곳으로 옮긴다
  if (placed) keepFocusPlaced(placed, a);
}

function placeFocus(
  trigger: HTMLElement | null,
  a: FocusAnchor,
): HTMLElement | null {
  const done = (el: Element | null) =>
    el instanceof HTMLElement && document.activeElement === el ? el : null;
  if (usable(trigger)) {
    trigger.focus({ preventScroll: true });
    if (done(trigger)) return trigger;
  }
  if (usable(a.opener)) {
    a.opener.focus({ preventScroll: true });
    if (done(a.opener)) return a.opener;
  }
  // 그 줄 → 목록 머리. 둘 다 사라졌으면 연 자리를 품은 표면 — 남아 있으면 그 표면에(열린 표면 밖으로 빠지지 않게),
  // 표면째 사라졌으면 그 표면을 연 둘레(줄 → 머리)로 거슬러 오른다. 끝까지 없으면 main
  for (let cur: FocusAnchor | null | undefined = a; cur; cur = cur.parent) {
    if (cur !== a && focusPlace(cur.opener)) return done(cur.opener);
    if (focusRow(cur.row)) return done(document.activeElement);
    if (focusPlace(cur.head)) return done(cur.head);
    if (cur.surface?.isConnected) {
      if (focusPlace(cur.surface)) return done(cur.surface);
      break;
    }
  }
  const main = document.querySelector("main,[role=main]");
  // 둘레가 모두 사라졌는데 초점이 이미 본문 안 살아 있는 자리에 있으면 빼앗지 않는다 — 확인창이 닫히며 화면까지 떠났고(상세 ⋮ →
  // 삭제 → 뒤로) 돌아온 화면이 누른 자리로 초점을 돌려놓은 뒤다. 확인창의 닫힌 뒤 초점은 100ms 뒤라 그것을 main 으로 덮었다
  const active = document.activeElement;
  if (main && active !== main && active && main.contains(active)) return null;
  return focusPlace(main) ? done(main) : null;
}

/**
 * 화면이 돌려놓은 자리(뒤로 와서 떠날 때 누른 줄)에 초점을 두고, 그 자리가 곧 지워지면(상세에서 지운 계좌 — 목록을 다시 받아 줄이
 * 빠진다) 줄 → 목록 머리 → main 으로 옮긴다. 닫힌 뒤 초점과 같은 길이다(alert-dialog.md "닫힌 뒤")
 */
export function focusKeepingPlace(el: HTMLElement): boolean {
  el.focus({ preventScroll: true });
  if (el.ownerDocument.activeElement !== el) return false;
  const row = el.closest(ROW_SELECTOR);
  keepFocusPlaced(el, { opener: el, row, head: row ? findHead(row) : null });
  return true;
}

/** 이 요소가 든 줄의 목록 머리 — 줄 안이 아니면 null */
/**
 * 초점이 있는 단추가 곧 사라진다(결과 자리의 [다시 시도] 가 성공해 결과 자리째 내용으로 바뀜) — 사라진 뒤 그 구역의 머리(제목),
 * 없으면 main 에 둔다. 비워 두면 초점이 body 로 빠진다(alert-dialog.md:175 가 막으려는 일과 같다). 초점이 아직 그 단추에
 * 있을 때만 옮기고, 그사이 다른 곳으로 갔으면(사용자 · 화면이 옮김) 건드리지 않는다. `section` 은 단추를 품은 구역 — 그 앞의
 * 제목을 찾는다. 사라지기 전(지워지는 중 · 아직 붙어 있을 때) 부른다.
 *
 * `titleId` 는 구역이 일러둔 제 제목이다 — 실패일 때는 제목이 없고 성공하면 내용과 함께 제목이 나타나는 구역은 사라지기 전에 앞에서
 * 찾으면 다른 구역의 제목을 집는다. id 를 주면 바뀐 뒤에 그 제목을 찾고(내용이 비어 제목이 없으면 다음 자리), null 이면 제목이 없는
 * 구역이라 바로 다음 자리(표면 · main)로 간다. 주지 않으면 앞에 있는 제목이다. 실패 자리가 줄 하나면 그 줄이 곧 구역이라, 성공한 뒤
 * 그 자리에 서는 누르는 줄의 id 를 준다(표시 설정 "기준 지역").
 */
export function keepFocusWhenGone(
  el: HTMLElement,
  section: Element,
  titleId?: string | null,
): void {
  if (el.ownerDocument.activeElement !== el) return;
  // 머리 줄(제목 + 단추)이 잡히면 그 안의 제목이다 — 단추 이름까지 함께 읽히지 않게
  const found = titleId === undefined ? findHead(section) : null;
  const head =
    found?.querySelector("h1,h2,h3,h4,h5,h6,[role=heading]") ?? found;
  // 시트 · 대화상자 안이면 마지막 자리는 그 표면이다 — 뒤 화면(main)은 가려져 있다(alert-dialog.md "닫힌 뒤" 의 표면과 같다)
  const surface = section.closest(SURFACE_SELECTOR);
  setTimeout(() => {
    const active = document.activeElement;
    // 모달 표면(Radix FocusScope)은 초점 있던 단추가 지워지면 곧바로 표면에 초점을 둔다 — 사용자가 옮긴 게 아니라 이어서 제목으로 간다
    if (isLiveElement(active) && active !== surface) return;
    if (focusPlace(titleId ? document.getElementById(titleId) : head)) return;
    focusPlace(surface ?? document.querySelector("main,[role=main]"));
  }, 0);
}

export function listHeadOf(el: Element): Element | null {
  const row = el.closest(ROW_SELECTOR);
  return row ? findHead(row) : null;
}

/**
 * 둔 자리가 지워지는지 잠깐 지켜본다 — 확정(삭제) 뒤 목록은 닫힌 다음에 다시 받아 줄이 빠지므로, 닫힐 때 남아 있던 줄에 둔 초점이
 * 곧 body 로 떨어진다. 그러면 같은 둘레의 남은 다음 곳(목록 머리 → main)으로 옮긴다. 사용자가 다른 곳으로 초점을 옮기거나
 * 누르면 그만 본다.
 */
const KEEP_FOCUS_MS = 10_000;
function keepFocusPlaced(el: HTMLElement, anchor: FocusAnchor) {
  if (typeof MutationObserver === "undefined") return;
  const doc = el.ownerDocument;
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    observer.disconnect();
    doc.removeEventListener("focusin", onFocus, true);
    doc.removeEventListener("pointerdown", stop, true);
    clearTimeout(timer);
  };
  const onFocus = (e: FocusEvent) => {
    if (e.target !== el) stop();
  };
  const observer = new MutationObserver(() => {
    if (el.isConnected) return;
    stop();
    const active = doc.activeElement;
    if (!active || active === doc.body) focusOpener(null, anchor);
  });
  observer.observe(doc.body, { childList: true, subtree: true });
  doc.addEventListener("focusin", onFocus, true);
  doc.addEventListener("pointerdown", stop, true);
  const timer = setTimeout(stop, KEEP_FOCUS_MS);
}

/** 목록의 줄 — 하위 목록 · 줄 안의 줄은 세지 않는다 */
export function listRows(list: Element | null): Element[] {
  if (!list) return [];
  return Array.from(list.querySelectorAll(ROW_SELECTOR)).filter((row) => {
    const outer = row.parentElement?.closest(ROW_SELECTOR);
    return !outer || !list.contains(outer);
  });
}

/**
 * 목록 끝의 [다시 시도] 가 성공해 사라진 뒤 — 새로 받은 첫 줄(`before` 에 없던 첫 줄), 새 줄 없이 끝났으면 받아 둔 마지막 줄. 줄이
 * 초점을 받지 않는 목록이면 목록의 제목이다(디자인시스템 판정 2026-12-31 — infinite-list). 제목도 없으면 그 표면 · main
 */
export function focusReceivedRow(
  list: Element,
  before: readonly Element[],
): void {
  const rows = listRows(list);
  const row =
    rows.find((r) => !before.includes(r)) ?? rows[rows.length - 1] ?? null;
  if (row && focusInRow(row)) return;
  const labelId = list.getAttribute("aria-labelledby")?.split(/\s+/)[0];
  const title = labelId ? document.getElementById(labelId) : null;
  if (focusPlace(title ?? (row && findHead(row)))) return;
  focusPlace(
    list.closest(SURFACE_SELECTOR) ??
      document.querySelector("main,[role=main]"),
  );
}

/** 줄 — 안의 첫 초점 가능한 곳, 없으면 줄 자체 */
function focusRow(row: Element | null): boolean {
  if (!row?.isConnected) return false;
  return focusInRow(row) || focusPlace(row);
}

/** 줄 안의 첫 초점 가능한 곳 */
function focusInRow(row: Element): boolean {
  // 숨긴 단추(닫힌 밀기 트레이의 [수정] · [삭제])는 건너뛴다 — 줄의 보이는 첫 곳
  const inner = Array.from(
    row.querySelectorAll<HTMLElement>(
      'a[href],button:not([disabled]),input:not([disabled]),[tabindex]:not([tabindex="-1"])',
    ),
  ).find(usable);
  if (inner) {
    inner.focus({ preventScroll: true });
    return document.activeElement === inner;
  }
  return false;
}

/**
 * 닫힌 뒤인데 `open` 이 아직 참이면 둘 중 하나다 — (a) 폭이 1280 을 넘나들어 다른 표면(시트 ↔ 대화상자)이 대신 떴다,
 * (b) 부모가 `open` 을 그대로 둔 채 표면을 통째로 지웠다(상세 시트처럼 `{detail && <Sheet open />}`).
 * (a) 는 새 표면이 초점을 가져가 초점이 표면 안에 있고, (b) 는 초점이 문서로 떨어진다. 그래서 초점이 다른 표면 안에 있을 때만
 * 새 표면에 맡기고, 아니면 연 자리로 돌려준다(I-wrap-b5 1-b).
 */
export function surfaceTookOver(stillOpen: boolean) {
  if (!stillOpen) return false;
  const active = document.activeElement;
  if (!(active instanceof Element)) return false;
  // Radix Popover 내용도 role="dialog" 다 — 관련 없는 팝오버 안에 초점이 있다고 새 표면이 이어받았다고 읽지 않는다
  const surface = active.closest('[role="dialog"],[role="alertdialog"]');
  return surface !== null && !surface.matches('[data-slot="popover-content"]');
}
