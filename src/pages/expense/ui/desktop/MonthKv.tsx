import type { ReactNode } from "react";
import { Skeleton } from "@/shared/ds/skeleton";
import { cn } from "@/shared/lib/cn";

/**
 * 작은 달력 아래 한 줄 — 라벨(t4 · subtle) ↔ 값(700 · 고정폭 · 오른쪽 맞춤). 값이 길면 라벨 아래 줄로 내려간다.
 * 값이 없으면(`value` null — 처음 받기 실패) 값 자리를 비운다 — "0원" · "—" 으로 채우지 않는다(폰 총액과 같은 모양)
 */
export function MonthKv({
  label,
  value,
  unit,
  tone,
  loading,
}: {
  label: string;
  /** null 이면 값 자리를 비운다(라벨은 남는다) */
  value: ReactNode | null;
  unit?: ReactNode;
  /** 값 색 — `amountTone` 이 고른다(0 원 수입은 neutral) */
  tone?: "income" | "neutral";
  loading?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-x4 gap-y-x1 py-x2 text-t4">
      <span className="text-fg-neutral-subtle">{label}</span>
      {loading ? (
        <Skeleton text="t4" className="w-x16" />
      ) : value == null ? null : (
        <span
          data-kv=""
          className={cn(
            "num ml-auto font-bold",
            tone === "income" ? "text-fg-brand" : "text-fg-neutral",
          )}
        >
          {value}
          {unit}
        </span>
      )}
    </div>
  );
}
