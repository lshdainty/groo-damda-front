import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Pie, PieChart } from "recharts";
import {
  Chart,
  ChartDonutCenter,
  ChartDonutLegend,
  assignChartColors,
  chartDonutRadii,
  formatWon,
} from "@/shared/ds/chart";
import { ResultSection } from "@/shared/ds/result-section";
import { LoadingRegion, Skeleton } from "@/shared/ds/skeleton";
import { ChartPie } from "lucide-react";
import type { RetryableQuery } from "@/shared/api";
import { BandFailure } from "@/shared/ui/groo/band-parts";
import { cn } from "@/shared/lib/cn";
import { MaskAmount } from "@/shared/lib/groo/hide-amounts";
import { formatPercent } from "@/shared/lib/groo/format";

/*
 * 포트폴리오 구성 본문(I-13 19) — 도넛 112 가운데(가운데 글 "{n}종목") + 아래 12 에 범례 줄.
 * 범례는 자산 구성 도넛과 같은 ds ChartDonutLegend — 색 칸 10 · 종목 이름 · 비중 "98.95%" · 원화 환산 평가액(원까지, 자르지 않음).
 * 도넛은 ds Chart(자산 구성 도넛과 같은 길 — Pie + chartDonutRadii · 가운데 ChartDonutCenter, chart.md). 두께는 지름을 따른다(112 → 17 · 120 → 18).
 * 색은 차트 색 배정 순서(assignChartColors). 환율이 없어 비중을 못 내면 도넛 대신 Result Section empty small.
 */

export interface CompositionView {
  items: { key: string; name: string; pct: number; krwValue: number }[];
  /** 비중을 낼 수 없는 이유(환율 없음) — 있으면 도넛 대신 이 글 */
  notice?: string;
}

const pctText = (n: number) => formatPercent(n, "share");

export function CompositionBody({
  data,
  loading,
  failed,
  query,
  side,
  titled,
  page = false,
}: {
  data: CompositionView;
  loading?: boolean;
  failed?: boolean;
  /** 실패 자리가 맡는 질의(보유) — [다시 시도] 와 다시 받는 동안의 버튼 로딩 */
  query: RetryableQuery | readonly RetryableQuery[];
  /** 768 ~ 1279 카드(13-2 29) — 도넛 120 을 왼쪽, 범례를 오른쪽에 둔다(사이 24). 1280 오른쪽 열 · 폰은 세로 */
  side?: boolean;
  /** 위에 카드 머리(제목)가 있다 — 도넛 위를 12 로 줄인다(머리 아래 4 + 12) */
  titled?: boolean;
  /**
   * 폰 포트폴리오 구성 페이지 — 결과(실패 · 환율 없음 · 보유 0)만 남으면 화면 전체 결과라 `large` 로, 흰 면의 남은 높이를 받아
   * 세로 가운데에 선다(result-section.md "결과만 남은 화면 — 흰 면 위에"). 카드 안(데스크톱)은 `medium` 그대로
   */
  page?: boolean;
}) {
  const { t } = useTranslation("stocks");
  const { t: tc } = useTranslation("common");
  const legendId = useId();
  const resultBox = page ? "flex flex-1 flex-col" : undefined;
  const resultSize = page ? "large" : "medium";
  if (failed)
    return (
      <div className={cn("py-x6", resultBox)}>
        <BandFailure
          band
          size={resultSize}
          title={t("portfolio.failTitle")}
          query={query}
        />
      </div>
    );
  // 폰 페이지는 화면 전체를 대신해 기다리는 첫 영역 — 5초 오래 걸림 글을 화면에 둔다(앱 구성 페이지와 같다). 카드 안은 부속 영역
  if (loading)
    return (
      <LoadingRegion
        pending
        showSlowText={page}
        className="flex flex-col items-center gap-x3 px-x6 py-x6"
        noteClassName="self-stretch"
        fallback={
          <>
            <Skeleton radius="full" className="size-[112px]" />
            <Skeleton text="t5" className="w-full" />
            <Skeleton text="t5" className="w-full" />
          </>
        }
      />
    );
  if (data.notice)
    return (
      <div className={cn("px-x6 py-x6", resultBox)}>
        <ResultSection
          kind="empty"
          size={resultSize}
          as="h3"
          icon={<ChartPie aria-hidden />}
          title={data.notice}
        />
      </div>
    );
  if (data.items.length === 0)
    return (
      <div className={cn("px-x6 py-x6", resultBox)}>
        <ResultSection
          kind="empty"
          size={resultSize}
          as="h3"
          icon={<ChartPie aria-hidden />}
          title={t("holdings.empty")}
        />
      </div>
    );
  // 10개를 넘으면 상위 9 + "그 밖" 하나(회색) — 자산 구성 도넛과 같다(assignChartColors · chart.md). 항목은 큰 순서로 온다(composition())
  const colored = assignChartColors(data.items, {
    groupOthers: (rest) => ({
      key: "others",
      name: tc("others"),
      pct: rest.reduce((a, c) => a + c.pct, 0),
      krwValue: rest.reduce((a, c) => a + c.krwValue, 0),
    }),
  });
  const size = side ? 120 : 112;
  const count = t("unit.stocksCount", { count: data.items.length });
  const donut = (
    <Chart
      // 이름은 제목만 — 비중 · 금액은 금액 가리기를 따르는 범례가 aria-describedby 로 읽는다(통계 도넛과 같다).
      // 이름에 원값을 넣으면 가리기를 켜도 화면 읽기가 비중을 읽는다(I-wrap-b1 ε 검수 M2)
      label={t("portfolio.title")}
      legendId={legendId}
      height={size}
      style={{ width: size }}
    >
      <PieChart>
        <Pie
          data={colored}
          dataKey="pct"
          nameKey="name"
          {...chartDonutRadii(size)}
        />
      </PieChart>
      <ChartDonutCenter amount={count} />
    </Chart>
  );
  // 자산 구성 도넛과 같은 범례 한 벌(chart.md 도넛 범례) — 비중 · 금액은 금액 가리기를 따른다
  const legend = (
    <ChartDonutLegend
      id={legendId}
      aria-label={t("portfolio.title")}
      className={side ? "min-w-0 flex-1 pr-x6" : "mt-x3 px-x6"}
      items={colored.map((c) => ({
        key: c.key,
        label: c.name,
        color: c.color,
        percent: (
          <MaskAmount card="stocks.summary">{pctText(c.pct)}</MaskAmount>
        ),
        amount: (
          <MaskAmount card="stocks.summary">{formatWon(c.krwValue)}</MaskAmount>
        ),
      }))}
    />
  );
  if (side)
    return (
      <div
        className={cn(
          "flex items-center gap-x6 pb-x6 pl-x6",
          titled ? "pt-x3" : "pt-x6",
        )}
      >
        <div className="shrink-0">{donut}</div>
        {legend}
      </div>
    );
  return (
    <div className={cn("pb-x6", titled ? "pt-x3" : "pt-x6")}>
      <div className="flex justify-center px-x6">{donut}</div>
      {legend}
    </div>
  );
}
