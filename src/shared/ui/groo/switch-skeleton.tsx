import { Skeleton } from "@/shared/ds/skeleton";

/**
 * 받는 동안의 스위치 자리 — switch.md "켬 · 끔을 받는 동안"(groo-design #321). 켬 · 끔은 서버 값이라 값이 오기 전에 막힌 끔
 * 스위치(대체값)로 그리지 않고, 트랙 크기 · 모양(줄 스위치 32 — 52 × 32, 알약) 그대로의 값 조각 스켈레톤을 둔다. 시간표 · 알림은
 * skeleton.md "무엇으로 기다리나" 의 값 조각 그대로(0 ~ 1초 투명 · 1초부터 반짝임, 앱 맨 위 상태 글 한 번)이고 늘 aria-hidden 이다.
 * 이 자리를 쓰는 줄은 누를 수 없고 포커스를 받지 않는 보기 줄(ListItem)이다 — 라벨 · 설명은 글 그대로.
 */
export function SwitchSkeleton() {
  return (
    <Skeleton
      radius="full"
      data-value-skeleton="switch"
      className="h-[32px] w-[52px] shrink-0"
    />
  );
}
