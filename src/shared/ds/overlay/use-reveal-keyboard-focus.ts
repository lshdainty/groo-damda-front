import * as React from "react";

import { readKeyboardViewport, revealFocused } from "./use-keyboard-viewport";

/*
 * 마지막 입력이 키보드였나 — 키를 누르면 켜지고 마우스 · 손가락을 누르면 꺼진다. 문서에 한 번만 건다.
 * `:focus-visible` 로 가르지 않는다 — 글 입력 칸은 마우스로 눌러도 `:focus-visible` 이라, 걸면 칸을 누르는 순간 본문이
 * 움직여 누른 자리가 달라진다(mousedown 에 초점 → mouseup 이 다른 칸).
 */
let keyboardModality = false;
let installed = false;

function installModality() {
  if (installed || typeof document === "undefined") return;
  installed = true;
  document.addEventListener(
    "keydown",
    (event) => {
      if (!event.metaKey && !event.ctrlKey && !event.altKey) {
        keyboardModality = true;
      }
    },
    true,
  );
  const pointer = () => {
    keyboardModality = false;
  };
  document.addEventListener("pointerdown", pointer, true);
  document.addEventListener("mousedown", pointer, true);
}

/**
 * 키보드로 옮긴 초점 칸을 본문 스크롤 칸 안에 드러낸다 — Bottom Sheet · Dialog · Side Panel 본문이 건다.
 *
 * 모달은 초점을 가두고 처음 ↔ 끝을 돈다(Radix FocusScope `loop`). 그 넘김은 Radix 가 직접 `focus({ preventScroll: true })`
 * 로 옮겨 브라우저가 스크롤하지 않는다 — 머리 닫기에서 Shift+Tab 으로 본문 마지막 칸에 넘어가면 그 칸이 칸 밖에 숨은 채
 * 초점을 받았다(바닥 단추가 없는 조회 시트 · 대화상자 · 옆 패널). DESIGN.md "화면 키보드" 초점 칸 전체 보이게 · WCAG 2.4.11.
 *
 * - 본문 focusin 다음 프레임에, 칸 전체가 본문의 보이는 칸(scroll-padding — 끝 흐림 없는 본문 위 4, 끝 흐림
 *   위 20 · 아래 80 — 을 뺀 안쪽) 밖이면 가까운 쪽 끝까지만 본문을 스크롤한다(`revealFocused` — 키보드 규칙과 같은 셈).
 *   이미 보이면 움직이지 않는다.
 * - 칸 전체는 초점 요소가 Field 안이면 그 Field 한 벌(머리 라벨 · 필수 표시 · 보조 액션 → 입력 → 꼬리 설명 · 오류 · 글자 수)
 *   이다. Field 가 보이는 칸보다 크면(긴 Textarea) 입력 요소로 되돌린다. 넘김뿐 아니라 보통 Tab · Shift+Tab 도 같다 —
 *   브라우저는 입력 요소만 보이게 스크롤해 라벨이 머리 밑에 남으므로, 그 뒤 프레임에 Field 기준으로 마저 맞춘다.
 * - `scrollIntoView` 를 쓰지 않는다 — 본문만이 아니라 잠긴 문서 · 보이는 영역까지 움직인다(use-keyboard-viewport 와 같은 까닭).
 * - 키보드로 옮긴 초점만 — 마우스 · 손가락으로 누른 초점은 본문을 움직이지 않는다(위 keyboardModality).
 * - 화면 키보드가 떠 있으면 손대지 않는다 — 그때는 useKeyboardViewport 가 초점 칸을 드러내고, 넣은 스크롤을 기억해 키보드가
 *   내려갈 때 되돌린다. 여기서 먼저 움직이면 그 기억에서 빠진다.
 */
export function useRevealKeyboardFocus(
  ref: React.RefObject<HTMLElement | null>,
) {
  React.useEffect(() => {
    installModality();
    const body = ref.current;
    if (!body) return;
    let frame = 0;
    const onFocusIn = () => {
      if (!keyboardModality) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (readKeyboardViewport()) return;
        revealFocused(body, body);
      });
    };
    body.addEventListener("focusin", onFocusIn);
    return () => {
      body.removeEventListener("focusin", onFocusIn);
      cancelAnimationFrame(frame);
    };
  }, [ref]);
}
