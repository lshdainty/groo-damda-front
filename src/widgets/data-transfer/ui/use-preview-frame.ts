// 다른 내용을 받는 동안의 고정 틀(skeleton.md "다른 내용을 받을 때") — 내보내기 미리보기에서 가리기를 바꿔 옛 값을 지운 순간,
// 지금 보이는 표의 열 폭 · 가로로 민 자리(768 이상)와 목록 줄의 높이(767 이하)를 재어 새 값이 올 때까지 지킨다.
// 새 값이 온 뒤 그 내용에 맞춰 한 번 바뀌는 것은 괜찮다(판정). 기다리는 중에 폭이나 글자 크기가 바뀌면 잰 값은 버린다 —
// 그때의 틀은 이미 다른 틀이다.
import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** 지운 순간의 목록 줄 하나 — 높이(버렸으면 없다)와 설명이 있었는지(크기와 상관없는 줄의 꼴이라 버리지 않는다) */
export interface PreviewRowFrame {
  height?: number;
  detail: boolean;
}

/** 지운 순간 잰 틀 — 잰 표(탭)의 type, 열 폭, 목록 줄. 숨은 탭은 재지 않는다 */
export interface PreviewFrame {
  type: string;
  cols: number[];
  rows: PreviewRowFrame[];
}

/** 목록 줄의 표식 — 줄 높이를 잴 때 찾는다 */
export const PREVIEW_ROW_SECTION = "export-preview-row";

const activePanel = (region: HTMLElement | null) =>
  region?.querySelector<HTMLElement>(
    '[role="tabpanel"][data-state="active"]',
  ) ?? null;
const tableBox = (region: HTMLElement | null) =>
  activePanel(region)?.querySelector<HTMLElement>('[data-slot="table"]') ??
  null;
// 잰 때의 폭 · 글자 크기 — 둘 중 하나라도 바뀌면 잰 값을 버린다
const basisOf = (region: HTMLElement | null) => ({
  width: region?.getBoundingClientRect().width ?? 0,
  font: getComputedStyle(document.documentElement).fontSize,
});

/**
 * @param waiting 다시 받는 중(옛 값을 지웠다) — 끝나면 잰 틀은 쓰지 않는다
 * @param content 보이는 내용 — 바뀔 때(지운 순간 · 응답) 가로로 민 자리를 되돌린다(표가 새로 그려져 0 으로 돌아가므로)
 * @param activeType 보고 있는 표(탭)의 type — 다른 탭의 가로 자리를 옮겨 쓰지 않는다
 */
export function usePreviewFrame(
  waiting: boolean,
  content: unknown,
  activeType: string | null,
) {
  const regionRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<PreviewFrame | null>(null);
  const keepScroll = useRef<{ type: string; left: number } | null>(null);
  const basis = useRef<ReturnType<typeof basisOf> | null>(null);

  const live = waiting ? frame : null;

  /** 옛 값을 지우기 직전에 부른다 — 지금 보이는 표(탭)를 잰다. 이미 기다리는 중이면 처음 잰 틀을 그대로 쓴다(줄은 벌써 스켈레톤이다) */
  const measure = (type: string) => {
    if (live) return;
    const region = regionRef.current;
    const panel = activePanel(region);
    const box = tableBox(region);
    setFrame({
      type,
      cols: box
        ? [...box.querySelectorAll("thead th")].map(
            (th) => th.getBoundingClientRect().width,
          )
        : [],
      rows: panel
        ? [
            ...panel.querySelectorAll(
              `[data-section="${PREVIEW_ROW_SECTION}"]`,
            ),
          ].map((li) => ({
            height: li.getBoundingClientRect().height,
            detail: li.querySelector('[data-slot="list-detail"]') !== null,
          }))
        : [],
    });
    keepScroll.current = box ? { type, left: box.scrollLeft } : null;
    basis.current = basisOf(region);
  };

  // 가로로 민 자리 — 지운 순간 · 응답 뒤 표가 새로 그려질 때 되돌린다. 기다리는 동안 더 밀면 그 자리를 따라가고, 응답 뒤 한 번 되돌리고 놓는다
  useLayoutEffect(() => {
    const box = tableBox(regionRef.current);
    const keep = keepScroll.current;
    if (box && keep && keep.type === activeType && box.scrollLeft !== keep.left)
      box.scrollLeft = keep.left;
    if (!waiting) {
      keepScroll.current = null;
      return;
    }
    if (!box || !activeType) return;
    const follow = () => {
      keepScroll.current = { type: activeType, left: box.scrollLeft };
    };
    box.addEventListener("scroll", follow, { passive: true });
    return () => box.removeEventListener("scroll", follow);
  }, [waiting, content, activeType]);

  // 기다리는 중에 폭 · 글자 크기가 바뀌면 잰 값을 버린다
  useEffect(() => {
    if (!live) return;
    const region = regionRef.current;
    const check = () => {
      const was = basis.current;
      const now = basisOf(region);
      if (!was || was.width !== now.width || was.font !== now.font) {
        basis.current = now;
        setFrame({
          type: live.type,
          cols: [],
          rows: live.rows.map(({ detail }) => ({ detail })),
        });
        keepScroll.current = null;
      }
    };
    window.addEventListener("resize", check);
    const ro =
      typeof ResizeObserver === "function" ? new ResizeObserver(check) : null;
    if (region) ro?.observe(region);
    return () => {
      window.removeEventListener("resize", check);
      ro?.disconnect();
    };
  }, [live]);

  return { regionRef, frame: live, measure };
}
