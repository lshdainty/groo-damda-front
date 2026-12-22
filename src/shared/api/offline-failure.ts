import * as React from "react";
import { QueryClientContext, type QueryClient } from "@tanstack/react-query";

import { networkFailure } from "./base";

/*
 * 연결 없음 실패 — 화면 안 실패의 글과 망 복귀 뒤 저절로 다시 부르기를 한 판정으로 가른다(result-section.md "연결 없음").
 *
 * - 저절로 다시 부르기: QueryClient 의 refetchOnReconnect 가 이 판정을 쓴다(app/providers/query-client.ts). 웹은 networkMode
 *   "always" 라 react-query 기본값이 false 다 — 연결 없음으로 실패한 질의만 망이 돌아오면 다시 받는다. 서버가 답한 실패(4xx · 5xx)와
 *   "connect"(온라인인데 서버에 못 닿음)는 다시 받지 않는다.
 * - 글: Result Section 의 실패(kind="failure")가 떠 있는 동안 화면이 보는 질의 가운데 연결 없음 실패가 있으면 설명만
 *   "인터넷 연결을 확인하고 다시 시도해주세요." 로 바꾼다 — 제목은 그 자리 제목 그대로다.
 *
 * Result Section 은 오류 객체를 받지 않는다(화면이 isError 로 실패 자리를 고를 뿐) — 그래서 글은 공용 QueryCache 에서
 * "지금 관찰 중인 질의 가운데 연결 없음 실패가 있는가" 를 본다. 같은 화면의 실패들은 같은 망에서 났으므로 이 판정이 곧 그 자리의
 * 판정이다. 연결이 있는데 서버가 죽은 실패(5xx · connect)는 networkFailure 가 offline 으로 보지 않으므로 연결 글이 나오지 않는다.
 */

/** 이 질의 상태가 연결 없음 실패인가 — 글과 저절로 다시 부르기가 함께 쓰는 하나의 판정 */
export const isOfflineFailure = (state: {
  status: string;
  error: unknown;
}): boolean =>
  state.status === "error" && networkFailure(state.error) === "offline";

/** 지금 화면이 보는(관찰자가 있는) 질의 가운데 연결 없음 실패가 있는가 */
const hasObservedOfflineFailure = (client: QueryClient | undefined): boolean =>
  client
    ?.getQueryCache()
    .getAll()
    .some((q) => q.getObserversCount() > 0 && isOfflineFailure(q.state)) ??
  false;

const noop = () => {};

/**
 * 실패 자리가 떠 있는 동안(active) 연결 없음 실패인지 — QueryCache 와 브라우저 online · offline 을 따라 다시 판단한다.
 * QueryClientProvider 밖(데모 · 단독 시험)이면 늘 false 다.
 */
export function useOfflineFailureShown(active: boolean): boolean {
  const client = React.useContext(QueryClientContext);
  const subscribe = (onChange: () => void) => {
    if (!active || !client) return noop;
    const off = client.getQueryCache().subscribe(onChange);
    window.addEventListener("online", onChange);
    window.addEventListener("offline", onChange);
    return () => {
      off();
      window.removeEventListener("online", onChange);
      window.removeEventListener("offline", onChange);
    };
  };
  const snapshot = () => active && hasObservedOfflineFailure(client);
  return React.useSyncExternalStore(subscribe, snapshot, () => false);
}
