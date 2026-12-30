import { loadFailed, type RetryableQuery } from "@/shared/api";
import {
  chartValueIntervals,
  niceDualValueAxes,
  niceValueAxis,
} from "@/shared/lib/groo/axisWidth";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Rectangle,
  XAxis,
  YAxis,
  type RectangleProps,
} from "recharts";
import {
  Chart,
  ChartDataTable,
  ChartLegendTiles,
  ChartTooltip,
  ChartTooltipContent,
  assignChartColors,
  chartAxisProps,
  chartGridProps,
  chartVar,
  chartXAxisProps,
  formatAxisWon,
} from "@/shared/ds/chart";
import { Skeleton, LoadingRegion } from "@/shared/ds/skeleton";
import { cn } from "@/shared/lib/cn";
import { chartColorOf } from "@/shared/lib/groo/chart-palette";
import { MINUS, formatPercent, plusOf } from "@/shared/lib/groo/format";
import { won, useMasked } from "@/shared/lib/groo/money-text";
import { HIDE_AMOUNTS_MASK } from "@/shared/lib/groo/hide-amounts-core";
import {
  BandEmpty,
  BandFailure,
  BandHead,
  HeadNote,
} from "@/shared/ui/groo/band-parts";
import {
  Body,
  HeadlessBody,
  PeriodButton,
  type Placement,
} from "./stats-parts";
import { trendNeedsDots, type StatsModel } from "./stats-model";
import { lowerFirst, withJoiners } from "@/shared/ds/i18n";

/*
 * 통계 · 추이 탭 구역(I-08 36) — 수입 · 지출 추이(ds 선 이중 축 + 지표 타일) · 저축률(고리 게이지는 화면 그림) · 월별 순저축(ds 막대, 음수 포함) ·
 * 주요 카테고리 월별 추이(ds 쌓은 막대). 차트마다 이름(role="img") + 표로 보기(42).
 */

const chartHeight = (place: Placement, band: number, card: number) =>
  place === "band" ? band : card;

/** 차트 자리 기다림 — first 는 화면(탭)의 첫 영역(추이 탭 맨 위 차트)일 때만 — 5초 글을 화면에 둔다(skeleton.md "오래 걸림 글") */
function ChartSkeleton({
  height,
  first = false,
}: {
  height: number;
  first?: boolean;
}) {
  return (
    <LoadingRegion
      pending
      showSlowText={first}
      className="contents"
      fallback={
        <>
          <Skeleton className="w-full" radius="16" style={{ height }} />
        </>
      }
    />
  );
}

function Fail({
  place,
  title,
  query,
}: {
  place: Placement;
  title: string;
  /** 이 구역이 맡는 질의 — [다시 시도] · 다시 받는 동안의 버튼 로딩(BandFailure) */
  query: RetryableQuery | readonly RetryableQuery[];
}) {
  return (
    <Body place={place}>
      <BandFailure title={title} query={query} />
    </Body>
  );
}

// ── 수입 · 지출 추이 ────────────────────────────────────────────
export function TrendSection({
  m,
  place,
}: {
  m: StatsModel;
  place: Placement;
}) {
  const { t } = useTranslation("stats");
  const { t: te } = useTranslation("expense");
  // 금액마다 제 종류를 따른다 — 수입은 수입 거래, 지출은 지출 거래 가리기도 따른다(사용자 결정 12-30, 홈과 같은 규칙). 막대 · 선 · 퍼센트는 그대로
  const maskIn = useMasked("stats.trend", "income");
  const maskOut = useMasked("stats.trend", "expense");
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const head = (
    <BandHead
      title={t("trend.title")}
      band={place === "band"}
      aside={<PeriodButton m={m} />}
    />
  );
  const height = chartHeight(place, 200, 260);
  if (m.trendFailed) {
    return (
      <>
        {head}
        <Fail place={place} title={t("loadFailed.trend")} query={m.trendQs} />
      </>
    );
  }
  if (m.rangeQ.isLoading) {
    return (
      <>
        {head}
        <Body place={place}>
          <ChartSkeleton height={height} first />
        </Body>
      </>
    );
  }
  const data = m.trendChartData;
  if (data.length === 0) {
    return (
      <>
        {head}
        <Body place={place}>
          <BandEmpty>{t("empty.trend")}</BandEmpty>
        </Body>
      </>
    );
  }
  const sumIn = data.reduce((s, d) => s + d.income, 0);
  const sumOut = data.reduce((s, d) => s + d.expense, 0);
  const dual = !hidden.has("income") && !hidden.has("expense");
  // 세로 눈금 — 1 · 2 · 5 간격 nice 눈금을 그대로 그린다(chart.md "축 · 격자"). 이중 축은 두 축의 칸 수를 맞춰 왼쪽 축에 건 격자에
  // 오른쪽 눈금도 선다(앱 p_chart_cartesian 과 같은 셈). 수입이 모두 0 이면 왼쪽은 0 ~ 1만 — 예전 0 ~ 1 은 "0 · 0 · 1 · 1 · 1" 이었다
  // 눈금 사이가 눈금 글 줄 높이보다 좁으면 칸 수를 줄인다(chart.md "세로 눈금이 겹치면 수를 줄입니다")
  // 눈금 글도 그 축의 종류로 가린다 — 이중 축은 왼쪽 수입 · 오른쪽 지출. 눈금 셈은 글과 상관없어 두 번 세어 한쪽씩 쓴다
  const axisIn = (v: number, ticks: readonly number[]) =>
    maskIn(formatAxisWon(v, ticks));
  const axisOut = (v: number, ticks: readonly number[]) =>
    maskOut(formatAxisWon(v, ticks));
  const axisText = hidden.has("expense") ? axisIn : axisOut;
  const room = chartValueIntervals(height);
  const incomes = data.map((d) => d.income);
  const expenses = data.map((d) => d.expense);
  const dualAxes = dual
    ? {
        left: niceDualValueAxes(incomes, expenses, axisIn, room).left,
        right: niceDualValueAxes(incomes, expenses, axisOut, room).right,
      }
    : null;
  const incomeScale =
    dualAxes?.left ??
    niceValueAxis(
      data.flatMap((d) => [
        ...(hidden.has("income") ? [] : [d.income]),
        ...(hidden.has("expense") ? [] : [d.expense]),
      ]),
      axisText,
      room,
    );
  const legendId = `stats-trend-legend-${place}`;
  const name = t("chart.trendName", {
    period: m.periodLbl,
    income: maskIn(won(sumIn)),
    expense: maskOut(won(sumOut)),
  });
  return (
    <>
      {head}
      <Body place={place}>
        <ChartLegendTiles
          id={legendId}
          items={[
            {
              key: "income",
              label: te("income"),
              color: "blue",
              total: maskIn(won(sumIn)),
            },
            {
              key: "expense",
              label: te("expense"),
              color: "red",
              total: maskOut(won(sumOut)),
            },
          ]}
          hidden={hidden}
          onHiddenChange={setHidden}
        />
        <Chart
          label={name}
          legendId={legendId}
          height={height}
          dots={trendNeedsDots(data, hidden)}
          // 순저축 막대(· 여러 달이면 주요 카테고리 월별 추이)와 같은 기간 — 가장 좁은 차트로 건너뛰기를 한 번 세고 같은 날짜 글을 쓴다
          xGroup={m.trendXGroup}
        >
          <AreaChart data={data}>
            <CartesianGrid {...chartGridProps} yAxisId="income" />
            <XAxis
              dataKey="month"
              {...chartXAxisProps(data.map((d) => d.tick))}
            />
            <YAxis
              yAxisId="income"
              {...incomeScale}
              {...chartAxisProps(dual ? { color: "blue" } : {})}
            />
            {dualAxes && (
              <YAxis
                yAxisId="expense"
                orientation="right"
                {...dualAxes.right}
                {...chartAxisProps({ color: "red" })}
              />
            )}
            <ChartTooltip
              content={
                <ChartTooltipContent
                  valueFormatter={(v, key) =>
                    (key === "expense" ? maskOut : maskIn)(won(Number(v)))
                  }
                />
              }
            />
            {!hidden.has("income") && (
              <Area
                yAxisId="income"
                dataKey="income"
                name={te("income")}
                stroke={chartVar("blue")}
              />
            )}
            {!hidden.has("expense") && (
              <Area
                yAxisId={dual ? "expense" : "income"}
                dataKey="expense"
                name={te("expense")}
                stroke={chartVar("red")}
              />
            )}
          </AreaChart>
        </Chart>
        <ChartDataTable
          caption={name}
          columns={[
            m.useDailyTrend ? t("chart.tableDate") : t("chart.tableMonth"),
            te("income"),
            te("expense"),
          ]}
          rows={data.map((d) => [
            d.month,
            maskIn(won(d.income)),
            maskOut(won(d.expense)),
          ])}
        />
      </Body>
    </>
  );
}

// ── 저축률 ──────────────────────────────────────────────────────
/** 비율 자리에 낼 값이 없을 때(수입 0) — 퍼센트 규칙의 "숫자가 아니면 —" 와 같은 글자 */
const NO_RATE = "—";
const RING_R = 48;
const RING_C = 2 * Math.PI * RING_R;

/**
 * 저축률 — 머리 없는 구역. 고리 게이지 108 px 고정 — 고리 모양과 고리 안 글(이름 t2-static · 값 t9-static)은 디자인 틀이라 글자 크기
 * 설정을 따르지 않는다(DESIGN.md Typography "그대로 두는 것" — 고리, groo-design #260). 같은 값은 고리 옆 · 아래 문장(t5) · 저축 줄이
 * 커지는 글로 읽는다. 화면 그림(스펙 부품 없음)이라 모양 그대로, 글은 역할 이름.
 * 지출 · 저축 비율 막대는 장식 막대(8 · 끝 둥글게 · 값은 글이 말한다).
 */
export function SavingsRateSection({
  m,
  place,
}: {
  m: StatsModel;
  place: Placement;
}) {
  const { t } = useTranslation("stats");
  // 금액마다 제 종류를 따른다 — 수입은 수입, 지출은 지출, 순저축(= 수입 − 지출)은 둘 중 하나만 가려도 가린다(net). 비율은 그대로
  const maskIn = useMasked("stats.trend", "income");
  const maskOut = useMasked("stats.trend", "expense");
  const maskNet = useMasked("stats.trend", "net");
  if (loadFailed(m.rangeQ)) {
    // 폰은 질의 하나 = 상자 하나 — 같은 질의를 먹는 뒤 띠는 상자를 또 그리지 않는다(앞 띠가 말한다). 데스크톱은 카드마다 그대로
    if (place === "band") return null;
    return (
      <HeadlessBody place={place}>
        <BandFailure
          title={t("loadFailed.trend")}
          query={m.rangeQ}
          titleId={null}
        />
      </HeadlessBody>
    );
  }
  if (m.rangeQ.isLoading) {
    return (
      <HeadlessBody place={place}>
        <LoadingRegion
          pending
          className="contents"
          fallback={
            <>
              <div className="flex items-center gap-x4">
                <Skeleton radius="full" className="size-[108px] shrink-0" />
                <div className="flex-1">
                  <Skeleton text="t5" className="w-2/3" />
                  <Skeleton className="mt-x3 h-[8px] w-full" radius="full" />
                </div>
              </div>
            </>
          }
        />
      </HeadlessBody>
    );
  }
  // 비율도 순저축과 같은 조건(net — 수입 · 지출 중 하나라도 가리면)으로 가린다(사용자 결정 12-30). 비율과 보이는 금액 하나면 가린
  // 금액이 셈 한 번에 드러난다. 고리는 트랙만 · 가운데 가린 점, 막대는 나눔 없이 회색 하나, 줄 이름은 % 없이. 금액은 제 종류 그대로
  const ratesHidden = maskNet.hidden;
  // 수입이 없으면 비율 자리는 모두 "—"(DESIGN.md "퍼센트" — 숫자가 아니면), 문장은 낼 수 없다고 말한다 — 가린 동안은 "수입 없음" 도
  // 드러내지 않게 가린 문장 하나로 말한다
  const pct = (v: number | null) =>
    ratesHidden
      ? HIDE_AMOUNTS_MASK
      : v == null
        ? NO_RATE
        : formatPercent(v, "progress");
  const insight =
    m.saveRate == null && !ratesHidden
      ? t("trend.savingsNoIncome")
      : t("trend.savingsInsight", { pct: pct(m.saveRate) });
  const named = (label: string, v: number | null) =>
    ratesHidden ? label : `${label} ${pct(v)}`;
  const rows = [
    {
      key: "in",
      name: m.statLabelIn,
      value: maskIn(won(Math.round(m.avgIn))),
      dot: "bg-fg-neutral-subtle",
    },
    {
      key: "out",
      name: named(m.statLabelOut, m.spendRate),
      value: maskOut(won(Math.round(m.avgOut))),
      dot: "bg-fg-critical",
    },
    {
      key: "save",
      name: named(m.statLabelSave, m.saveRate),
      value: maskNet(won(Math.round(m.avgSave))),
      dot: "bg-fg-brand",
    },
  ];
  return (
    <HeadlessBody place={place}>
      <div
        className={cn(
          "flex gap-x5",
          place === "band" ? "flex-col" : "flex-row items-center gap-x8",
        )}
      >
        <div
          className={cn(
            "flex items-center gap-x4",
            // 폰: 문장 칸이 8em 보다 좁아지면(글자 크기 200%) 문장이 고리 아래로 내려간다 — 낱말 가운데서 꺾이지 않게(v114 단어 단위)
            place === "band" ? "flex-wrap gap-y-x3" : "shrink-0",
          )}
        >
          <div
            data-slot="stats-savings-ring"
            className="relative size-[108px] shrink-0"
          >
            <svg viewBox="0 0 108 108" className="size-full" aria-hidden>
              <circle
                cx="54"
                cy="54"
                r={RING_R}
                fill="none"
                stroke="var(--color-bg-neutral-weak)"
                strokeWidth="10"
              />
              {!ratesHidden && (
                <circle
                  data-slot="stats-savings-ring-fill"
                  cx="54"
                  cy="54"
                  r={RING_R}
                  fill="none"
                  stroke="var(--color-fg-brand)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={`${(RING_C * (m.saveRate ?? 0)) / 100} ${RING_C}`}
                  transform="rotate(-90 54 54)"
                />
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-t2-static font-medium text-fg-neutral-subtle">
                {t("trend.savingsRate")}
              </span>
              <span
                data-slot="stats-savings-ring-value"
                className="text-t9-static font-bold tabular-nums text-fg-neutral"
              >
                {pct(m.saveRate)}
              </span>
            </div>
          </div>
          {place === "band" && (
            <p
              data-slot="stats-savings-insight"
              className="m-0 min-w-[8em] flex-1 basis-[8em] text-t5 font-bold text-fg-neutral"
            >
              {insight}
            </p>
          )}
        </div>
        <div className="min-w-0 flex-1">
          {place === "card" && (
            <p className="m-0 mb-x3 text-t5 font-bold text-fg-neutral">
              {insight}
            </p>
          )}
          {/* 장식 막대 — 값은 아래 글이 말한다 */}
          <div
            aria-hidden
            data-slot="stats-savings-bar"
            className={cn(
              "flex h-[8px] gap-x0_5 overflow-hidden rounded-full",
              // 가리면 나눔 없이 회색 하나 — 고리 트랙과 같은 색
              ratesHidden && "bg-bg-neutral-weak",
            )}
          >
            {!ratesHidden && (
              <>
                <div
                  className="rounded-full bg-fg-critical"
                  style={{ width: `${m.spendRate ?? 0}%` }}
                />
                <div
                  className="rounded-full bg-fg-brand"
                  style={{ width: `${m.saveRate ?? 0}%` }}
                />
              </>
            )}
          </div>
          <ul className="m-0 mt-x3 flex list-none flex-col gap-x2 p-0">
            {rows.map((r) => (
              <li
                key={r.key}
                className="flex flex-wrap items-baseline justify-between gap-x-x3 text-t5"
              >
                <span className="inline-flex min-w-0 items-center gap-x2 text-fg-neutral">
                  <span
                    aria-hidden
                    className={cn("size-[8px] shrink-0 rounded-full", r.dot)}
                  />
                  {r.name}
                </span>
                <span className="shrink-0 text-end font-bold tabular-nums text-fg-neutral">
                  {withJoiners(r.value)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </HeadlessBody>
  );
}

// ── 월별(일별) 순저축 ────────────────────────────────────────────
type SavingsBarProps = RectangleProps & { value?: number | [number, number] };
function SavingsShape(props: SavingsBarProps) {
  const v = Array.isArray(props.value) ? props.value[1] : props.value;
  // 음수 막대는 아래 두 모서리로 — 0 선에 붙은 쪽이 각진다
  return (
    <Rectangle {...props} radius={(v ?? 0) < 0 ? [0, 0, 4, 4] : [4, 4, 0, 0]} />
  );
}

export function SavingsBarsSection({
  m,
  place,
}: {
  m: StatsModel;
  place: Placement;
}) {
  const { t } = useTranslation("stats");
  // 순저축(= 수입 − 지출)은 수입 · 지출 중 하나만 가려도 가린다(net — 둘 중 하나가 보이면 나머지가 드러난다). 막대 길이는 그대로
  const mask = useMasked("stats.trend", "net");
  const title = m.useDailyTrend
    ? t("trend.dailySavings")
    : t("trend.monthlySavings");
  const head = (
    <BandHead
      title={title}
      band={place === "band"}
      aside={<HeadNote>{t("trend.savingsFormula")}</HeadNote>}
    />
  );
  const height = chartHeight(place, 180, 220);
  if (m.trendFailed) {
    // 폰은 질의 하나 = 상자 하나 — 같은 질의를 먹는 뒤 띠는 상자를 또 그리지 않는다(앞 띠가 말한다). 데스크톱은 카드마다 그대로
    if (place === "band") return null;
    return (
      <>
        {head}
        <Fail place={place} title={t("loadFailed.trend")} query={m.trendQs} />
      </>
    );
  }
  if (m.rangeQ.isLoading) {
    return (
      <>
        {head}
        <Body place={place}>
          <ChartSkeleton height={height} />
        </Body>
      </>
    );
  }
  // 막대마다 제 색(0 이상 파랑 · 음수 빨강) — 값 행에 fill 로 실어 툴팁 네모도 짚은 막대 색을 따른다(ChartTooltipContent 는
  // 계열 색이 없으면 그 값의 fill 을 쓴다, 디자인시스템 판정 2026-12-30 17번)
  const data = m.trendChartData.map((d) => ({
    ...d,
    fill: chartVar(d.savings < 0 ? "red" : "blue"),
  }));
  if (data.length === 0) {
    return (
      <>
        {head}
        <Body place={place}>
          <BandEmpty>{t("empty.monthlyData")}</BandEmpty>
        </Body>
      </>
    );
  }
  const signed = (v: number) => plusOf(v) + won(Math.abs(v)).replace(MINUS, "");
  const name = t("chart.savingsName", {
    period: m.periodLbl,
    unit: lowerFirst(title),
  });
  return (
    <>
      {head}
      <Body place={place}>
        <Chart label={name} height={height} xGroup={m.trendXGroup}>
          <BarChart data={data}>
            <CartesianGrid {...chartGridProps} />
            <XAxis
              dataKey="month"
              {...chartXAxisProps(data.map((d) => d.tick))}
            />
            <YAxis
              {...niceValueAxis(
                data.map((d) => d.savings),
                (v, ticks) => mask(formatAxisWon(v, ticks)),
                chartValueIntervals(height),
              )}
              {...chartAxisProps()}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  valueFormatter={(v) => mask(signed(Number(v)))}
                />
              }
            />
            <Bar
              dataKey="savings"
              name={t("trend.savings")}
              shape={(p: unknown) => (
                <SavingsShape {...(p as SavingsBarProps)} />
              )}
            >
              {data.map((d, i) => (
                <Cell key={i} fill={d.fill} />
              ))}
            </Bar>
          </BarChart>
        </Chart>
        <ChartDataTable
          caption={name}
          columns={[
            m.useDailyTrend ? t("chart.tableDate") : t("chart.tableMonth"),
            t("trend.savings"),
          ]}
          rows={data.map((d) => [d.month, mask(signed(d.savings))])}
        />
      </Body>
    </>
  );
}

// ── 주요 카테고리 월별 추이 ──────────────────────────────────────
export function CatTrendSection({
  m,
  place,
}: {
  m: StatsModel;
  place: Placement;
}) {
  const { t } = useTranslation("stats");
  // 주요 카테고리 월별 추이는 지출 카테고리다 — 지출 거래 가리기도 따른다
  const mask = useMasked("stats.trend", "expense");
  const head = (
    <BandHead
      title={t("trend.catTrendTitle")}
      band={place === "band"}
      aside={<HeadNote>{t("trend.catTrendTop3")}</HeadNote>}
    />
  );
  if (loadFailed(m.rangeQ)) {
    // 폰은 질의 하나 = 상자 하나 — 같은 질의를 먹는 뒤 띠는 상자를 또 그리지 않는다(앞 띠가 말한다). 데스크톱은 카드마다 그대로
    if (place === "band") return null;
    return (
      <>
        {head}
        <Fail place={place} title={t("loadFailed.trend")} query={m.rangeQ} />
      </>
    );
  }
  if (m.rangeQ.isLoading) {
    return (
      <>
        {head}
        <Body place={place}>
          <ChartSkeleton height={chartHeight(place, 150, 180)} />
        </Body>
      </>
    );
  }
  const tops = m.catTrendTop3.map((c) => ({
    id: String(c.categoryRowId ?? "none"),
    name: c.categoryName ?? t("uncategorized"),
    saved:
      c.categoryRowId != null
        ? chartColorOf(m.categoryById.get(c.categoryRowId)?.color)
        : null,
  }));
  const colored = assignChartColors(tops, { colorOf: (s) => s.saved });
  const rows = m.catTrendData.map((d) => {
    const row: Record<string, number | string> = { label: d.label };
    colored.forEach((_, i) => {
      row[`c${i}`] = d.parts[i] ?? 0;
    });
    return row;
  });
  const name = t("chart.catTrendName", { period: m.periodLbl });
  const catHeight = chartHeight(place, 180, 220);
  return (
    <>
      {head}
      <Body place={place}>
        <ul
          aria-label={t("trend.catTrendTop3")}
          className="m-0 mb-x2 flex list-none flex-wrap gap-x3 p-0 text-t3 text-fg-neutral-subtle"
        >
          {colored.map((c) => (
            <li key={c.id} className="inline-flex items-center gap-x1_5">
              <span
                aria-hidden
                className="size-[8px] shrink-0 rounded-full"
                style={{ background: c.fill }}
              />
              {c.name}
            </li>
          ))}
        </ul>
        <Chart
          label={name}
          height={catHeight}
          // 여러 달일 때 보이는 월별 차트 — 추이(월별)와 같은 기간 · 같은 눈금 단위라 한 묶음(chart.md "같은 화면 · 같은 기간 차트", #248).
          // 날별 추이와는 단위가 달라 묶지 않는다
          xGroup={m.useDailyTrend ? undefined : m.trendXGroup}
        >
          <BarChart data={rows}>
            <CartesianGrid {...chartGridProps} />
            <XAxis
              dataKey="label"
              {...chartXAxisProps(m.catTrendData.map((d) => d.tick))}
            />
            <YAxis
              {...chartAxisProps()}
              // 그리는 눈금 = 폭을 잰 눈금 = 단위를 정한 눈금(쌓은 막대 — 칸마다 합)
              {...niceValueAxis(
                rows.map((r) =>
                  colored.reduce(
                    (sum, _, i) => sum + Number(r[`c${i}`] ?? 0),
                    0,
                  ),
                ),
                (v, ticks) => mask(formatAxisWon(v, ticks)),
                chartValueIntervals(catHeight),
              )}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  valueFormatter={(v) => mask(won(Number(v)))}
                />
              }
            />
            {colored.map((c, i) => (
              <Bar
                key={c.id}
                dataKey={`c${i}`}
                name={c.name}
                stackId="cat"
                fill={c.fill}
                radius={i === colored.length - 1 ? [4, 4, 0, 0] : 0}
              />
            ))}
          </BarChart>
        </Chart>
        <ChartDataTable
          caption={name}
          columns={[t("chart.tableMonth"), ...colored.map((c) => c.name)]}
          rows={m.catTrendData.map((d) => [
            d.label,
            ...colored.map((_, i) => mask(won(d.parts[i] ?? 0))),
          ])}
        />
      </Body>
    </>
  );
}
