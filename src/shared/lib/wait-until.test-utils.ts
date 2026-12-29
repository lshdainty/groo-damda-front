// 시험용 — 정해 둔 실시간(setTimeout N)만큼 자는 대신, 기대한 상태가 설 때까지 기다린다.
//   고정 대기는 기계가 바쁘면 깨진다: 디바운스 → 받기 → 그리기, 휠 미끄럼(rAF) → 멈춤 판정처럼 타이머가 사슬로 이어지면
//   앞 고리가 늦게 돈 만큼 뒤 고리가 밀리는데, 시험의 잠은 처음 정한 때에 깨어 결과가 서기 전에 본다(#829 의 휠 시험).
//   그래서 act 안에서 짧게(기본 20ms) 자며 조건을 다시 보고, 서면 바로 돌아온다. 넘쳐도(기본 5초) 던지지 않는다 —
//   뒤따르는 expect 가 무엇이 어긋났는지 말하게 둔다. 부르는 쪽은 반드시 같은 조건을 expect 로 다시 확인한다.
//   "아무 일도 일어나지 않는다" 를 보는 부정 대기는 이것으로 바꿀 수 없다(설 조건이 없다) — 그 자리는 고정 대기를 둔다.
import { act } from "react";

export interface WaitUntilOptions {
  /** 기다리는 최대 시간(ms) — 기본 5000 */
  timeout?: number;
  /** 다시 보는 간격(ms) — 기본 20 */
  interval?: number;
}

/** [cond] 가 참이 될 때까지 act 안에서 기다린다. 섰으면 true, 넘쳤으면 false */
export async function waitUntil(
  cond: () => boolean,
  { timeout = 5000, interval = 20 }: WaitUntilOptions = {},
): Promise<boolean> {
  const until = performance.now() + timeout;
  while (!cond()) {
    if (performance.now() >= until) return false;
    await act(async () => {
      await new Promise((r) => setTimeout(r, interval));
    });
  }
  return true;
}
