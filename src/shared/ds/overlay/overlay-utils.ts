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
      if (prev.matches(HEAD_SELECTOR)) return prev;
      const inside = prev.querySelector(HEAD_SELECTOR);
      if (inside) return inside;
    }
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
  const row = opener?.closest(ROW_SELECTOR) ?? null;
  const host = opener?.closest(SURFACE_SELECTOR) ?? null;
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
let lastPress: { anchor: FocusAnchor; at: number } | null = null;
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
      lastPress = { anchor: captureAnchor(pressed), at: Date.now() };
    },
    true,
  );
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
  return document.activeElement === el;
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
  return focusPlace(main) ? done(main) : null;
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

/** 줄 — 안의 첫 초점 가능한 곳, 없으면 줄 자체 */
function focusRow(row: Element | null): boolean {
  if (!row?.isConnected) return false;
  // 숨긴 단추(닫힌 밀기 트레이의 [수정] · [삭제])는 건너뛴다 — 줄의 보이는 첫 곳
  const inner = Array.from(
    row.querySelectorAll<HTMLElement>(
      'a[href],button:not([disabled]),input:not([disabled]),[tabindex]:not([tabindex="-1"])',
    ),
  ).find(usable);
  if (inner) {
    inner.focus({ preventScroll: true });
    if (document.activeElement === inner) return true;
  }
  return focusPlace(row);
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
