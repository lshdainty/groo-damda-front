import * as React from "react";

import type {
  SearchableListInputProps,
  SearchableListProps,
} from "./searchable-list";

/*
 * 서버 검색(카드 상품 · 종목)의 "받는 중" — searchable-list.md "서버 검색은 300ms 기다립니다" · "결과 없음 · 실패 · 불러오는 동안".
 * 묶음(SearchableList)은 목록을 들지 않으므로 받는 중인지는 부르는 쪽이 안다 — 화면마다 따로 세다 0건 안내가 받는 동안 비친 것을
 * (치는 300ms 동안 질의가 꺼져 있어 "결과 0" 으로 읽었다) 이 두 훅 한 곳으로 모았다.
 *
 *   useServerSearch()                       검색어 상태 — 친 글(query) · 보낸 검색어(keyword, 마지막 입력 뒤 300ms) · 한글 조합 중.
 *                                           listProps 는 SearchableList 에, inputProps 는 SearchableListInput 에 펼친다.
 *   useServerSearchResults(search, result)  받은 결과 → 보일 줄(items)과 모습(status).
 *
 * 받는 중 = 치는 중(친 글을 아직 보내지 않았다 — 300ms 기다림) · 한글 조합 중 · 질의가 도는 중.
 *   - 받는 동안 이전 결과가 있으면 그대로 둔다(강조는 묶음이 칠 때 지운다) — status "results". 이전 결과는 질의가 든다 — 질의에
 *     `placeholderData: keepPreviousData` 를 건다(검색어가 바뀌어도 새 결과가 올 때까지 옛 data 를 준다). 여기서 따로 들면 그릴 때마다
 *     새 배열을 주는 질의에서 끝없이 다시 그린다
 *   - 처음 받는 것이면 "loading" — SearchableListSkeleton 을 둔다. 스켈레톤이 스스로 0 ~ 1초는 보이지 않게(높이만 지키고), 1초부터
 *     보이게 그린다(skeleton.md 시간표 — Skeleton 의 시계)
 *   - 0건 안내("empty")는 받는 중이 아니고 실제로 0건일 때만
 *   - 실패("error")는 친 글이 보낸 검색어와 같을 때만 — 실패를 "결과가 없어요" 로 보이지 않는다. 다시 시도하는 동안에도 실패 한 벌
 *     (버튼 로딩)을 둔다
 */

export interface ServerSearch {
  /** 칸에 친 글 */
  query: string;
  /** 서버에 보낼 검색어 — 마지막 입력 뒤 300ms 에 바뀐다(앞뒤 공백을 뗀다). 질의 훅에 넘긴다 */
  keyword: string;
  /** 한글을 조합하는 중 — 받는 중으로 본다 */
  composing: boolean;
  /** SearchableList 에 펼친다 */
  listProps: Required<
    Pick<SearchableListProps, "query" | "onQueryChange" | "onSearch">
  >;
  /** SearchableListInput 에 펼친다 — 조합 중을 센다 */
  inputProps: Required<
    Pick<
      SearchableListInputProps,
      "onCompositionStart" | "onCompositionEnd" | "onBlur"
    >
  >;
}

export function useServerSearch(): ServerSearch {
  const [query, setQuery] = React.useState("");
  const [sent, setSent] = React.useState("");
  const [composing, setComposing] = React.useState(false);
  return {
    query,
    keyword: sent.trim(),
    composing,
    listProps: {
      query,
      onQueryChange: (next) => {
        setQuery(next);
        // 지우기 단추 · Esc 로 비우면 조합도 끝난 것이다(브라우저가 compositionend 를 주지 않을 수 있다)
        if (next === "") setComposing(false);
      },
      onSearch: setSent,
    },
    inputProps: {
      onCompositionStart: () => setComposing(true),
      onCompositionEnd: () => setComposing(false),
      // 칸을 떠나면 조합은 끝난다
      onBlur: () => setComposing(false),
    },
  };
}

export type ServerSearchStatus = "results" | "loading" | "empty" | "error";

export interface ServerSearchResult<T> {
  /** 받은 결과 — 받는 동안은 이전 결과(keepPreviousData), 처음 받는 중이면 undefined */
  data: readonly T[] | undefined;
  /** 질의가 도는 중 */
  fetching: boolean;
  /** 내용 없이 실패(loadFailed) */
  failed: boolean;
}

export interface ServerSearchResults<T> {
  /** 보일 줄(filter 를 거친 data) — 받는 동안은 이전 결과 */
  items: T[];
  /**
   * "results"(줄이 있다 — 받는 중이어도) · "loading"(처음 받는 중 — SearchableListSkeleton) ·
   * "empty"(실제 0건 — SearchableListEmpty) · "error"(실패 — SearchableListError)
   */
  status: ServerSearchStatus;
  /** 받는 중(치는 중 · 조합 중 · 질의가 도는 중) */
  pending: boolean;
}

export function useServerSearchResults<T>(
  search: ServerSearch,
  { data, fetching, failed }: ServerSearchResult<T>,
  options: {
    /** 보이지 않을 줄(이미 담은 종목 등) — 거른 뒤에 0건인지 본다 */
    filter?: (item: T) => boolean;
  } = {},
): ServerSearchResults<T> {
  // 친 글을 다 보냈고 조합도 끝났다 — 이때의 결과 · 실패만 그 글의 것이다
  const settled = !search.composing && search.query.trim() === search.keyword;
  const pending = !settled || fetching;
  const source = data ?? [];
  const items = options.filter ? source.filter(options.filter) : source.slice();
  const status: ServerSearchStatus =
    failed && settled
      ? "error"
      : items.length > 0
        ? "results"
        : pending
          ? "loading"
          : "empty";
  return { items, status, pending };
}
