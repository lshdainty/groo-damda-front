import type * as React from "react";

import { withCommaBreaks } from "@/shared/ds/i18n";

import { outlineMarkerStyle } from "./chart-variants";

/**
 * 툴팁 줄 "■ 라벨 값" — 색 네모 8(모서리 2) ↔ 라벨 6 · 라벨 13 fg-neutral-muted ↔ 값(12 이상) · 값 13 · 700 · fg-neutral · 고정폭 숫자(오른쪽).
 * [outline] 이 있으면 색 네모를 막대처럼 옅은 바탕([swatch]) + 1px [outline] 색 테두리로 그린다(ChartMarker "outline")
 *
 * 긴 이름 · 긴 금액(디자인시스템 판정 2026-12-30 9번 · DESIGN.md "줄바꿈" 의 금액 규칙) — 이름이 먼저 낱말 단위로 줄을 바꾸고 금액은 한 줄을
 * 지킨다. 이름은 basis 0 으로 남는 칸을 채워 줄 나눔 판정에 가장 긴 낱말만 들고, 그 낱말과 금액이 한 줄에 들지 않으면 금액이 통째로
 * 다음 줄 오른쪽으로 간다(앞 말은 앞 줄 — "이체" / "100,000원" 과 같은 차례). 금액 하나가 칸보다 길 때만 쉼표 뒤에서 꺾는다
 * (withCommaBreaks — 숨긴 U+200B 상자라 읽는 이름 · 복사 글은 그대로). 툴팁이 차트 · 화면 밖으로 넘치지 않는다.
 */
export function ChartTooltipRow({
  swatch,
  outline,
  name,
  value,
}: {
  swatch: string | undefined;
  outline?: string;
  name: React.ReactNode;
  value: React.ReactNode;
}) {
  return (
    <div
      data-slot="chart-tooltip-row"
      className="flex flex-wrap items-center gap-x-x1_5 text-t3"
    >
      <span
        aria-hidden
        data-slot="chart-tooltip-swatch"
        data-marker={outline ? "outline" : undefined}
        className="size-[8px] shrink-0 rounded-[2px]"
        style={{
          background: swatch,
          ...(outline ? outlineMarkerStyle(outline) : null),
        }}
      />
      <span
        data-slot="chart-tooltip-label"
        className="flex-[1_1_0] text-fg-neutral-subtle"
      >
        {name}
      </span>
      <span
        data-slot="chart-tooltip-value"
        className="ml-auto max-w-full pl-x3 text-end font-bold tabular-nums text-fg-neutral"
      >
        {withCommaBreaks(value)}
      </span>
    </div>
  );
}
