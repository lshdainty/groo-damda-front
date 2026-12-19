import { Skeleton } from "@/shared/ds/skeleton";
import { cn } from "@/shared/lib/cn";

/**
 * 받는 동안의 슬라이더 자리 — 값은 서버 값이라 값이 오기 전에 막힌 슬라이더(기본값 자리의 손잡이 · 채움 — 대체값)로 그리지 않는다.
 * 트랙의 채운 부분도 값을 말하므로 트랙 + 손잡이 전체를 값 조각 하나로 둔다(디자인시스템 판정) — 손잡이 높이(20) × 트랙 폭, 모서리 full.
 * 자리는 Slider 그대로다 — 말풍선 자리(위 24, 부르는 쪽이 Slider 와 같은 className 으로 끈다) · 손잡이 줄 44(조각은 그 가운데) ·
 * 아래 2 의 양 끝 표식(13 / 18, 글 그대로 — Slider 처럼 보조 기술에는 숨긴다). 그래서 값이 와서 Slider 로 바뀌어도 높이가 같다.
 * 시간표 · 알림은 skeleton.md "무엇으로 기다리나" 의 값 조각 그대로(0 ~ 1초 투명 · 1초부터 반짝임, 앱 맨 위 상태 글 한 번)이고
 * 늘 aria-hidden 이다 — 손잡이가 없으니 받는 동안 포커스를 받지 않는다.
 */
export function SliderSkeleton({
  start,
  end,
  className,
}: {
  /** 시작 쪽 끝 표식 — Slider 의 formatValue(min) 과 같은 글 */
  start: string;
  /** 끝 쪽 끝 표식 — Slider 의 formatValue(max) 과 같은 글 */
  end: string;
  className?: string;
}) {
  return (
    <div
      data-slot="slider-skeleton"
      className={cn("flex w-full min-w-0 flex-col gap-x0_5 pt-x6", className)}
    >
      <div className="flex h-[44px] items-center">
        <Skeleton
          radius="full"
          data-value-skeleton="slider"
          className="h-[20px] w-full"
        />
      </div>
      <div
        aria-hidden
        className="flex h-[var(--text-t3-static--line-height)] justify-between whitespace-nowrap text-t3-static text-fg-neutral-muted"
      >
        <span>{start}</span>
        <span>{end}</span>
      </div>
    </div>
  );
}
