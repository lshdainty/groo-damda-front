import type { ComponentPropsWithoutRef, ReactElement } from "react";
import { SnackbarAvoidOverlap } from "@/shared/ds/snackbar";
import { cn } from "@/shared/lib/cn";

/**
 * 화면(페이지)의 바닥 버튼 자리 — 화면 아래에 버튼을 고정할 때는 늘 이것으로 둔다(시트 · 대화상자는 자기 Footer). 앱 `PPageFooter` 와 같다.
 *
 * 스낵바가 피할 자리로 스스로 알린다(snackbar.md "바닥 고정 버튼 위 8") — 화면마다 감싸게 두면 새 화면에서 빠져 띠가 버튼을 덮는다.
 * 띠는 버튼 윗변 위 8, 위에 끝까지 닿는 선이 있으면(`divided`) 그 선 위 8 에 선다(띠가 선을 가로지르지 않게).
 *
 * 좌우 24 · 위 12 · 아래 16 + 안전 영역. 화면마다 다른 것(붙이는 법 · 바탕 · 여백)은 `className` 으로 덮는다.
 * `children` 은 ref 를 받는 요소 하나 — `Button` 이나 `ResponsivePair`.
 */
export function PageFooter({
  divided = false,
  className,
  children,
  ...props
}: Omit<ComponentPropsWithoutRef<"div">, "children"> & {
  /** 위에 끝까지 닿는 선 */
  divided?: boolean;
  children: ReactElement;
}) {
  const bar = (
    <div
      data-slot="page-footer"
      className={cn(
        "shrink-0 px-global-gutter pt-x3 pb-[calc(var(--spacing-x4)+env(safe-area-inset-bottom))]",
        divided && "border-t border-stroke-neutral-subtle",
        className,
      )}
      {...props}
    >
      {divided ? (
        children
      ) : (
        <SnackbarAvoidOverlap>{children}</SnackbarAvoidOverlap>
      )}
    </div>
  );
  return divided ? <SnackbarAvoidOverlap>{bar}</SnackbarAvoidOverlap> : bar;
}
