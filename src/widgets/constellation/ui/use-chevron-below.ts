import { useLayoutEffect, useState, type RefObject } from "react";

/*
 * 하늘 카드의 › 자리(웹 · 앱 같음). 이름 끝 글자와 › 를 한 덩어리로 두면 ① · ② 는 줄바꿈이 알아서 한다.
 *   ① 이름을 놓은 뒤 마지막 줄에 › 자리가 남으면 그 줄 끝 — 낱말이 끊긴 이름도 같다
 *   ② 남지 않으면 마지막 낱말을 › 와 함께 다음 줄로 — 둘이 한 줄에 들 때만
 *   ③ 그것도 안 되면 › 를 별빛 줄 끝으로 — 그냥 두면 이름의 끝 글자만 › 와 함께 다음 줄로 꺾인다
 */

/**
 * 이름을 본떠 [width] 폭(없으면 한 줄)에 그려 크기를 재고 바로 뺀다(그리기 전이라 보이지 않는다).
 * [tail] 은 끝 글자에 붙는 › 자리
 */
function measure(name: HTMLElement, text: string, tail = 0, width?: number) {
  const probe = name.cloneNode(false) as HTMLElement;
  const last = document.createElement("span");
  last.textContent = text.slice(-1);
  last.style.cssText = `white-space:nowrap;padding-right:${tail}px`;
  probe.append(text.slice(0, -1), last);
  probe.style.cssText = `position:absolute;visibility:hidden;max-width:none;${
    width === undefined
      ? "white-space:nowrap;width:max-content"
      : `width:${width}px`
  }`;
  name.after(probe);
  const rect = probe.getBoundingClientRect();
  probe.remove();
  return rect;
}

/** ③ 인가 — [row] 글 · 그림 줄(카드 안 폭), 이름은 `[data-hero-name]`, › 는 `[data-hero-chevron]` */
function chevronBelow(row: HTMLElement): boolean {
  const name = row.querySelector<HTMLElement>("[data-hero-name]");
  const chevron = row.querySelector<SVGElement>("[data-hero-chevron]");
  if (!name || !chevron) return false;
  const room = row.getBoundingClientRect().width;
  if (room <= 0) return false;
  const text = name.textContent ?? "";
  const tail =
    chevron.getBoundingClientRect().width +
    (parseFloat(getComputedStyle(chevron).marginLeft) || 0);
  const lastWord = text.split(/\s+/).pop() ?? "";
  if (measure(name, lastWord, tail).width <= room) return false;
  // 마지막 낱말 + › 가 카드보다 넓다 — › 를 붙여도 줄이 늘지 않으면 마지막 줄에 자리가 남은 것(①)
  return (
    measure(name, text, tail, room).height > measure(name, text, 0, room).height
  );
}

/** 카드 폭 · 글자 크기 · 웹폰트 · 이름이 바뀔 때마다 다시 잰다. 재는 값이 › 의 자리를 따르지 않아 오가지 않는다 */
export function useChevronBelow(
  ref: RefObject<HTMLElement | null>,
  label: string,
): boolean {
  const [below, setBelow] = useState(false);
  useLayoutEffect(() => {
    const row = ref.current;
    if (!row) return;
    let live = true;
    const judge = () => {
      if (live) setBelow(chevronBelow(row));
    };
    judge();
    const resize =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(judge);
    resize?.observe(row);
    const name = row.querySelector("[data-hero-name]");
    if (name) resize?.observe(name);
    void document.fonts?.ready.then(judge);
    return () => {
      live = false;
      resize?.disconnect();
    };
  }, [ref, label]);
  return below;
}
