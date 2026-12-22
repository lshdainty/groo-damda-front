/*
 * 처음 불러오기가 실패했는가 — 화면을 실패 자리(Result Section · BandFailure)로 바꿀 때 이것으로 가른다(I-wrap-b2b 2-0, 앱 loadFailed 와 같은 뜻).
 *
 * react-query 의 `isError` 는 받아 둔 데이터가 남아 있어도 켜진다(포커스 갱신 · 무효화 뒤 다시 받기가 실패하면).
 * 그때 보던 내용을 실패 자리로 바꾸지 않는다 — 내용은 그대로 두고 공용 스낵바 "새로 고치지 못했어요." 가 알린다
 * (app/providers/RefreshFailureNotice). **값이 하나도 없을 때만** 실패 자리다.
 *
 * 실패 자리에서 다시 부르는 동안도 실패 자리다 — [다시 시도] 를 누르든 망이 돌아와 저절로 다시 부르든(refetchOnReconnect) 실패를
 * 그대로 두고 [다시 시도] 버튼에 로딩을 건 뒤 결과로 간다(skeleton.md "다시 시도" · result-section.md, 앱과 같다). 스켈레톤을 거치지 않는다.
 * react-query 는 값이 없는 질의를 다시 부르면 status 를 pending · error 를 null 로 되돌린다(query-core `fetchState`) — `isError` 만
 * 보면 실패 자리가 스켈레톤으로 바뀐다. 그래서 "이 화면에 붙은 뒤 실패한 적이 있고(`isFetchedAfterMount` — 값이 없으면 곧 실패 횟수가
 * 붙은 뒤 늘었다는 뜻) 지금 다시 받는 중" 을 실패로 본다.
 *
 * `errorUpdateCount > 0` 이 아니라 `isFetchedAfterMount` 로 보는 까닭: 실패가 캐시에 남은 질의(gcTime 안)로 화면에 다시 들어오면 그
 * 불러오기는 새 불러오기다 — 스켈레톤이어야 한다(앱도 화면을 다시 열면 새로 받는다). `errorUpdateCount` 는 질의의 평생 횟수라 그때도
 * 0 보다 커서 들어오자마자 "실패 + 버튼 로딩" 을 그렸다.
 */

/** 실패 판정이 읽는 질의 상태 — react-query 결과(useQuery · useInfiniteQuery)가 그대로 맞는다 */
export interface LoadState {
  data?: unknown;
  isError: boolean;
  isFetching: boolean;
  /** 이 관찰자가 붙은 뒤 받기가 한 번이라도 끝났는가(성공이든 실패든) */
  isFetchedAfterMount: boolean;
}

/** [다시 시도] 가 다시 부를 수 있는 질의 */
export interface RetryableQuery extends LoadState {
  refetch: () => Promise<unknown>;
}

/** 실패 자리에서 다시 받는 중인가 — [다시 시도] 버튼의 로딩 */
export const retryingFailure = (q: LoadState): boolean =>
  q.data === undefined &&
  !q.isError &&
  q.isFetching === true &&
  q.isFetchedAfterMount === true;

/** 실패 자리를 그리는가 — 값이 없고 실패했거나, 실패 자리에서 다시 받는 중 */
export const loadFailed = (q: LoadState): boolean =>
  q.data === undefined && (q.isError === true || retryingFailure(q));

/**
 * 실패 자리 하나가 맡는 질의들의 판정 — 하나라도 실패 자리면 `failed`, 그 가운데 다시 받는 중이 있으면 `retrying`.
 * `retry` 는 실패한 질의만 다시 부른다(받아 둔 값이 있는 질의를 다시 받지 않는다). 실패 래퍼(BandFailure · SectionFailure ·
 * CalendarLoadFailed · PickFailure)가 질의를 받아 이것으로 스스로 만든다 — 호출처가 로딩을 빼먹을 수 없다.
 */
export function loadFailure(
  query: RetryableQuery | readonly RetryableQuery[],
): {
  failed: boolean;
  retrying: boolean;
  retry: () => void;
} {
  const queries: readonly RetryableQuery[] = Array.isArray(query)
    ? query
    : [query as RetryableQuery];
  const failing = queries.filter((q) => q.isError);
  return {
    failed: queries.some(loadFailed),
    retrying: queries.some(retryingFailure),
    retry: () => {
      for (const q of failing.length > 0 ? failing : queries) void q.refetch();
    },
  };
}
