import { useState } from "react";

/**
 * 첫 진입 스켈레톤을 그릴 때인가 — 처음 받기가 끝나기 전(받기 · 실패 둘 다 끝)까지만 true, 한 번 끝나면 다시 켜지지 않는다
 * (달 옮기기 · 다시 받기의 기다림은 화면 안 영역이 그린다).
 *
 * 가계부 몸통(ExpenseMobile · ExpenseDesktop)이 **자기 질의를 받은 채로** 스켈레톤을 그린다. 예전에는 페이지가 따로 질의를 받으며
 * 스켈레톤을 그리다 끝나면 몸통으로 바꿔 그렸는데, 새로 붙은 관찰자는 값 없이 실패한 질의를 붙자마자 다시 받고(react-query
 * retryOnMount) 페이지가 받지 않던 이체 · 지난달 요약은 그제야 받기 시작해 — 오프라인이면 약 3초 기다림이 한 번 더 돌아 실패가 약
 * 6초에 왔다(QA 2026-12-06). 관찰자를 바꾸지 않으면 다른 탭처럼 약 3초에 한 번 실패한다.
 */
export function useFirstLoad(loading: boolean): boolean {
  const [done, setDone] = useState(!loading);
  // 받기가 끝나면 렌더 중에 바로 — 스켈레톤 한 장이 더 그려지지 않게(React 권장 꼴)
  if (!loading && !done) setDone(true);
  return loading && !done;
}
