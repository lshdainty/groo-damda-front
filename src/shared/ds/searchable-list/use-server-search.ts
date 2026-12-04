import * as React from "react";

import { useWaitPhase, type WaitPhase } from "@/shared/ds/skeleton";

import type { SearchableListProps } from "./searchable-list";

/*
 * 서버 검색(카드 상품 · 종목)의 "받는 중" — searchable-list.md "서버 검색은 300ms 기다립니다" · "결과 없음 · 실패 · 불러오는 동안".
 * 묶음(SearchableList)은 목록을 들지 않으므로 받는 중인지는 부르는 쪽이 안다 — 화면마다 따로 세다 0건 안내가 받는 동안 비친 것을
 * (치는 300ms 동안 질의가 꺼져 있어 "결과 0" 으로 읽었다) 이 두 훅 한 곳으로 모았다.
 *
 *   useServerSearch()                       검색어 상태 — 친 글(query) · 보낸 검색어(keyword, 마지막 입력 뒤 300ms).
 *                                           listProps 를 SearchableList 에 펼친다.
 *   useServerSearchResults(search, result)  받은 결과 → 보일 줄(items) · 모습(status) · 기다린 시간(phase).
 *
 * 받는 중 = 치는 중(친 글을 아직 보내지 않았다 — 300ms 기다림) · 검색 조건이 바뀌어 질의가 도는 중. 둘뿐이다.
 *   한글 조합 중은 받는 중이 아니다(디자인시스템 판정 2026-12-04) — 조합 중에 글자가 바뀌면 입력으로 세어 300ms 를 다시 세고,
 *   300ms 멈추면 조합 중인 글자 그대로 보내 받은 결과를 보인다(0건이면 0건 안내).
 *   - 검색 조건이 바뀌어 다시 받는 동안 이전 결과는 1초까지만 둔다(강조는 묶음이 칠 때 지운다). 1초가 넘으면 줄 스켈레톤 —
 *     searchable-list.md 158행. 검색어가 바뀌면 같은 내용을 다시 받는 것이 아니므로 skeleton.md 의 "내용이 있으면 그대로" 가 아니다
 *     (판정 2026-12-04). 같은 조건을 다시 받는 것(새로 고침)은 받는 중이 아니다 — 결과를 그대로 둔다.
 *     이전 결과는 질의가 든다 — 질의에 `placeholderData: keepPreviousData` 를 건다. 여기서 따로 들면 그릴 때마다 새 배열을 주는
 *     질의에서 끝없이 다시 그린다
 *   - 처음 받는 것이면 0 ~ 1초 빈 자리(높이만) · 1초부터 줄 스켈레톤 · 5초 오래 걸림 글 — skeleton.md 시간표. 시간은 요청을 보낸 때
 *     (마지막 입력 뒤 300ms)부터 여기서 센다(phase) — 치는 300ms 는 빈 자리 · 이전 결과로 두되 시계에 넣지 않는다(searchable-list.md
 *     158행 · groo-design#286). `<SearchableListSkeleton phase={phase} />` 가 그 시간표로 그린다(이전 결과를 1초 둔 뒤에도 바로 보이게).
 *     10초가 지나면 요청 예산(shared/api request-budget)이 끊어 실패로 온다 — 그 시계도 요청이 나간 때부터다
 *   - 0건 안내("empty")는 받는 중이 아니고 실제로 0건일 때만
 *   - 실패("error")는 친 글을 다 보냈을 때만 — 실패를 "결과가 없어요" 로 보이지 않는다. 다시 시도하는 동안에도 실패 한 벌(버튼 로딩)
 */

export interface ServerSearch {
  /** 칸에 친 글 */
  query: string;
  /** 서버에 보낼 검색어 — 마지막 입력 뒤 300ms 에 바뀐다(앞뒤 공백을 뗀다). 질의 훅에 넘긴다 */
  keyword: string;
  /** SearchableList 에 펼친다 */
  listProps: Required<
    Pick<SearchableListProps, "query" | "onQueryChange" | "onSearch">
  >;
}

export function useServerSearch(): ServerSearch {
  const [query, setQuery] = React.useState("");
  const [sent, setSent] = React.useState("");
  return {
    query,
    keyword: sent.trim(),
    listProps: { query, onQueryChange: setQuery, onSearch: setSent },
  };
}

export type ServerSearchStatus = "results" | "loading" | "empty" | "error";

export interface ServerSearchResult<T> {
  /** 받은 결과 — 받는 동안은 이전 결과(keepPreviousData), 처음 받는 중이면 undefined */
  data: readonly T[] | undefined;
  /** 질의가 도는 중 */
  fetching: boolean;
  /** data 가 이전 조건의 것이다(react-query isPlaceholderData) — 조건이 바뀌어 받는 중 */
  previous: boolean;
  /** 내용 없이 실패(loadFailed) */
  failed: boolean;
}

export interface ServerSearchResults<T> {
  /** 보일 줄(filter 를 거친 data) — 받는 동안은 이전 결과 */
  items: T[];
  /**
   * "results"(줄이 있다 — 받는 중이면 1초까지) · "loading"(SearchableListSkeleton phase={phase}) ·
   * "empty"(실제 0건 — SearchableListEmpty) · "error"(실패 — SearchableListError)
   */
  status: ServerSearchStatus;
  /** 받는 중(치는 중 · 조건이 바뀌어 질의가 도는 중) */
  pending: boolean;
  /** 요청을 보낸 뒤 기다린 시간 — "quiet"(0 ~ 1초) · "waiting"(1초 ~) · "slow"(5초 ~). SearchableListSkeleton 에 넘긴다 */
  phase: WaitPhase;
}

export function useServerSearchResults<T>(
  search: ServerSearch,
  { data, fetching, previous, failed }: ServerSearchResult<T>,
  options: {
    /** 보이지 않을 줄(이미 담은 종목 등) — 거른 뒤에 0건인지 본다 */
    filter?: (item: T) => boolean;
  } = {},
): ServerSearchResults<T> {
  // 친 글을 다 보냈다 — 이때의 결과 · 실패만 그 글의 것이다
  const settled = search.query.trim() === search.keyword;
  // 조건이 바뀌어(처음 · 이전 조건의 결과를 든 채) 질의가 도는 중. 같은 조건을 다시 받는 것은 아니다
  const awaiting = fetching && (data === undefined || previous);
  // 받는 중 — 치는 중이거나 위의 질의가 도는 중
  const pending = !settled || awaiting;
  // 기다린 시간은 요청을 보낸 때(마지막 입력 뒤 300ms)부터 잰다 — searchable-list.md 158행. 치는 300ms 는 세지 않고, 새 검색어를
  // 보내면 처음부터 센다(10초 실패를 끊는 요청 예산도 요청이 나간 때부터 잰다). 보낸 질의가 도는 중에 더 치면 그 시계는 이어 간다
  // — 새 검색어를 보낼 때까지 스켈레톤이 이전 결과로 돌아가지 않게
  const phase = useWaitPhase(awaiting, search.keyword);
  const source = data ?? [];
  const items = options.filter ? source.filter(options.filter) : source.slice();
  const status: ServerSearchStatus =
    failed && settled
      ? "error"
      : items.length > 0 && (!pending || phase === "quiet")
        ? "results"
        : pending
          ? "loading"
          : "empty";
  return { items, status, pending, phase };
}
