import * as React from "react";
import { scrollHostOf, visibleHeightOf } from "@/shared/lib/groo/scroll-host";

/*
 * 스크롤하면 숨는 영역의 동작 — SEED Breeze ScrollAutoHide(Apache-2.0)를 옮긴 것이다. 옮긴 곳: github.com/daangn/seed-design
 * docs/registry/react/breeze/scroll-auto-hide/scroll-auto-hide.tsx(dev 045051f87f, 2026-08-13 — "harden scroll auto hide settling" #1997).
 * 동작은 SEED 그대로이고 바뀐 것은 이름뿐이다 — 스냅 200ms · cubic-bezier(0, 0, 0.15, 1) 을 groo 토큰 motion-duration-d4 ·
 * motion-ease-enter 로(값이 같다, v104). groo-design recipes/shadcn/components/ui/scroll-auto-hide.tsx 를 첫 판으로 가져왔다.
 *
 * 스크롤 상자 맨 위에 붙은 영역이 아래로 스크롤하면 그 거리만큼 위로 숨고, 위로 스크롤하면 같은 거리만큼 드러난다(1:1). 맨 위 근처에서는
 * 스크롤한 거리보다 더 숨지 않는다. 스크롤이 끝나면(scrollend — 없는 브라우저는 마지막 스크롤 120ms 뒤) 영역 높이의 50% 를 기준으로
 * 다 숨거나 다 드러난다 — 200ms motion-ease-enter. 키보드로 스크롤한 뒤에는 움직임 없이 바로 스냅한다.
 * 머리 전체(위에 붙은 줄 sticky top + 남는 부분을 포함한 영역 전체)가 스크롤 상자보다 길거나 같으면 스냅하지 않고 손을 뗀 자리에 둔다
 * (groo-design #353 — 다 드러내도 아래쪽이 상자 밖이라 스냅하면 머리 아래쪽 단추에 멈출 수 없다). 창이 상자면 화면 높이와 견준다.
 * 높이(레이아웃)를 바꾸지 않고 translate3d 로만 옮긴다 — 목록이 접히는 만큼 당겨지지 않는다. ScrollTimeline 이 있는 브라우저는 스크롤과
 * 이동을 브라우저가 잇고, 없으면 scroll 이벤트로 같은 일을 한다.
 * 모션 줄이기면 자동 숨김을 끈다(늘 보인다). 숨은 영역 안으로 키보드 초점이 오면 바로 다 드러낸다 — 보이지 않는 단추에 초점이 머물지 않는다.
 * 눌러서 온 초점에는 움직이지 않는다 — 누르는 사이 머리가 옮겨 가면 click 이 다른 것에 떨어진다.
 *
 * groo 확장(SEED 에 없다) 두 가지 — SEED 기본(top 0 · 남는 부분 없음)에서는 동작이 그대로다.
 * - keepRef: 영역 안의 이 요소부터 아래는 숨지 않는다. 숨는 거리는 영역 맨 위에서 이 요소 윗변까지다(원장 머리 — 총액 · 요약은 숨고
 *   주 달력은 남는다). 영역이 그만큼만 위로 올라가므로 남는 부분이 바로 위에 붙은 다른 고정 줄 아래에 선다.
 * - sticky top 이 0 이 아니면(위에 고정 줄이 따로 있다) 그 값만큼 일찍 붙으므로, 스크롤한 거리는 붙는 순간부터 센다.
 */

/**
 * groo 확장 — 쓰는 쪽이 스크롤 위치를 직접 보정한 뒤(펼친 달력을 접으며 목록 자리 지키기 등) 스크롤 상자에 이 이벤트를 보내면,
 * 그 보정을 사람의 스크롤로 세지 않는다(숨김 정도를 그대로 두고 기준 위치만 지금으로 옮긴다).
 */
export const SCROLL_AUTO_HIDE_SYNC_EVENT = "scroll-auto-hide:sync";

const SNAP_THRESHOLD_RATIO = 0.5;
const SCROLL_SETTLE_DELAY_MS = 120;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
// 스냅 — 200ms(motion-duration-d4) · cubic-bezier(0, 0, 0.15, 1)(motion-ease-enter)
const SNAP_TRANSITION =
  "transform var(--motion-duration-d4) var(--motion-ease-enter)";

type ScrollTimelineConstructor = new (options: {
  source: Element;
  axis: "block";
}) => AnimationTimeline;

const SCROLL_KEYS = new Set([
  "ArrowDown",
  "ArrowUp",
  "End",
  "Home",
  "PageDown",
  "PageUp",
  " ",
]);

function parseTranslateY(value: string) {
  if (!value || value === "none") return 0;

  const values = value.slice(value.indexOf("(") + 1, -1).split(/[ ,]+/);
  const yIndex = value.startsWith("matrix3d(")
    ? 13
    : value.startsWith("matrix(")
      ? 5
      : 1;
  const y = Number.parseFloat(values[yIndex] ?? "0");
  return Number.isFinite(y) ? y : 0;
}

function hasTransitionDuration(value: string) {
  return value.split(",").some((duration) => Number.parseFloat(duration) > 0);
}

/**
 * 숨는 영역(root)에 스크롤 상자(scrollContainerRef)를 따라 숨고 드러나는 동작을 건다.
 * ScrollAutoHide 가 쓴다 — 자식 하나를 루트로 쓰는(asChild) 쪽도 같은 훅이다.
 */
export function useScrollAutoHide(
  rootRef: React.RefObject<HTMLElement | null>,
  scrollContainerRef: React.RefObject<HTMLElement | null>,
  keepRef?: React.RefObject<HTMLElement | null>,
) {
  React.useEffect(() => {
    const root = rootRef.current;
    const scrollContainer = scrollContainerRef.current;
    if (!root || !scrollContainer) return;

    const initialTransform = root.style.transform;
    const initialTransition = root.style.transition;
    const initialWillChange = root.style.willChange;
    const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY);
    // 스크롤 상자가 요소면 그 요소에, 문서(documentElement)면 document 에 듣는다 — scroll · scrollend 가 거기로 온다
    const host = scrollHostOf(scrollContainer);
    const eventTarget = host.eventTarget as HTMLElement;
    const supportsScrollEnd = typeof eventTarget.onscrollend !== "undefined";
    const ScrollTimeline = Reflect.get(window, "ScrollTimeline") as unknown;
    let scrollTimeline: AnimationTimeline | undefined;

    if (typeof ScrollTimeline === "function") {
      try {
        scrollTimeline = new (ScrollTimeline as ScrollTimelineConstructor)({
          source: scrollContainer,
          axis: "block",
        });
      } catch {
        scrollTimeline = undefined;
      }
    }

    const getScrollTop = () =>
      Math.min(host.getMax(), Math.max(0, host.getTop()));

    let height = 0;
    // 머리 전체 — 위에 붙은 줄(sticky top) + 영역 전체(keepRef 포함)
    let headHeight = 0;
    let naturalOffset = 0;
    // 붙은 영역이 담은 상자의 끝에 닿아 밀려 올라가기 시작하는 스크롤 값
    let pushOffset = Infinity;
    // 숨긴 거리(−height ~ 0) — 화면에 보이는 이동이다. 실제로 옮기는 값은 밀려 올라간 만큼 뺀다(toRendered)
    let translateY = 0;
    let previousScrollTop = getScrollTop();
    let isSettling = false;
    // 스크롤이 끝나 멈춰 있다 — 그때 내용의 높이. 멈춘 뒤 내용이 커지거나 줄면 브라우저가 스크롤을 옮기는데(scroll anchoring), 사람의
    // 스크롤이 아니라 세지 않는다. scrollend 도 다시 오지 않아 스냅을 끊으면 반쯤 숨은 채 남는다
    let isAtRest = false;
    let restContentHeight = 0;
    let isTouching = false;
    // 영역 안을 누르고 있다 — mousedown 부터 mouseup 까지. 브라우저는 그 사이에 초점을 옮긴다(손가락도 뗀 뒤 mousedown 이 온다)
    let isPressing = false;
    let trackingAnimation: Animation | undefined;
    let trackingDirection = 0;
    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    let settleTransition = initialTransition;
    let skipNextSettleAnimation = false;

    const clamp = (value: number, min: number) =>
      Math.min(0, Math.max(min, value));

    // 스크롤한 거리보다 더 숨지 않는다 — 맨 위 근처에서는 스크롤한 만큼만
    const computeMinTranslate = (scrollTop: number) => {
      if (height === 0 || scrollTop <= naturalOffset) return 0;
      if (scrollTop >= naturalOffset + height) return -height;
      return -(scrollTop - naturalOffset);
    };

    // 담은 상자가 끝나면 브라우저가 붙은 영역을 그 끝까지 밀어 올린다 — 같은 거리를 두 번 옮기면 남는 부분(keepRef)까지 올라간다
    const pushedAt = (scrollTop: number) => Math.max(0, scrollTop - pushOffset);
    const toRendered = (value: number, scrollTop: number) =>
      Math.min(0, value + pushedAt(scrollTop));

    const applyTranslate = (value: number) => {
      translateY = value;
      root.style.transform = `translate3d(0px, ${toRendered(value, getScrollTop())}px, 0px)`;
    };

    // 지금 그려진 이동을 숨긴 거리로 — 0 이면 밀려 올라간 거리 안이라 셈해 둔 값을 쓴다
    const readTranslate = () => {
      const pushed = pushedAt(getScrollTop());
      const rendered = parseTranslateY(getComputedStyle(root).transform);
      return rendered < 0 ? rendered - pushed : clamp(translateY, -pushed);
    };

    const stopTracking = () => {
      trackingAnimation?.cancel();
      trackingAnimation = undefined;
      trackingDirection = 0;
    };

    const syncTracking = () => {
      if (!trackingAnimation) return;

      const renderedTranslateY = readTranslate();
      stopTracking();
      applyTranslate(
        clamp(renderedTranslateY, computeMinTranslate(getScrollTop())),
      );
    };

    // ScrollTimeline — 스크롤 방향마다 이동 구간을 브라우저에 맡긴다
    const startTracking = (direction: number, scrollTop: number) => {
      if (!scrollTimeline || direction === 0 || direction === trackingDirection)
        return;

      stopTracking();

      const maxScrollTop = host.getMax();
      if (maxScrollTop === 0) return;

      let rangeStart: number;
      let rangeEnd: number;
      let rangeStartTranslate: number;
      let rangeEndTranslate: number;

      if (direction > 0) {
        rangeStart =
          translateY === 0 ? Math.max(scrollTop, naturalOffset) : scrollTop;
        rangeEnd = Math.min(maxScrollTop, rangeStart + translateY + height);
        rangeStartTranslate = translateY;
        rangeEndTranslate = translateY - (rangeEnd - rangeStart);
      } else {
        rangeEnd = scrollTop;
        rangeStart = Math.max(0, rangeEnd + translateY);
        rangeStartTranslate = Math.min(0, translateY + rangeEnd - rangeStart);
        rangeEndTranslate = translateY;
      }

      applyTranslate(translateY);
      // 끝에서 밀려 올라가면 숨긴 거리가 그대로여도 옮기는 값은 스크롤을 따라 바뀐다
      const pushes = pushOffset < maxScrollTop;
      if (rangeStart === rangeEnd && !pushes) return;

      const translateAt = (top: number) => {
        if (top <= rangeStart) return rangeStartTranslate;
        if (top >= rangeEnd) return rangeEndTranslate;
        return rangeStartTranslate - (top - rangeStart);
      };
      // 이동이 꺾이는 스크롤 값 — 따라가는 구간의 양 끝, 밀리기 시작하는 곳, 밀린 거리가 숨긴 거리를 다 채우는 곳
      const stops = [0, rangeStart, rangeEnd, maxScrollTop];
      if (pushes)
        stops.push(
          pushOffset,
          pushOffset - rangeStartTranslate,
          pushOffset - rangeEndTranslate,
        );
      const frames = stops
        .filter((top) => top >= 0 && top <= maxScrollTop)
        .sort((a, b) => a - b)
        .map((top) => ({
          transform: `translate3d(0px, ${toRendered(translateAt(top), top)}px, 0px)`,
          offset: top / maxScrollTop,
        }));

      try {
        trackingAnimation = root.animate(frames, {
          fill: "both",
          timeline: scrollTimeline,
        });
      } catch {
        scrollTimeline = undefined;
        applyTranslate(translateY);
        return;
      }
      trackingDirection = direction;
    };

    const clearSettleTimer = () => {
      if (settleTimer === undefined) return;
      clearTimeout(settleTimer);
      settleTimer = undefined;
    };

    const finishSettling = () => {
      if (isSettling) {
        isSettling = false;
        root.style.transition = settleTransition;
      }
      root.style.willChange = initialWillChange;
    };

    const cancelSettling = () => {
      if (!isSettling) return;
      const renderedTranslateY = readTranslate();
      finishSettling();
      applyTranslate(
        clamp(renderedTranslateY, computeMinTranslate(getScrollTop())),
      );
    };

    // 스크롤이 끝남 — 50% 를 기준으로 다 숨거나 다 드러난다
    const settle = () => {
      clearSettleTimer();
      syncTracking();
      isAtRest = true;
      restContentHeight = scrollContainer.scrollHeight;
      if (height === 0) return;

      if (mediaQuery.matches) {
        finishSettling();
        root.style.transition = initialTransition;
        applyTranslate(0);
        skipNextSettleAnimation = false;
        return;
      }

      // 머리 전체가 상자 안에 들어가지 않으면 스냅하지 않는다 — 손을 뗀 자리에 둔다(키보드 스크롤 뒤의 바로 스냅도 같다)
      if (headHeight >= visibleHeightOf(scrollContainer)) {
        finishSettling();
        skipNextSettleAnimation = false;
        return;
      }

      const visibleRatio = 1 + translateY / height;
      const minTranslate = computeMinTranslate(getScrollTop());
      const target =
        visibleRatio >= SNAP_THRESHOLD_RATIO ? 0 : clamp(-height, minTranslate);

      if (target === translateY) {
        finishSettling();
        skipNextSettleAnimation = false;
        return;
      }

      // 키보드로 스크롤한 뒤에는 움직임 없이 바로
      if (skipNextSettleAnimation) {
        finishSettling();
        root.style.transition = initialTransition;
        applyTranslate(target);
        skipNextSettleAnimation = false;
        return;
      }

      if (!isSettling) settleTransition = root.style.transition;
      const computedStyle = getComputedStyle(root);
      const computedTransition = computedStyle.transition;

      isSettling = true;
      root.style.willChange = "transform";
      root.style.transition = hasTransitionDuration(
        computedStyle.transitionDuration,
      )
        ? `${computedTransition}, ${SNAP_TRANSITION}`
        : SNAP_TRANSITION;
      applyTranslate(target);
    };

    const scheduleSettle = () => {
      if (supportsScrollEnd || isTouching) return;
      clearSettleTimer();
      settleTimer = setTimeout(settle, SCROLL_SETTLE_DELAY_MS);
    };

    // 영역의 높이 · 스크롤 상자 안 제자리를 잰다 — sticky · transform 을 잠시 걷고
    const measure = () => {
      const wasSettling = isSettling;
      syncTracking();
      cancelSettling();

      const previousPosition = root.style.position;
      const previousTransition = root.style.transition;
      const previousTransform = root.style.transform;
      const visibleRatio = height === 0 ? 1 : 1 + translateY / height;

      root.style.position = "relative";
      root.style.transition = "none";
      root.style.transform = "none";

      const rootRect = root.getBoundingClientRect();
      // 상자 윗변의 화면 위치 — 문서 스크롤이면 0(getBoundingClientRect 는 -scrollY 라 scrollTop 과 두 번 센다)
      const scrollViewportTop = host.viewportTop();
      const scrollTop = getScrollTop();
      // sticky top — relative 로 잴 때 그만큼 밀려 있고, 그만큼 일찍 붙는다(auto · 0 이면 SEED 그대로)
      const stickyTop = Number.parseFloat(getComputedStyle(root).top) || 0;
      const keep = keepRef?.current;
      height =
        keep && root.contains(keep)
          ? Math.max(0, keep.getBoundingClientRect().top - rootRect.top)
          : rootRect.height;
      headHeight = stickyTop + rootRect.height;
      naturalOffset =
        scrollTop +
        rootRect.top -
        stickyTop -
        scrollViewportTop -
        host.clientTop() -
        stickyTop;
      // 스크롤 상자에 바로 든 영역은 내용 끝까지 붙어 있어 밀리지 않는다
      const parent = root.parentElement;
      if (parent && parent !== scrollContainer) {
        const parentStyle = getComputedStyle(parent);
        const px = (value: string) => Number.parseFloat(value) || 0;
        pushOffset =
          scrollTop +
          parent.getBoundingClientRect().bottom -
          px(parentStyle.paddingBottom) -
          px(parentStyle.borderBottomWidth) -
          scrollViewportTop -
          host.clientTop() -
          stickyTop -
          rootRect.height;
      } else pushOffset = Infinity;

      root.style.position = previousPosition;
      root.style.transition = previousTransition;
      root.style.transform = previousTransform;

      const nextTranslate = height === 0 ? 0 : -(1 - visibleRatio) * height;
      applyTranslate(clamp(nextTranslate, computeMinTranslate(scrollTop)));

      if (isAtRest) {
        previousScrollTop = scrollTop;
        restContentHeight = scrollContainer.scrollHeight;
      }
      if (wasSettling) settle();
    };

    // 스크롤하는 동안 — 거리를 1:1 로 따라간다
    const handleScroll = () => {
      const scrollTop = getScrollTop();
      if (isAtRest) {
        if (scrollContainer.scrollHeight !== restContentHeight) {
          measure();
          return;
        }
        // 다시 잴 때 이미 옮겨진 자리로 맞췄다
        if (scrollTop === previousScrollTop) return;
        isAtRest = false;
      }

      clearSettleTimer();
      cancelSettling();

      const scrollDelta = scrollTop - previousScrollTop;
      previousScrollTop = scrollTop;

      if (mediaQuery.matches) {
        stopTracking();
        finishSettling();
        applyTranslate(0);
        return;
      }

      root.style.willChange = "transform";
      translateY = clamp(
        translateY - scrollDelta,
        computeMinTranslate(scrollTop),
      );

      if (scrollTimeline && !skipNextSettleAnimation) {
        startTracking(Math.sign(scrollDelta), scrollTop);
      } else {
        stopTracking();
        applyTranslate(translateY);
      }
      scheduleSettle();
    };

    // 문서가 스크롤 상자일 땐 페이지 전체의 입력이 들린다 — 열린 시트 · 대화상자(셸 밖)에서 시작한 입력은 본문 스크롤이 아니다
    const handleInteractionStart = (event?: Event) => {
      if (event && !host.ownsInput(event)) return;
      clearSettleTimer();
      cancelSettling();
      syncTracking();
      skipNextSettleAnimation = false;
    };

    const handlePressStart = () => {
      isPressing = true;
    };

    // 떼면 끝난다. 창 밖에서 떼면 mouseup 이 오지 않으므로 키를 눌러도 끝난 것으로 본다(그 뒤 초점은 키보드 초점)
    const handlePressEnd = () => {
      isPressing = false;
    };

    const handleTouchStart = (event: Event) => {
      if (!host.ownsInput(event)) return;
      isTouching = true;
      handleInteractionStart();
    };

    const handleTouchEnd = () => {
      isTouching = false;
      if (!supportsScrollEnd) scheduleSettle();
    };

    // 숨은 영역 안으로 초점이 오면 바로 다 드러낸다. 남는 부분(keepRef)은 늘 보이므로 그 안의 초점은 드러낼 일이 아니다 — 드러내면
    // 누르는 사이(mousedown 초점 → mouseup) 남는 부분이 숨는 높이만큼 내려가 누른 칸에서 손이 벗어난다
    // 누르고 있는 동안 온 초점도 드러내지 않는다 — 눌린 것은 이미 보이는 것이고, 드러내면 같은 까닭으로 누름이 빗나간다
    const handleFocusIn = (event: FocusEvent) => {
      if (isPressing) return;
      if (
        event.target instanceof Node &&
        keepRef?.current?.contains(event.target)
      )
        return;
      clearSettleTimer();
      cancelSettling();
      stopTracking();
      previousScrollTop = getScrollTop();
      root.style.transition = initialTransition;
      root.style.willChange = initialWillChange;
      applyTranslate(0);
    };

    // 쓰는 쪽의 위치 보정 — 사람의 스크롤이 아니므로 숨김 정도는 그대로, 기준 위치만 옮긴다
    const handleSync = () => {
      const wasSettling = isSettling;
      clearSettleTimer();
      cancelSettling();
      syncTracking();
      stopTracking();
      previousScrollTop = getScrollTop();
      applyTranslate(clamp(translateY, computeMinTranslate(previousScrollTop)));
      if (wasSettling) settle();
    };

    // 키보드 스크롤 — 끝나면 움직임 없이 바로 스냅한다(칸 안의 글자 입력은 빼고)
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!SCROLL_KEYS.has(event.key)) return;
      if (
        !(event.target instanceof Node) ||
        !scrollContainer.contains(event.target) ||
        !host.ownsInput(event)
      )
        return;
      if (
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable ||
          /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName))
      ) {
        return;
      }
      skipNextSettleAnimation = true;
      cancelSettling();
      syncTracking();
    };

    const handleTransitionComplete = (event: TransitionEvent) => {
      if (event.target !== root || event.propertyName !== "transform") return;
      finishSettling();
    };

    // 모션 줄이기를 켜고 끄면 — 켜면 늘 보이고, 끄면 다시 잰다
    const handleReducedMotionChange = () => {
      clearSettleTimer();
      cancelSettling();
      stopTracking();
      finishSettling();
      root.style.transition = initialTransition;
      applyTranslate(0);
      previousScrollTop = getScrollTop();
      skipNextSettleAnimation = false;

      if (!mediaQuery.matches) measure();
    };

    measure();

    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(root);
    resizeObserver.observe(scrollContainer);
    // 담은 상자의 끝(pushOffset)은 목록이 늘거나 줄면 바뀐다
    if (root.parentElement) resizeObserver.observe(root.parentElement);
    if (keepRef?.current) resizeObserver.observe(keepRef.current);

    eventTarget.addEventListener("scroll", handleScroll, { passive: true });
    eventTarget.addEventListener("scrollend", settle);
    eventTarget.addEventListener("touchstart", handleTouchStart, {
      passive: true,
    });
    eventTarget.addEventListener("touchend", handleTouchEnd, {
      passive: true,
    });
    eventTarget.addEventListener("touchcancel", handleTouchEnd, {
      passive: true,
    });
    eventTarget.addEventListener("wheel", handleInteractionStart, {
      passive: true,
    });
    eventTarget.addEventListener(SCROLL_AUTO_HIDE_SYNC_EVENT, handleSync);
    root.addEventListener("mousedown", handlePressStart, true);
    root.ownerDocument.addEventListener("mouseup", handlePressEnd, true);
    root.ownerDocument.addEventListener("keydown", handlePressEnd, true);
    root.addEventListener("focusin", handleFocusIn);
    root.addEventListener("transitionend", handleTransitionComplete);
    root.ownerDocument.addEventListener("keydown", handleKeyDown);
    mediaQuery.addEventListener("change", handleReducedMotionChange);

    return () => {
      clearSettleTimer();
      stopTracking();
      resizeObserver.disconnect();
      eventTarget.removeEventListener("scroll", handleScroll);
      eventTarget.removeEventListener("scrollend", settle);
      eventTarget.removeEventListener("touchstart", handleTouchStart);
      eventTarget.removeEventListener("touchend", handleTouchEnd);
      eventTarget.removeEventListener("touchcancel", handleTouchEnd);
      eventTarget.removeEventListener("wheel", handleInteractionStart);
      eventTarget.removeEventListener(SCROLL_AUTO_HIDE_SYNC_EVENT, handleSync);
      root.removeEventListener("mousedown", handlePressStart, true);
      root.ownerDocument.removeEventListener("mouseup", handlePressEnd, true);
      root.ownerDocument.removeEventListener("keydown", handlePressEnd, true);
      root.removeEventListener("focusin", handleFocusIn);
      root.removeEventListener("transitionend", handleTransitionComplete);
      root.ownerDocument.removeEventListener("keydown", handleKeyDown);
      mediaQuery.removeEventListener("change", handleReducedMotionChange);
      root.style.transform = initialTransform;
      root.style.transition = initialTransition;
      root.style.willChange = initialWillChange;
    };
  }, [rootRef, scrollContainerRef, keepRef]);
}
