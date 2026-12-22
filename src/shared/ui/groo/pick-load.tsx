import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { loadFailure, type RetryableQuery } from "@/shared/api";
import { ResultSection } from "@/shared/ds/result-section";
import { LoadingRegion, Skeleton } from "@/shared/ds/skeleton";

/**
 * 고르기 시트 · 팝오버 안의 받는 중 줄 — Skeleton 넷(타일 40 + 글줄). 시트 몸 전체가 기다리는 첫 영역이라 5초 오래 걸림 글을
 * 화면에 둔다(skeleton.md 시간표 — 앱 category_pick · asset_pick_gate 와 같다). 실패(10초 요청 제한 포함)는 PickFailure
 */
export function PickSkeleton() {
  return (
    <LoadingRegion
      pending
      showSlowText
      noteClassName="px-global-gutter pt-x2"
      fallback={
        <div
          aria-hidden
          data-slot="pick-skeleton"
          className="flex flex-col gap-x4 px-global-gutter py-x2"
        >
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-x3">
              <Skeleton radius="12" className="size-[40px] shrink-0" />
              <Skeleton text="t5" className="w-2/3" />
            </div>
          ))}
        </div>
      }
    />
  );
}

/**
 * 고르기 안 실패 — Result Section medium failure + [다시 시도]. 서버 원문을 그리지 않는다(28-5).
 * 질의(`query`)로 [다시 시도] 와 다시 받는 동안의 버튼 로딩을 스스로 만든다 — 실패 그대로 + 버튼 로딩 → 결과(shared/api/query-state.ts)
 */
export function PickFailure({
  title,
  query,
}: {
  title: string;
  query: RetryableQuery | readonly RetryableQuery[];
}) {
  const { t: tc } = useTranslation("common");
  const { retry, retrying } = loadFailure(query);
  return (
    <ResultSection
      kind="failure"
      size="medium"
      title={title}
      description={tc("loadFailedDesc")}
      primaryAction={{
        label: tc("retry"),
        onClick: retry,
        loading: retrying,
      }}
    />
  );
}

/**
 * 목록을 받아야 고를 수 있는 고르기 몸 — 받는 중 · 못 받음 · 받음을 질의(`query`)로 가른다.
 * 받는 중을 빈 목록("…이 없어요")으로, 못 받음을 빈 글로 보이지 않게 한다. 받은 뒤에만 `children` 을 그린다.
 * 받아 둔 목록이 있는 채 다시 받기 실패는 받음이다(loadFailed — 값이 없을 때만 실패). 실패에서 다시 받는 동안도 실패 그대로다.
 * 시트 · 팝오버 몸(좌우 24) 안에 둔다 — 받는 중 · 실패는 그 24 를 걷어 받은 목록과 끝선을 맞춘다.
 */
export function PickLoadGate({
  query,
  failedTitle,
  children,
}: {
  /** 고를 목록의 질의 */
  query: RetryableQuery | readonly RetryableQuery[];
  failedTitle: string;
  children: () => ReactNode;
}) {
  const queries: readonly RetryableQuery[] = Array.isArray(query)
    ? query
    : [query as RetryableQuery];
  // 시트 · 팝오버 몸의 좌우 24 를 걷는다 — 받은 목록(PickList · List 의 -mx-x6)과 같은 끝선
  if (loadFailure(query).failed)
    return (
      <div className="-mx-x6">
        <PickFailure title={failedTitle} query={query} />
      </div>
    );
  if (queries.some((q) => q.data === undefined))
    return (
      <div className="-mx-x6">
        <PickSkeleton />
      </div>
    );
  return <>{children()}</>;
}
