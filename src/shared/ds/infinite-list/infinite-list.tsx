import * as React from "react";

import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ds/button";
import { useDsText } from "@/shared/ds/i18n";
import { focusReceivedRow, listRows } from "@/shared/ds/overlay/overlay-utils";
import { ProgressCircle } from "@/shared/ds/progress-circle";
import { useWaitPhase } from "@/shared/ds/skeleton";

import {
  INFINITE_LIST_MESSAGE,
  INFINITE_LIST_RETRY,
  INFINITE_LIST_ROOT,
  INFINITE_LIST_TEXT,
  REACH_THRESHOLD,
  scrollParent,
  type InfiniteListStatus,
} from "./infinite-list-variants";

/*
 * Groo Infinite List — 폰(768 미만)의 긴 목록 끝 자리(2026-10-22). 수치 원본은 groo-design specs/components/infinite-list.yaml(값은
 * src/shared/ds/spec/infinite-list.json), 규칙은 specs/components/pagination.md 의 "폰은 끝없이 불러오기"다. 쪽 넘김(Pagination)의 폰 짝이다.
 * groo-design recipes/shadcn/components/ui/pagination.tsx 의 InfiniteListEnd 를 가져왔다 — 글은 ds 로케일 문구(01-043)로 뺐다.
 *
 *   InfiniteListEnd   목록(ul) 바로 다음에 둔다. 위아래 24 · 양옆 global-gutter(목록 줄과 같다 — 모든 상태), 가운데.
 *                     글이 넘치면 그 안에서 가운데 맞춰 줄을 바꾼다
 *     status      loading · error · end — 지금 목록 끝의 상태
 *       loading   Progress Circle 24 · neutral — 1초가 지나야 보인다(그 전에는 보이지 않게 그려 높이만 지킨다 — skeleton 의 useWaitPhase)
 *       error     "더 불러오지 못했어요."(t4 · 400 · fg-neutral-muted) + 12 아래 Button neutralWeak small "다시 시도" — 이미 받은 줄은 그대로.
 *                 offline 이면 "더 불러오지 못했어요. 인터넷 연결을 확인해주세요."(같은 글 상자에 한 문장을 잇는다 — groo-design#342)
 *       end       endText(기본 "모두 봤어요." — t4 · 400 · fg-neutral-subtle). 한 쪽으로 끝나는 짧은 목록에는 두지 않는다
 *     onRetry     "다시 시도" — 그 쪽을 다시 받는다
 *     offline     error 가 연결 없음으로 난 실패면 true — 판정은 Result Section 과 같은 것(shared/api isOfflineFailure)을 쓰는 쪽이 넘긴다
 *     retrying    error 인 채 그 쪽을 다시 받는 중(다시 시도를 눌렀거나 망이 돌아와 저절로 다시 부름) — 글 · 버튼은 그대로 두고 버튼에
 *                 로딩을 건다(infinite-list.yaml retryButton "누르면 그 쪽을 다시 받는다(로딩을 건다)"). 받는 동안 status 는 error 로 둔다 —
 *                 줄이 붙으면 loading · end 로, 다시 실패하면 그대로 error 다
 *     endText     끝 글 — 목록마다 "카드를 모두 봤어요." 처럼
 *     onReachEnd  이 자리가 가장 가까운 스크롤 상자(없으면 화면) 아래 끝에서 300 안으로 오면 부른다 — loading 일 때만
 *
 * 초점 — [다시 시도] 에 초점이 있으면 다시 받는 동안 · 또 실패한 때는 그 단추에 그대로 있다(단추가 남아 로딩만 걸린다). 성공해 단추가
 *   사라지면 새로 받은 첫 줄로, 새 줄 없이 끝났으면 받아 둔 마지막 줄로 옮긴다(줄이 초점을 받지 않는 목록이면 목록의 제목). 망이 돌아와
 *   저절로 받은 때도 같다. 그사이 초점이 다른 곳으로 갔으면 건드리지 않는다. 목록은 이 자리 바로 앞 형제다.
 *
 * 못 불러옴 · 끝 글은 상태 글(role="status")로 한 번 읽힌다. 받는 동안 목록에 aria-busy 를 거는 것은 목록(쓰는 쪽)의 몫이다.
 * onReachEnd — 한 번 부르면 목록이 자라거나(바로 앞 목록 · 부모의 크기가 바뀜) 300 밖으로 나갔다 올 때까지 다시 부르지 않는다 —
 *   받는 동안 거듭 부르지 않게. error 에서 돌아온 loading 은 바로 무장한다 — 다시 받기가 끝나 줄이 붙었거나(retrying 동안은 error 다)
 *   다른 길로 다시 받았을 뿐 다음 쪽은 아무도 받지 않는다. 아니면 목록 끝이 원에 멈춘다(groo-design#340).
 *   "더 보기" 버튼은 두지 않는다(폰은 끝없이, 데스크톱은 쪽 넘김). 첫 쪽을 못 불러오면 이 자리가 아니라 목록 자리가 Result Section 의 실패다.
 */
export interface InfiniteListEndProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  "children"
> {
  /** loading — 다음 쪽이 있다(받는 중 · 곧 받는다, 원) · error — 못 불러옴(글 + 다시 시도) · end — 끝(글) */
  status: InfiniteListStatus;
  /** "다시 시도" — 그 쪽을 다시 받는다 */
  onRetry?: () => void;
  /** error 가 연결 없음으로 난 실패면 true — 글에 "인터넷 연결을 확인해주세요." 를 잇는다. 판정은 Result Section 과 같은 것을 넘긴다 */
  offline?: boolean;
  /** error 인 채 그 쪽을 다시 받는 중 — 글 · 버튼을 그대로 두고 버튼에 로딩을 건다(받는 동안 status 는 error) */
  retrying?: boolean;
  /** 끝 글 — 기본 "모두 봤어요."(목록마다 "카드를 모두 봤어요." 처럼) */
  endText?: React.ReactNode;
  /** 목록 끝이 화면(스크롤 상자) 아래에서 300 안으로 오면 부른다 — loading 일 때만, 한 번 와서 받는 동안은 다시 부르지 않는다 */
  onReachEnd?: () => void;
}

/** "다시 시도" — 초점을 가진 채 지워지면 알린다(지워지는 중이라 초점이 아직 단추에 있다) */
function RetryButton({
  onGoneFocused,
  ...props
}: React.ComponentProps<typeof Button> & { onGoneFocused: () => void }) {
  const ref = React.useRef<HTMLButtonElement>(null);
  const goneRef = React.useRef(onGoneFocused);
  React.useLayoutEffect(() => {
    goneRef.current = onGoneFocused;
  });
  React.useLayoutEffect(() => {
    const el = ref.current;
    return () => {
      if (el && el.ownerDocument.activeElement === el) goneRef.current();
    };
  }, []);
  return <Button ref={ref} {...props} />;
}

const InfiniteListEnd = React.forwardRef<HTMLDivElement, InfiniteListEndProps>(
  (
    {
      status,
      onRetry,
      offline = false,
      retrying = false,
      endText,
      onReachEnd,
      className,
      ...props
    },
    ref,
  ) => {
    const dsT = useDsText();
    const own = React.useRef<HTMLDivElement | null>(null);
    const phase = useWaitPhase(status === "loading");
    const onReachEndRef = React.useRef(onReachEnd);
    React.useEffect(() => {
      onReachEndRef.current = onReachEnd;
    });

    // 못 받은 채일 때의 줄들 — 다시 받아 붙은 줄이 어느 것인지 가린다. 초점은 새 줄이 문서에 붙은 뒤(이 이펙트) 옮긴다
    const rowsRef = React.useRef<Element[]>([]);
    const retryFocusedRef = React.useRef(false);
    React.useLayoutEffect(() => {
      const list = own.current?.previousElementSibling ?? null;
      if (status === "error") rowsRef.current = listRows(list);
      else if (retryFocusedRef.current && list)
        focusReceivedRow(list, rowsRef.current);
      retryFocusedRef.current = false;
    });

    React.useEffect(() => {
      const el = own.current;
      if (
        !el ||
        status !== "loading" ||
        typeof IntersectionObserver === "undefined"
      )
        return;
      let armed = true;
      const io = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          if (!entry?.isIntersecting) {
            armed = true;
            return;
          }
          if (!armed) return;
          armed = false;
          onReachEndRef.current?.();
        },
        {
          root: scrollParent(el),
          rootMargin: `0px 0px ${REACH_THRESHOLD}px 0px`,
        },
      );
      io.observe(el);
      // 목록이 자랐다(새 쪽이 붙었다) — 다시 재서 아직 300 안이면 다음 쪽을 부른다. 목록(바로 앞 형제)과 부모의 크기를 본다 —
      // 부모가 높이를 정한 스크롤 상자면 부모의 크기는 그대로라 목록을 따로 본다
      const parent = el.parentElement;
      const list = el.previousElementSibling;
      const size = () =>
        `${parent?.scrollHeight ?? 0}:${list instanceof HTMLElement ? list.offsetHeight : 0}`;
      let lastSize = size();
      const ro =
        typeof ResizeObserver !== "undefined"
          ? new ResizeObserver(() => {
              const now = size();
              if (now === lastSize) return;
              lastSize = now;
              armed = true;
              io.unobserve(el);
              io.observe(el);
            })
          : null;
      if (parent) ro?.observe(parent);
      if (list) ro?.observe(list);
      return () => {
        io.disconnect();
        ro?.disconnect();
      };
    }, [status]);

    return (
      <div
        ref={(node) => {
          own.current = node;
          if (typeof ref === "function") ref(node);
          else if (ref) ref.current = node;
        }}
        data-slot="infinite-list-end"
        data-status={status}
        className={cn(INFINITE_LIST_ROOT, className)}
        {...props}
      >
        {status === "loading" && (
          <ProgressCircle
            size="24"
            data-slot="infinite-list-end-progress"
            className={phase === "quiet" ? "invisible" : undefined}
          />
        )}
        <div
          role="status"
          data-slot="infinite-list-end-message"
          className={INFINITE_LIST_MESSAGE}
        >
          {status === "error" && (
            <p className={INFINITE_LIST_TEXT.error}>
              {dsT(
                offline ? "infiniteList.errorOffline" : "infiniteList.error",
              )}
            </p>
          )}
          {status === "end" && (
            <p className={INFINITE_LIST_TEXT.end}>
              {endText ?? dsT("infiniteList.end")}
            </p>
          )}
        </div>
        {status === "error" && (
          <RetryButton
            onGoneFocused={() => {
              retryFocusedRef.current = true;
            }}
            variant="neutralWeak"
            size="small"
            data-slot="infinite-list-end-retry"
            className={INFINITE_LIST_RETRY}
            loading={retrying}
            onClick={() => onRetry?.()}
          >
            {dsT("common.retry")}
          </RetryButton>
        )}
      </div>
    );
  },
);
InfiniteListEnd.displayName = "InfiniteListEnd";

export { InfiniteListEnd };
