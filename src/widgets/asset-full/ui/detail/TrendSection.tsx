import { loadFailed } from "@/shared/api";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import {
  Chart,
  ChartDataTable,
  ChartTooltip,
  ChartTooltipContent,
  chartAxisProps,
  chartGridProps,
  chartXAxisProps,
  formatAxisWon,
} from "@/shared/ds/chart";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@/shared/ds/segmented-control";
import { Skeleton } from "@/shared/ds/skeleton";
import {
  chartValueIntervals,
  niceValueAxis,
} from "@/shared/lib/groo/axisWidth";
import { HIDE_AMOUNTS_MASK } from "@/shared/lib/groo/hide-amounts-core";
import { won } from "@/shared/lib/groo/money-text";
import { BandFailure, ListTitle } from "@/shared/ui/groo/band-parts";
import { useAssetBalanceTrend } from "@/features/asset";
import type { Asset } from "@/entities/asset";
import { useAssetHidden } from "../../lib/asset-groups";
import { trendHeight } from "./detail-shared";
import type { AssetDetailModel } from "./use-asset-detail";
import { lowerFirst } from "@/shared/ds/i18n";

type Period = "3m" | "6m" | "1y";
const WEEKS: Record<Period, number> = { "3m": 12, "6m": 24, "1y": 52 };

/**
 * 잔액 추이(I-17 48) — 목록 제목 "최근 {12주} {잔액 추이}" + ds Segmented Control(3개월 · 6개월 · 1년) + ds Chart 선.
 * 05-3 순자산 추이 차트와 한 변형이다: 선 2 + 데이터 점마다 점(지름 6) · 채움 없음 · 가로 격자 점선 · 가리킴 선 · 툴팁 원까지 · U+2212.
 * 높이는 폰 140 · 데스크톱 180. 눈금 글은 가장 긴 글자를 재서 폭을 잡아 잘리지 않는다(음수 "−3억"). 금액을 가리면 눈금 · 툴팁이 점(HIDE_AMOUNTS_MASK).
 */
/** 잔액 추이의 바깥 여백 — 세로 눈금 칸 수도 이 여백으로 센다 */
const MARGIN = { top: 8, right: 8, left: 0, bottom: 0 };

export function TrendSection({
  asset,
  model,
  desk,
  first,
}: {
  asset: Asset;
  model: AssetDetailModel;
  desk: boolean;
  first?: boolean;
}) {
  const { t } = useTranslation("asset");
  const [period, setPeriod] = useState<Period>("3m");
  const weeks = WEEKS[period];
  const trendQ = useAssetBalanceTrend(asset.rowId, weeks, { silent: true });
  const hidden = useAssetHidden("asset.detail", asset.isAmountHidden === "Y");
  const data = (trendQ.data ?? []).map((p, i) => ({
    label: t("assetDetail.weekLabel", { n: i + 1 }),
    weekStart: p.weekStart,
    // 원화 합계(서버 balanceInKrw — 줄 · 상세 큰 금액과 같은 한 식, I-13 길 A). 옛 서버면 balance
    balance: p.balanceInKrw ?? p.balance,
  }));
  const height = trendHeight(desk);
  const seriesLabel = model.isCard
    ? t("assetDetail.seriesUsage")
    : model.isInv
      ? t("assetDetail.seriesValuation")
      : t("assetDetail.seriesBalance");
  const kindLabel = model.isCard
    ? t("assetDetail.trendUsage")
    : model.isInv
      ? t("assetDetail.trendValuation")
      : t("assetDetail.trendBalance");
  const titleId = `asset-trend-${asset.rowId}`;
  const title = t("assetDetail.recentTrend", {
    period: t("assetDetail.weekLabel", { n: weeks }),
    label: lowerFirst(kindLabel),
  });

  let body;
  // 실패가 먼저다 — 실패 자리에서 다시 받는 동안(isLoading)도 실패 그대로 + 버튼 로딩
  if (loadFailed(trendQ)) {
    body = (
      <BandFailure title={t("assetDetail.trendLoadFailed")} query={trendQ} />
    );
  } else if (trendQ.isLoading) {
    body = <Skeleton className="w-full" radius="8" style={{ height }} />;
  } else if (data.length === 0) {
    body = (
      <div
        className="flex items-center justify-center text-t4 text-fg-neutral-subtle"
        style={{ height }}
      >
        {t("assetDetail.noData")}
      </div>
    );
  } else {
    const latest = data[data.length - 1]!.balance;
    const summary = `${title}, ${hidden ? HIDE_AMOUNTS_MASK : won(latest)}`;
    body = (
      <>
        <Chart
          label={summary}
          height={height}
          className="[&_.recharts-line-dots]:block"
        >
          <LineChart data={data} margin={MARGIN}>
            <CartesianGrid {...chartGridProps} />
            <XAxis
              dataKey="label"
              // 주 글("1주" ~ "52주")도 ds 가로축 길 — 글자 사이 8 로 건너뛰고 끝 주를 지키며, 끝 글 반 폭을 비운다(chart.md "가로 눈금 건너뛰기")
              {...chartXAxisProps(data.map((d) => ({ label: d.label })))}
            />
            <YAxis
              tickSize={0}
              // 0 기준 1 · 2 · 5 간격 nice 눈금을 그대로 그린다 — 음수 잔액(대출)도 0 아래로 확장
              {...niceValueAxis(
                data.map((d) => d.balance),
                (v, ticks) =>
                  hidden ? HIDE_AMOUNTS_MASK : formatAxisWon(v, ticks),
                // 눈금 사이가 눈금 글 줄 높이보다 좁으면 칸 수를 줄인다(chart.md "세로 눈금이 겹치면 수를 줄입니다")
                chartValueIntervals(height, MARGIN),
              )}
              {...chartAxisProps()}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  valueFormatter={(v) =>
                    hidden ? HIDE_AMOUNTS_MASK : won(Number(v))
                  }
                />
              }
            />
            <Line
              dataKey="balance"
              name={seriesLabel}
              stroke="var(--color-chart-blue)"
              dot={{ r: 3, fill: "var(--color-chart-blue)", strokeWidth: 0 }}
            />
          </LineChart>
        </Chart>
        <ChartDataTable
          caption={summary}
          columns={[t("assetDetail.tableWeek"), seriesLabel]}
          rows={data.map((d) => [
            d.label,
            hidden ? HIDE_AMOUNTS_MASK : won(d.balance),
          ])}
        />
      </>
    );
  }
  return (
    <section data-slot="asset-detail-trend" aria-labelledby={titleId}>
      <ListTitle id={titleId} first={first}>
        {title}
      </ListTitle>
      <div className="px-global-gutter py-x1">
        <div className="w-max max-w-full">
          <SegmentedControl
            aria-label={t("assetDetail.periodAria")}
            value={period}
            onValueChange={(v) => setPeriod(v as Period)}
          >
            <SegmentedControlItem value="3m">
              {t("assetDetail.period3m")}
            </SegmentedControlItem>
            <SegmentedControlItem value="6m">
              {t("assetDetail.period6m")}
            </SegmentedControlItem>
            <SegmentedControlItem value="1y">
              {t("assetDetail.period1y")}
            </SegmentedControlItem>
          </SegmentedControl>
        </div>
      </div>
      <div className="px-global-gutter pt-x2">{body}</div>
    </section>
  );
}
