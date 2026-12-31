import { loadFailed, type RetryableQuery } from "@/shared/api";
import {
  chartValueIntervals,
  niceValueAxis,
} from "@/shared/lib/groo/axisWidth";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Pin } from "lucide-react";
import { Button } from "@/shared/ds/button";
import {
  Chart,
  ChartDataTable,
  ChartLegendTiles,
  ChartTooltip,
  ChartTooltipContent,
  chartAxisProps,
  chartGridProps,
  chartVar,
  chartXAxisProps,
  formatAxisWon,
  type ChartXTick,
} from "@/shared/ds/chart";
import { List, ListItem } from "@/shared/ds/list";
import { Skeleton, LoadingRegion } from "@/shared/ds/skeleton";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@/shared/ds/segmented-control";
import {
  lowerFirst,
  META_SEPARATOR,
  withCommaBreaks,
  withJoiners,
} from "@/shared/ds/i18n";
import { cn } from "@/shared/lib/cn";
import { formatMonthTicks, monthAxisTicks } from "@/shared/lib/date";
import { formatPercent } from "@/shared/lib/groo/format";
import { won, useMasked } from "@/shared/lib/groo/money-text";
import {
  BandEmpty,
  BandFailure,
  BandHead,
  Desc,
} from "@/shared/ui/groo/band-parts";
import {
  fixedShareTexts,
  splitFixed,
  type FixedSplit,
} from "@/entities/expense";
import type {
  CategoryBreakdown,
  ExpenseCategory,
  MonthlyTrend,
} from "@/entities/expense";
import { useMonthlyTrend } from "@/features/expense";
import { Body, PeriodButton, type Placement } from "./stats-parts";
import { bucketsToToday, type StatsModel } from "./stats-model";

/*
 * 통계 · 고정/변동 탭 구역(I-08 38) — 한 기간의 수입 · 지출을 고정과 변동(고정 제외)으로 나눠 보여 준다.
 * 서버가 내리는 건 전체와 그 가운데 고정인 몫뿐이다. 변동은 `전체 − 고정` 으로 이 화면이 구한다(`splitFixed`).
 * 두 계열의 색은 차트 배정 차례 첫 두 색 — 고정 파랑 · 변동 초록(Q1-A1, 지출 · 수입 탭 같은 색). 색만으로 가르지 않게 막대 옆에 늘 이름과 숫자가 붙는다.
 */

type Kind = "expense" | "income";

const FIXED_COLOR = chartVar("blue");
const VARIABLE_COLOR = chartVar("green");
const swatchColor = (fixed: boolean) => (fixed ? FIXED_COLOR : VARIABLE_COLOR);

/** 고정(파랑) / 변동(초록) 견본 */
function Swatch({ fixed }: { fixed: boolean }) {
  return (
    <span
      aria-hidden
      // 이름이 여러 줄이면 첫 줄의 가운데(한 줄이면 줄 가운데와 같다)
      className="mt-[calc((1lh-10px)/2)] inline-block size-[10px] shrink-0 rounded-[2px]"
      style={{ background: swatchColor(fixed) }}
    />
  );
}

/** 한 줄 비율 막대 — 왼쪽이 고정, 오른쪽이 변동. 폭은 전체에 대한 비율이다. 전체가 0 이면 빈 트랙만 그린다 */
function RatioBar({
  split,
  ariaLabel,
}: {
  split: FixedSplit;
  ariaLabel: string;
}) {
  const fixedPct = split.total === 0 ? 0 : (split.fixed / split.total) * 100;
  const shares = fixedShareTexts(split);
  // 차트 그림 안의 글 — 글자 크기 설정을 따르지 않는다(chart.md "글자 크기"). 크게 읽는 값은 아래 범례다
  const cell =
    "flex h-full items-center justify-center overflow-hidden whitespace-nowrap text-t2-static font-bold text-fg-neutral-inverted";
  return (
    <div
      role="img"
      aria-label={ariaLabel}
      className="flex min-h-[28px] overflow-hidden rounded-r2 bg-bg-neutral-weak"
    >
      {split.fixed > 0 && (
        <div
          className={cell}
          style={{ width: `${fixedPct}%`, background: FIXED_COLOR }}
        >
          {fixedPct >= 14 ? shares.fixed : ""}
        </div>
      )}
      {split.variable > 0 && (
        <div
          className={cn(cell, "flex-1")}
          style={{ background: VARIABLE_COLOR }}
        >
          {100 - fixedPct >= 14 ? shares.variable : ""}
        </div>
      )}
    </div>
  );
}

function Failure({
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

// ── 지출 · 수입 개요 ─────────────────────────────────────────────
export function FixedOverviewSection({
  m,
  kind,
  place,
}: {
  m: StatsModel;
  kind: Kind;
  place: Placement;
}) {
  const { t } = useTranslation("stats");
  // 금액마다 제 종류를 따른다 — 지출 쪽은 지출 거래, 수입 쪽은 수입 거래 가리기도 따른다(사용자 결정 12-30). 막대 · 비율은 그대로
  const mask = useMasked("stats.fixed", kind);
  const head = (
    <BandHead
      title={t(`fixed.${kind}.title`)}
      band={place === "band"}
      aside={kind === "expense" ? <PeriodButton m={m} /> : undefined}
    />
  );
  if (loadFailed(m.rangeQ)) {
    if (place === "band" && kind !== "expense") return null;
    return (
      <>
        {head}
        <Failure place={place} title={t("loadFailed.fixed")} query={m.rangeQ} />
      </>
    );
  }
  const summary = m.rangeQ.data;
  if (m.rangeQ.isLoading || !summary) {
    return (
      <>
        {head}
        <Body place={place}>
          <LoadingRegion
            pending
            showSlowText={kind === "expense"}
            className="contents"
            fallback={
              <>
                {/* 비율 막대는 안에 % 글(t2)이 있다 — 글 줄 높이(t2)를 따르되 막대 최소 28 은 지킨다(실제 막대 min-h 28 과 같은 셈) */}
                <Skeleton
                  text="t2"
                  className="min-h-[28px] w-full"
                  radius="8"
                />
                <Skeleton text="t5" className="mt-x4 w-1/2" />
                <Skeleton text="t5" className="mt-x2 w-2/3" />
              </>
            }
          />
        </Body>
      </>
    );
  }
  const split =
    kind === "expense"
      ? splitFixed(summary.totalExpense, summary.fixedExpense)
      : splitFixed(summary.totalIncome, summary.fixedIncome);
  if (split.total === 0) {
    return (
      <>
        {head}
        <Body place={place}>
          <BandEmpty>{t(`fixed.${kind}.none`)}</BandEmpty>
        </Body>
      </>
    );
  }
  const shares = fixedShareTexts(split);
  const noFixed = split.fixed === 0;
  const figures = [
    {
      key: "total",
      label: t(`fixed.total.${kind}`),
      value: split.total,
      swatch: null,
      sub: null,
    },
    {
      key: "fixed",
      label: t(`fixed.fixed.${kind}`),
      value: split.fixed,
      swatch: true,
      sub: shares.fixed,
    },
    {
      key: "variable",
      label: t(`fixed.variable.${kind}`),
      value: split.variable,
      swatch: false,
      sub: shares.variable,
    },
  ];
  const label = (f: (typeof figures)[number]) => (
    <span className="inline-flex items-start gap-x1_5">
      {f.swatch != null && <Swatch fixed={f.swatch} />}
      <span className="flex min-w-0 flex-wrap items-center gap-x1_5">
        <span>{f.label}</span>
        {f.sub && <span className="text-fg-neutral-subtle">{f.sub}</span>}
      </span>
    </span>
  );
  return (
    <>
      {head}
      <Body place={place} className={place === "band" ? "px-0" : undefined}>
        <div className={place === "band" ? "px-x6" : undefined}>
          <RatioBar
            split={split}
            ariaLabel={t("fixed.bar.aria", {
              kind: lowerFirst(t(`fixed.total.${kind}`)),
              fixed: shares.fixed,
              variable: shares.variable,
            })}
          />
        </div>
        {place === "band" ? (
          // 폰은 한 줄에 하나 — 이름 · 값 키-값 줄
          <List className="mt-x3">
            {figures.map((f) => (
              <ListItem
                key={f.key}
                title={label(f)}
                suffix={
                  <span className="text-end font-bold tabular-nums text-fg-neutral">
                    {withCommaBreaks(mask(won(f.value)))}
                  </span>
                }
              />
            ))}
          </List>
        ) : (
          <dl className="m-0 mt-x4 grid grid-cols-[repeat(3,minmax(0,1fr))] gap-x4">
            {figures.map((f) => (
              <div key={f.key} className="min-w-0">
                <dt className="text-t3 font-medium text-fg-neutral-subtle">
                  {label(f)}
                </dt>
                <dd className="m-0 mt-x0_5 text-t5 font-bold tabular-nums text-fg-neutral">
                  {withCommaBreaks(mask(won(f.value)))}
                </dd>
              </div>
            ))}
          </dl>
        )}
        <div className={cn("mt-x3", place === "band" && "px-x6")}>
          {noFixed ? (
            <>
              <Desc>{t("fixed.empty.desc")}</Desc>
              <Button
                type="button"
                variant="neutralOutline"
                size="small"
                className="mt-x3"
                onClick={() => m.setManageOpen(true)}
              >
                {t("fixed.manage")}
              </Button>
            </>
          ) : (
            <Desc>
              {t(`fixed.insight.${kind}`, {
                pct: shares.fixed,
                // "0.1% 미만이" / "33.2%가" — 값 끝 글자에 따라(0.05% 미만이면 글이 "미만" 으로 끝난다)
                josa:
                  split.fixedPercent > 0 && split.fixedPercent < 0.05
                    ? "이"
                    : "가",
              })}{" "}
              <strong className="font-bold text-fg-neutral">
                {withJoiners(mask(won(split.variable)))}
              </strong>
              {t("fixed.insight.tail")}
            </Desc>
          )}
        </div>
      </Body>
    </>
  );
}

// ── 월별 고정 · 변동 추이 ────────────────────────────────────────
interface MonthRow {
  label: string;
  tick: ChartXTick;
  fixed: number;
  variable: number;
}

function toRows(
  src: { year: number; month: number; total: number; fixed?: number }[],
): MonthRow[] {
  const labels = formatMonthTicks(src);
  const ticks = monthAxisTicks(src);
  return src.map((r, i) => {
    const s = splitFixed(r.total, r.fixed);
    return {
      label: labels[i]!,
      tick: ticks[i]!,
      fixed: s.fixed,
      variable: s.variable,
    };
  });
}

export function FixedTrendSection({
  m,
  place,
}: {
  m: StatsModel;
  place: Placement;
}) {
  const { t } = useTranslation("stats");
  const [kind, setKind] = useState<Kind>("expense");
  // 보는 종류의 거래 가리기도 따른다 — 지출이면 지출, 수입이면 수입
  const mask = useMasked("stats.fixed", kind);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  // 한 달만 고른 기간이면 막대가 하나뿐이라 의미가 없다 — 그때는 최근 6개월을 보여 준다
  const trendQ = useMonthlyTrend(6);
  // 지출 · 수입 고르기는 받아 둔 이 추이만 바꾼다 — 받지 못했으면(실패) 바꿀 것이 없어 함께 숨긴다. 실패 안내 옆에 홀로 남지 않게
  const renderHead = (failed: boolean) => (
    <BandHead
      title={t("fixed.trend.title")}
      band={place === "band"}
      aside={
        failed ? undefined : (
          // 자리 폭 = (가장 긴 칸 글 + 좌우 24) × 칸 수 + 8(칸 글은 글자 배율을 따르지 않는다). 제목이 머리 폭 50% 를 지키고, 넘치면 머리 아래 오른쪽 끝으로 내려간다
          <div className="w-max max-w-full">
            <SegmentedControl
              aria-label={t("fixed.trend.kindAria")}
              value={kind}
              onValueChange={(v) => setKind(v as Kind)}
            >
              <SegmentedControlItem value="expense">
                {t("fixed.kind.expense")}
              </SegmentedControlItem>
              <SegmentedControlItem value="income">
                {t("fixed.kind.income")}
              </SegmentedControlItem>
            </SegmentedControl>
          </div>
        )
      }
    />
  );
  const head = renderHead(false);
  const height = place === "band" ? 200 : 260;
  if (loadFailed(m.rangeQ)) {
    // 폰은 질의 하나 = 상자 하나 — 같은 질의를 먹는 뒤 띠는 상자를 또 그리지 않는다(앞 띠가 말한다). 데스크톱은 카드마다 그대로
    if (place === "band") return null;
    return (
      <>
        {renderHead(true)}
        <Failure place={place} title={t("loadFailed.fixed")} query={m.rangeQ} />
      </>
    );
  }
  const summary = m.rangeQ.data;
  const buckets = summary?.monthlyBuckets ?? [];
  const useRange = buckets.length >= 2;
  if (!useRange && loadFailed(trendQ)) {
    return (
      <>
        {renderHead(true)}
        <Failure place={place} title={t("loadFailed.fixed")} query={trendQ} />
      </>
    );
  }
  if (m.rangeQ.isLoading || !summary || (!useRange && trendQ.isLoading)) {
    return (
      <>
        {head}
        <Body place={place}>
          <Skeleton
            aria-hidden
            className="w-full"
            radius="16"
            style={{ height }}
          />
        </Body>
      </>
    );
  }
  const trend: MonthlyTrend[] = trendQ.data ?? [];
  const rows = useRange
    ? toRows(
        // 가로축은 이번 달에서 끝난다(chart.md "오늘 뒤는 그리지 않습니다") — 서버가 채워 보낸 앞날 달은 그리지 않는다
        bucketsToToday(buckets, new Date()).map((b) => ({
          year: b.year,
          month: b.month,
          total: kind === "expense" ? b.totalExpense : b.totalIncome,
          fixed: kind === "expense" ? b.fixedExpense : b.fixedIncome,
        })),
      )
    : toRows(
        trend.map((x) => ({
          year: x.year,
          month: x.month,
          total: kind === "expense" ? x.totalExpense : x.totalIncome,
          fixed: kind === "expense" ? x.fixedExpense : x.fixedIncome,
        })),
      );
  if (!rows.some((r) => r.fixed + r.variable > 0)) {
    return (
      <>
        {head}
        <Body place={place}>
          <BandEmpty>{t("empty.trend")}</BandEmpty>
        </Body>
      </>
    );
  }
  const sumFixed = rows.reduce((s, r) => s + r.fixed, 0);
  const sumVariable = rows.reduce((s, r) => s + r.variable, 0);
  const name = t("chart.fixedName", {
    kind: lowerFirst(t(`fixed.kind.${kind}`)),
  });
  const legendId = `stats-fixed-legend-${place}`;
  const showFixed = !hidden.has("fixed");
  const showVariable = !hidden.has("variable");
  return (
    <>
      {head}
      <Body place={place}>
        {!useRange && <Desc className="mb-x2">{t("fixed.trend.recent")}</Desc>}
        <ChartLegendTiles
          id={legendId}
          items={[
            {
              key: "fixed",
              label: t("fixed.legend.fixed"),
              color: "blue",
              total: mask(won(sumFixed)),
            },
            {
              key: "variable",
              label: t("fixed.legend.variable"),
              color: "green",
              total: mask(won(sumVariable)),
            },
          ]}
          hidden={hidden}
          onHiddenChange={setHidden}
        />
        <Chart label={name} legendId={legendId} height={height}>
          <BarChart data={rows}>
            <CartesianGrid {...chartGridProps} />
            <XAxis
              dataKey="label"
              {...chartXAxisProps(rows.map((r) => r.tick))}
            />
            <YAxis
              // 쌓은 막대 — 칸마다 보이는 계열의 합. 1 · 2 · 5 간격 nice 눈금을 그대로 그린다(chart.md "축 · 격자")
              {...niceValueAxis(
                rows.map(
                  (r) =>
                    (hidden.has("fixed") ? 0 : r.fixed) +
                    (hidden.has("variable") ? 0 : r.variable),
                ),
                (v, ticks) => mask(formatAxisWon(v, ticks)),
                chartValueIntervals(height),
              )}
              {...chartAxisProps()}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  valueFormatter={(v) => mask(won(Number(v)))}
                />
              }
            />
            {showFixed && (
              <Bar
                dataKey="fixed"
                name={t("fixed.legend.fixed")}
                stackId="a"
                fill={FIXED_COLOR}
                radius={showVariable ? 0 : [4, 4, 0, 0]}
              />
            )}
            {showVariable && (
              <Bar
                dataKey="variable"
                name={t("fixed.legend.variable")}
                stackId="a"
                fill={VARIABLE_COLOR}
              />
            )}
          </BarChart>
        </Chart>
        <ChartDataTable
          caption={name}
          columns={[
            t("chart.tableMonth"),
            t("fixed.legend.fixed"),
            t("fixed.legend.variable"),
          ]}
          rows={rows.map((r) => [
            r.label,
            mask(won(r.fixed)),
            mask(won(r.variable)),
          ])}
        />
      </Body>
    </>
  );
}

// ── 카테고리별 고정 · 변동 ───────────────────────────────────────
interface CategoryRow {
  key: string;
  name: string;
  total: number;
  fixed: number;
}

/** 지출 카테고리를 부모 단위로 묶어 고정 · 변동 몫을 합친다 — 도넛과 같은 묶음 규칙 */
function categoryRows(
  breakdown: CategoryBreakdown[],
  categoryById: Map<number, ExpenseCategory>,
  uncategorized: string,
): CategoryRow[] {
  const map = new Map<string, CategoryRow>();
  for (const c of breakdown) {
    if (c.expenseType !== "EXPENSE") continue;
    const groupId = c.parentCategoryRowId ?? c.categoryRowId;
    const key = groupId == null ? "none" : String(groupId);
    let row = map.get(key);
    if (!row) {
      row = {
        key,
        name:
          c.parentCategoryName ??
          c.categoryName ??
          (groupId != null ? categoryById.get(groupId)?.categoryName : null) ??
          uncategorized,
        total: 0,
        fixed: 0,
      };
      map.set(key, row);
    }
    const s = splitFixed(c.totalAmount, c.fixedAmount);
    row.total += s.total;
    row.fixed += s.fixed;
  }
  return [...map.values()]
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total);
}

const CATEGORY_LIMIT = 8;

export function FixedCategorySection({
  m,
  place,
}: {
  m: StatsModel;
  place: Placement;
}) {
  const { t } = useTranslation("stats");
  // 지출 카테고리만 싣는다 — 지출 거래 가리기도 따른다
  const mask = useMasked("stats.fixed", "expense");
  const head = (
    <BandHead title={t("fixed.category.title")} band={place === "band"} />
  );
  if (loadFailed(m.rangeQ)) {
    // 폰은 질의 하나 = 상자 하나 — 같은 질의를 먹는 뒤 띠는 상자를 또 그리지 않는다(앞 띠가 말한다). 데스크톱은 카드마다 그대로
    if (place === "band") return null;
    return (
      <>
        {head}
        <Failure place={place} title={t("loadFailed.fixed")} query={m.rangeQ} />
      </>
    );
  }
  const summary = m.rangeQ.data;
  if (m.rangeQ.isLoading || !summary) {
    return (
      <>
        {head}
        <Body place={place}>
          <LoadingRegion
            pending
            className="contents"
            fallback={
              <>
                <div className="flex flex-col gap-x4">
                  {[0, 1, 2].map((i) => (
                    <div key={i}>
                      <Skeleton text="t4" className="w-1/2" />
                      <Skeleton
                        className="mt-x1_5 h-[8px] w-full"
                        radius="full"
                      />
                    </div>
                  ))}
                </div>
              </>
            }
          />
        </Body>
      </>
    );
  }
  const cats = categoryRows(
    summary.categoryBreakdown,
    m.categoryById,
    t("uncategorized"),
  );
  if (cats.length === 0) return null;
  const shown = cats.slice(0, CATEGORY_LIMIT);
  const max = Math.max(1, ...shown.map((r) => r.total));
  return (
    <>
      {head}
      <Body place={place}>
        <ul className="m-0 flex list-none flex-col gap-x4 p-0">
          {shown.map((r) => {
            const s = splitFixed(r.total, r.fixed);
            return (
              <li key={r.key}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-x3">
                  <span className="min-w-[8rem] flex-1 text-t4 font-bold text-fg-neutral [overflow-wrap:anywhere]">
                    {r.name}
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-t4 font-bold tabular-nums text-fg-neutral">
                    {withJoiners(mask(won(s.total)))}
                  </span>
                </div>
                {/* 장식 막대 — 값은 옆 금액이 말한다 */}
                <div
                  aria-hidden
                  className="mt-x1_5 h-[8px] overflow-hidden rounded-full bg-bg-neutral-weak"
                >
                  <div
                    className="flex h-full overflow-hidden rounded-full"
                    style={{ width: `${(s.total / max) * 100}%` }}
                  >
                    {s.fixed > 0 && (
                      <div
                        style={{
                          width: `${(s.fixed / s.total) * 100}%`,
                          background: FIXED_COLOR,
                        }}
                      />
                    )}
                    {s.variable > 0 && (
                      <div
                        className="flex-1"
                        style={{ background: VARIABLE_COLOR }}
                      />
                    )}
                  </div>
                </div>
                {s.fixed > 0 && (
                  <p className="m-0 mt-x1 text-t3 text-fg-neutral-subtle">
                    {t("fixed.category.fixedPart", {
                      pct: formatPercent(s.fixedPercent, "share"),
                    })}
                    {place === "card" &&
                      withJoiners(`${META_SEPARATOR}${mask(won(s.fixed))}`)}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        {/* 바닥 버튼 영역 — 위 끝까지 선 1px */}
        <div className="-mx-x6 mt-x5 flex flex-wrap items-center justify-between gap-x3 border-t border-solid border-stroke-neutral-subtle px-x6 pt-x4">
          <span className="inline-flex items-center gap-x1_5 text-t3 text-fg-neutral-subtle">
            <Pin aria-hidden className="size-[16px] shrink-0" />
            {t("fixed.manageHint")}
          </span>
          <Button
            type="button"
            variant="neutralOutline"
            size="small"
            onClick={() => m.setManageOpen(true)}
          >
            {t("fixed.manage")}
          </Button>
        </div>
      </Body>
    </>
  );
}
