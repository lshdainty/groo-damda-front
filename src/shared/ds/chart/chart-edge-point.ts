import * as React from "react";
import { usePlotArea } from "recharts";

/*
 * 선 · 영역 차트의 첫 점 · 끝 점은 그리는 자리의 끝에 걸쳐 서서 바깥쪽 절반이 자리 밖이다. recharts 는 그리는 자리 안만 짚은 것으로 받아,
 * 끝 점의 오른쪽을 누르면 툴팁이 뜨지 않고 떠 있던 것도 닫혔다. 그리는 자리 둘레 22(누르는 자리 44 의 절반)까지는 끝을 짚은 것으로 본다 —
 * 그림은 그대로다(앱 p_chart_cartesian 의 `_PlotTouch` 와 같다).
 */
export const CHART_EDGE_TOUCH = 22;

/** 그리는 자리 — 차트(.recharts-wrapper) 왼쪽 위에서 잰 px */
export type PlotBox = { x: number; y: number; width: number; height: number };

/** 차트 안에서 그리는 자리를 읽어 밖([intoRef])으로 건넨다 — 아무것도 그리지 않는다 */
export function PlotArea({
  intoRef,
}: {
  intoRef: React.RefObject<PlotBox | null>;
}) {
  const plot = usePlotArea();
  React.useLayoutEffect(() => {
    intoRef.current = plot ?? null;
    return () => {
      intoRef.current = null;
    };
  }, [intoRef, plot]);
  return null;
}

/** 그리는 자리 밖이지만 둘레 22 안을 짚었으면 가장 가까운 끝의 화면 좌표, 아니면 null(그대로 둔다) */
export function edgePoint(
  at: { clientX: number; clientY: number },
  wrapper: HTMLElement,
  plot: PlotBox | null,
): { clientX: number; clientY: number } | null {
  if (!plot) return null;
  const rect = wrapper.getBoundingClientRect();
  // 라이브러리와 같은 셈 — CSS 로 키운 차트는 그 배율만큼 나눈다
  const scaleX = wrapper.offsetWidth > 0 ? rect.width / wrapper.offsetWidth : 1;
  const scaleY =
    wrapper.offsetHeight > 0 ? rect.height / wrapper.offsetHeight : 1;
  const x = (at.clientX - rect.left) / scaleX;
  const y = (at.clientY - rect.top) / scaleY;
  // 라이브러리는 자리를 정수로 반올림해 잰다 — 끝이 소수여도 안에 들게 안쪽 정수로
  const left = Math.ceil(plot.x);
  const right = Math.floor(plot.x + plot.width);
  const top = Math.ceil(plot.y);
  const bottom = Math.floor(plot.y + plot.height);
  const nearX = Math.min(Math.max(x, left), right);
  const nearY = Math.min(Math.max(y, top), bottom);
  if (nearX === x && nearY === y) return null;
  if (
    Math.abs(nearX - x) > CHART_EDGE_TOUCH ||
    Math.abs(nearY - y) > CHART_EDGE_TOUCH
  )
    return null;
  // 브라우저는 만든 이벤트의 좌표를 정수로 버린다 — 상자가 소수 자리에 서도 자리 안에 들게 안쪽으로 맞춘다
  const inside = (v: number, near: number, client: number, edge: number) =>
    v < near ? Math.ceil(edge) : v > near ? Math.floor(edge) : client;
  return {
    clientX: inside(x, nearX, at.clientX, rect.left + nearX * scaleX),
    clientY: inside(y, nearY, at.clientY, rect.top + nearY * scaleY),
  };
}
