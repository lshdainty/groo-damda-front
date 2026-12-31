import { useSyncExternalStore } from "react";
import { format } from "date-fns";

/** 지금(기기 시계)을 분까지 — `yyyy-MM-ddTHH:mm`. 폼의 날짜 · 시각 칸과 같은 꼴이다 */
export const minuteKey = (at: Date = new Date()): string =>
  format(at, "yyyy-MM-dd'T'HH:mm");

const MINUTE_MS = 60_000;

const subscribe = (onChange: () => void): (() => void) => {
  let timer: ReturnType<typeof setTimeout>;
  // 다음 분의 첫머리에 한 번 — 몇 초마다 물으면 그만큼 늦게 바뀐다
  const arm = () => {
    timer = setTimeout(tick, MINUTE_MS - (Date.now() % MINUTE_MS));
  };
  const tick = () => {
    clearTimeout(timer);
    onChange();
    arm();
  };
  // 뒤에 있던 탭 · 잠들었던 기기는 타이머가 밀린다 — 돌아오는 순간 바로 맞춘다
  const onVisible = () => {
    if (document.visibilityState === "visible") tick();
  };
  arm();
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("focus", tick);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("focus", tick);
  };
};

/**
 * 흐르는 지금(분까지) — 분이 바뀌는 순간, 그리고 탭 · 창으로 돌아온 순간 바뀐다.
 *
 * 상대시각("3분 전")을 위한 `useNow` 와 따로 둔다: 그쪽은 30초마다 보아 최대 30초 늦다. 여기는 칸에 보이는 시각이
 * 저장될 시각이라 분이 바뀌면 바로 따라가야 한다.
 */
export function useMinuteKey(): string {
  return useSyncExternalStore(subscribe, () => minuteKey());
}
