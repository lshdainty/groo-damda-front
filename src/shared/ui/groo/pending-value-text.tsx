import { usePendingSpoken, type PendingValue } from "./pending-value";

/** 줄 값 자리 — 보이는 글은 "…", 읽는 글은 까닭이다("…" 로 읽히면 값이 없는 것처럼 들린다) */
export function PendingValueText({ pending }: { pending: PendingValue }) {
  const spoken = usePendingSpoken();
  return (
    <>
      <span aria-hidden>…</span>
      <span className="sr-only">{spoken(pending)}</span>
    </>
  );
}
