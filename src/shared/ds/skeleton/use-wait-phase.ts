import * as React from "react";

import { LOADING_TIMING } from "./skeleton-variants";

// 기다린 시간 — 시간표는 skeleton-variants.ts 의 LOADING_TIMING(skeleton.yaml 의 region)

export type WaitPhase = "quiet" | "waiting" | "slow";

// pending 이 이어진 시간 — 0 ~ 1초 quiet · 1초 ~ waiting · 5초 ~ slow. pending 이 아니면 quiet, 다시 pending 이 되면 처음부터 센다.
// restart 가 바뀌어도 처음부터 센다 — pending 이 끊기지 않은 채 기다리는 대상이 바뀌는 때(서버 검색이 새 검색어를 보낸 때)
// 영역을 직접 짤 때 쓴다(LoadingRegion 도 이것으로 센다)
//
// 연결이 없다고 확실할 때(navigator.onLine === false)는 5초 "평소보다 오래 걸리고 있어요." 를 두지 않는다 — 오래 걸리는 것이
// 아니라 연결이 없는 것이고, 요청 예산이 약 3초에 실패로 끝낸다(shared/api request-budget, 디자인시스템 판정 2026-12-06).
// 5초가 지나 오프라인이면 waiting 그대로, 기다리는 중에 오프라인이 되면 slow 를 걷고, 5초가 지난 뒤 망이 돌아오면 slow 다
const offline = (): boolean =>
  typeof navigator !== "undefined" && navigator.onLine === false;

export function useWaitPhase(pending: boolean, restart?: unknown): WaitPhase {
  const [phase, setPhase] = React.useState<WaitPhase>("quiet");
  const [counting, setCounting] = React.useState({ pending, restart });
  // pending · restart 가 바뀐 그 렌더에서 바로 처음으로 — 지난 기다림의 slow 가 한 번이라도 보이지 않게
  if (counting.pending !== pending || !Object.is(counting.restart, restart)) {
    setCounting({ pending, restart });
    setPhase("quiet");
  }
  React.useEffect(() => {
    if (!pending) return;
    let late = false;
    const show = window.setTimeout(
      () => setPhase("waiting"),
      LOADING_TIMING.showAfter,
    );
    const slow = window.setTimeout(() => {
      late = true;
      if (!offline()) setPhase("slow");
    }, LOADING_TIMING.slowAfter);
    const onOffline = () =>
      setPhase((now) => (now === "slow" ? "waiting" : now));
    const onOnline = () => {
      if (late) setPhase("slow");
    };
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(slow);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [pending, restart]);
  return pending ? phase : "quiet";
}
