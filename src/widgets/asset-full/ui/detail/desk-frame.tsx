import type { ReactNode } from "react";
import { Card } from "@/shared/ds/card";
import { cn } from "@/shared/lib/cn";

/** 폰 끝 여백 24(흰 면 안) · 데스크톱은 카드 쌓기 */
export function Stack({
  desk,
  children,
}: {
  desk: boolean;
  children: ReactNode;
}) {
  return desk ? (
    <div className="flex flex-col gap-x2 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-[var(--layout-gutter)]">
      {children}
    </div>
  ) : (
    <div className="pb-x6">{children}</div>
  );
}

/** 데스크톱 한 칸의 카드 묶음 — 한 칸일 때는 칸 상자가 사라져(contents) 카드가 차례로 쌓인다(8) */
export function Col({ children }: { children: ReactNode }) {
  return (
    <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-x2">
      {children}
    </div>
  );
}

export function DeskCard({
  children,
  amountFirst,
  slot,
}: {
  children: ReactNode;
  /** 금액 블록으로 시작하는 카드는 위 24(card.md:48), 목록으로 시작하면 위 12 */
  amountFirst?: boolean;
  slot: string;
}) {
  return (
    <Card body="list" data-slot={slot} className={cn(amountFirst && "pt-x3")}>
      {children}
    </Card>
  );
}
