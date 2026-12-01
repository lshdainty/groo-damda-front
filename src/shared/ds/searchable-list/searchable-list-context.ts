import * as React from "react";

/*
 * Searchable List 의 문맥 — 묶음(SearchableList)이 값 · 검색어 · 강조를 들고, 검색칸 · 결과 · 줄이 읽는다.
 * 컴포넌트 파일은 컴포넌트만 내보낸다(빠른 새로 고침) — 그래서 문맥 · 훅은 여기다.
 */

/** "sheet"(검색 시트 · 팝오버) · "inline"(화면 · 단계 안) · "anchored"(바깥 칸 — 화면의 Input 에 붙은 Popover, 1280 이상 웹만) */
export type SearchableListPlacement = "sheet" | "inline" | "anchored";
export type SearchableListSize = "large" | "medium" | "responsive";
/** "on"(기본 — 오른쪽 라디오) · "off"(누르면 바로 더하는 목록 — 라디오 없음, 줄 최소 48) */
export type SearchableListSelectionMark = "on" | "off";
export type HighlightSource = "keyboard" | "pointer";

export type SearchableListContextValue = {
  value: string | undefined;
  select: (value: string) => void;
  query: string;
  changeQuery: (query: string) => void;
  placement: SearchableListPlacement;
  size: SearchableListSize;
  selectionMark: SearchableListSelectionMark;
  listboxId: string;
  inputRef: React.RefObject<HTMLInputElement | null>;
  listboxRef: React.RefObject<HTMLElement | null>;
  highlighted: string | null;
  highlightSource: HighlightSource;
  highlight: (id: string | null, source: HighlightSource) => void;
  /** 바깥 칸(anchored) — Popover 가 열렸는지 · 열고 닫기(묶음이 쥔다) */
  open: boolean;
  setOpen: (open: boolean) => void;
  /** 바깥 칸(anchored) — 칸을 감싼 기준(누르면 닫지 않는다) */
  anchorRef: React.RefObject<HTMLDivElement | null>;
  /** 바깥 칸(anchored) — 키보드로 짚었던 줄(없으면 첫 줄)로 돌아간다 */
  restore: () => void;
};

export const SearchableListContext =
  React.createContext<SearchableListContextValue | null>(null);

export function useSearchableList(name: string) {
  const ctx = React.useContext(SearchableListContext);
  if (!ctx) throw new Error(`${name} 는 SearchableList 안에 둔다.`);
  return ctx;
}
