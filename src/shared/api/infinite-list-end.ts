import * as React from "react";
import {
  onlineManager,
  type UseInfiniteQueryResult,
} from "@tanstack/react-query";

import { isOfflineFailure } from "./offline-failure";

/*
 * 무한 목록(useInfiniteQuery)을 목록 끝(InfiniteListEnd)의 props 로 옮긴다 — groo-design#342 · infinite-list.yaml.
 *
 *   status    다음 쪽 실패면 error(그 쪽을 다시 받는 동안에도 — 글 · 버튼 그대로) · 다음 쪽이 있거나 받는 중이면 loading · 아니면 end
 *   offline   다음 쪽 실패가 연결 없음이면 true — Result Section 과 같은 판정(isOfflineFailure, result-section.md "연결 없음")
 *   retrying  다음 쪽 실패인 채 그 쪽을 다시 받는 중 — 버튼에 로딩(retryButton "누르면 그 쪽을 다시 받는다(로딩을 건다)")
 *   onRetry · onReachEnd   다음 쪽을 받는다(받는 중이면 거듭 부르지 않는다)
 *
 * 망이 돌아오면 — 연결 없음으로 다음 쪽을 못 받은 채면 [다시 시도] 를 저절로 한 번 누른다(받는 쪽은 다음 쪽 · 그림은 누를 때와 같다:
 * 실패 글 그대로 + 버튼 로딩). 이미 받은 쪽은 다시 받지 않는다 — 공용 refetchOnReconnect 가 목록 끝 질의(LIST_END_META)의 다음 쪽
 * 실패를 빼고, 여기서 다음 쪽만 받는다(app/providers/query-client.ts). 서버가 답한 실패 · "connect" 는 저절로 다시 받지 않는다.
 */

type InfiniteLike = Pick<
  UseInfiniteQueryResult<unknown, unknown>,
  | "status"
  | "error"
  | "hasNextPage"
  | "isFetching"
  | "isFetchingNextPage"
  | "isFetchNextPageError"
  | "fetchNextPage"
>;

export type InfiniteListEndState = {
  status: "loading" | "error" | "end";
  offline: boolean;
  retrying: boolean;
  onRetry: () => void;
  onReachEnd: () => void;
};

export function useInfiniteListEnd(q: InfiniteLike): InfiniteListEndState {
  const failed = q.isFetchNextPageError;
  const offline =
    failed && isOfflineFailure({ status: q.status, error: q.error });
  const fetchNextRef = React.useRef(q.fetchNextPage);
  React.useEffect(() => {
    fetchNextRef.current = q.fetchNextPage;
  });

  // 연결 없음으로 다음 쪽을 못 받은 채 쉬고 있으면 망이 돌아오기를 기다린다 — 돌아오면 다음 쪽을 한 번 받는다
  const waitOnline = offline && !q.isFetching;
  React.useEffect(() => {
    if (!waitOnline) return;
    return onlineManager.subscribe((online) => {
      if (online) void fetchNextRef.current();
    });
  }, [waitOnline]);

  return {
    status: failed
      ? "error"
      : q.isFetchingNextPage || q.hasNextPage
        ? "loading"
        : "end",
    offline,
    retrying: failed && q.isFetchingNextPage,
    onRetry: () => void q.fetchNextPage(),
    onReachEnd: () => {
      if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage();
    },
  };
}
