import * as React from "react";

/** Fragment 를 펼친 자식들 — null · false 는 빠지고 key 는 처음 자리로 정해져, 차례를 바꿔도 같은 자식이다 */
function flatten(children: React.ReactNode): React.ReactNode[] {
  return React.Children.toArray(
    React.Children.map(children, (child) =>
      React.isValidElement<{ children?: React.ReactNode }>(child) &&
      child.type === React.Fragment
        ? flatten(child.props.children)
        : child,
    ),
  );
}

/** 보이는 줄 — 위에서 아래로, 한 줄 안은 왼쪽에서 오른쪽으로. 값은 els 의 번호다 */
function visibleLines(els: HTMLElement[]): number[][] {
  const boxes = els
    .map((el, i) => ({ i, rect: el.getBoundingClientRect() }))
    .sort((a, b) => a.rect.top - b.rect.top);
  const lines: (typeof boxes)[] = [];
  let bottom = 0;
  for (const box of boxes) {
    const last = lines[lines.length - 1];
    if (last && (box.rect.height === 0 || box.rect.top < bottom)) {
      last.push(box);
      bottom = Math.max(bottom, box.rect.bottom);
    } else {
      lines.push([box]);
      bottom = box.rect.bottom;
    }
  }
  return lines.map((line) =>
    line.sort((a, b) => a.rect.left - b.rect.left).map((box) => box.i),
  );
}

const sameOrder = (a: number[] | null, b: number[] | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.length === b.length &&
    a.every((v, i) => v === b[i]));

/**
 * 줄바꿈 거꾸로(flex-wrap-reverse)로 쌓이는 바닥의 Tab · 낭독 차례를 보이는 차례(위 → 아래, 왼쪽 → 오른쪽)에 맞춘다.
 * CSS 만으로 쌓으면 DOM 은 [취소] [확정] 그대로라 초점이 아래에서 위로 간다.
 *
 * - 쌓였는지는 그려진 자리를 재서 안다 — 그릴 때마다, 그리고 바닥의 크기가 바뀔 때마다(글자 크기 · 폭).
 * - 바꾸는 것은 DOM 차례뿐이다. 바꾼 동안에는 버튼마다 CSS `order` 로 처음 차례를 적어 두므로 쌓는 판정과 놓이는 자리는 CSS 가
 *   하던 그대로고, 다시 재기 전에도 화면은 움직이지 않는다.
 * - key 를 지킨 채 자리만 바꿔 버튼이 새로 만들어지지 않는다 — 로딩 · 막힘이 남고, 옮기는 동안 놓친 초점은 React 가 같은 버튼에
 *   되돌린다.
 */
export function useVisualOrder(children: React.ReactNode) {
  const ref = React.useRef<HTMLDivElement>(null);
  const items = flatten(children);
  const count = items.length;
  // 바꾼 차례(처음 자리 번호의 줄) — 처음 차례 그대로면 null
  const [order, setOrder] = React.useState<number[] | null>(null);
  const applied = order?.length === count ? order : null;

  const sync = () => {
    const box = ref.current;
    if (!box) return;
    const els = [...box.children] as HTMLElement[];
    const natural = items.map((_, i) => i);
    // 아무것도 그리지 않는 자식(시트의 [취소])이 있으면 요소와 자식이 하나씩 맞지 않는다 — 그때는 통째로 뒤집기만 한다
    const matched = els.length === count;
    const ranks = !applied
      ? els.map((_, i) => i)
      : matched
        ? applied
        : els.map((_, i) => els.length - 1 - i);
    els.forEach((el, i) => {
      el.style.order = applied ? String(ranks[i] ?? i) : "";
    });

    const lines = visibleLines(els);
    let next: number[] = natural;
    if (lines.length > 1) {
      if (matched) next = lines.flat().map((i) => ranks[i] ?? i);
      else if (lines.every((line) => line.length === 1))
        next = [...natural].reverse();
    }
    const value = sameOrder(next, natural) ? null : next;
    setOrder((prev) => (sameOrder(prev, value) ? prev : value));
  };

  const syncRef = React.useRef(sync);
  React.useLayoutEffect(() => {
    syncRef.current = sync;
    sync();
  });
  // 쌓이고 풀리면 바닥의 높이가 바뀐다 — 버튼을 따로 보지 않아도 된다
  React.useEffect(() => {
    const box = ref.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => syncRef.current());
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  return { ref, children: applied ? applied.map((i) => items[i]) : items };
}
