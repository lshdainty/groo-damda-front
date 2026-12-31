import { useTranslation } from "react-i18next";
import { LoadingRegion, Skeleton } from "@/shared/ds/skeleton";
import { ListTitle } from "@/shared/ui/groo/band-parts";
import { Col, DeskCard, Stack } from "./detail/desk-frame";
import { trendHeight } from "./detail/detail-shared";
import { RecentRowsSkeleton } from "./detail/RecentSection";

const noop = () => {};

/**
 * 자산 상세를 기다리는 동안 — 받은 뒤와 같은 틀(`Stack` · `Col` · `DeskCard`)을 먼저 그리고 그 안의 데이터 자리만 스켈레톤으로 둔다.
 * 768 이상은 회색 바닥이라 카드 없이 두면 면(bg-neutral-weak)이 바닥과 같은 색으로 사라진다(skeleton.md "흰 면 위에만").
 * 기다리는 영역은 카드 안에 둔다 — 영역은 0 ~ 1초 동안 제 내용을 감추므로, 밖에 두면 카드 면까지 감춰진다(시간표 "틀만").
 * 종류를 아직 모르니 가장 흔한 계좌의 구역(금액 · 추이 · 최근 거래)을 따른다. 종류에 따라 갈리는 제목 글은 스켈레톤이다.
 */
export function AssetDetailSkeleton({ desk }: { desk: boolean }) {
  const { t } = useTranslation("asset");
  const amount = (
    // 화면 전체를 대신해 기다리는 첫 영역 — 5초 오래 걸림 글을 화면에 둔다(앱 asset_detail 과 같다). 추이 · 거래는 부속
    <LoadingRegion
      pending
      showSlowText
      noteClassName="px-global-gutter pt-x3"
      fallback={
        <>
          {!desk && (
            <div className="flex items-center gap-x3 px-global-gutter pb-x2 pt-x4">
              <Skeleton radius="12" className="size-x12 shrink-0" />
              <div className="min-w-0 flex-1">
                <Skeleton text="t6" className="w-1/2" />
                <Skeleton text="t3" className="w-1/3" />
              </div>
            </div>
          )}
          <div className="px-global-gutter pt-x3">
            <Skeleton text="t3" className="w-x10" />
            <Skeleton text="t9" className="mt-x1 w-1/2" />
          </div>
        </>
      }
    />
  );
  const trend = (
    <LoadingRegion
      pending
      fallback={
        <div aria-hidden>
          <ListTitle id="asset-trend-pending" first={desk}>
            <Skeleton text="t4" className="w-[128px]" />
          </ListTitle>
          <div className="px-global-gutter py-x1">
            {/* 기간 고르기 자리 — ds Segmented Control 과 같은 높이(칸 34 + 위아래 4) */}
            <Skeleton
              radius="full"
              className="h-[calc(34px+2*var(--spacing-x1))] w-1/2"
            />
          </div>
          <div className="px-global-gutter pt-x2">
            <Skeleton
              className="w-full"
              radius="8"
              style={{ height: trendHeight(desk) }}
            />
          </div>
        </div>
      }
    />
  );
  const recent = (
    <LoadingRegion
      pending
      fallback={
        <div aria-hidden>
          <ListTitle
            id="asset-recent-pending"
            first={desk}
            action={{
              label: t("assetDetail.viewAll"),
              onClick: noop,
              disabled: true,
            }}
          >
            <Skeleton text="t4" className="w-x16" />
          </ListTitle>
          <RecentRowsSkeleton />
        </div>
      }
    />
  );
  return (
    <Stack desk={desk}>
      {desk ? (
        <>
          <Col>
            <DeskCard amountFirst slot="asset-card-amount">
              {amount}
            </DeskCard>
            <DeskCard slot="asset-card-trend">{trend}</DeskCard>
          </Col>
          <Col>
            <DeskCard slot="asset-card-recent">{recent}</DeskCard>
          </Col>
        </>
      ) : (
        <>
          {amount}
          {trend}
          {recent}
        </>
      )}
    </Stack>
  );
}
