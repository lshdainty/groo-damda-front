import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/shared/ds/badge";
import { Callout } from "@/shared/ds/callout";
import { CardContent } from "@/shared/ds/card";
import {
  Chart,
  ChartDataTable,
  ChartTooltip,
  ChartTooltipContent,
  chartXAxisProps,
} from "@/shared/ds/chart";
import { List, ListItem, ListTile } from "@/shared/ds/list";
import { ResultSection } from "@/shared/ds/result-section";
import { Skeleton, LoadingRegion } from "@/shared/ds/skeleton";
import { Button } from "@/shared/ds/button";
import { cn } from "@/shared/lib/cn";
import { formatMonthShort } from "@/shared/lib/date";
import { getPaletteByColor } from "@/shared/lib/groo/chart-palette";
import { won, useMasked } from "@/shared/lib/groo/money-text";
import { MINUS, formatPercent, plusOf } from "@/shared/lib/groo/format";
import type { HideCardKey } from "@/shared/lib/groo/hide-amounts-cards";
import {
  BandEmpty,
  BandFailure,
  BandHead,
  BarCaption,
  BigAmount,
  Desc,
  Eyebrow,
  HeadNote,
  KeyValueRows,
  BarredItem,
  KeyValueSkeleton,
  MeterBar,
  StackedAmount,
  StatGrid,
  type KeyValue,
} from "@/shared/ui/groo/band-parts";
import { Icon } from "@/shared/ui/groo/primitives";
import { budgetUsedPercent, type BudgetModel } from "./budget-model";
import { useTickFontVersion } from "@/shared/lib/groo/axisWidth";
import {
  PERCENT_LABEL_LINE,
  PERCENT_LABEL_PX,
  PERCENT_LABEL_SIZE,
  BAR_VALUE_GAP,
  BAR_CHART_TOP,
  textWidth,
  visiblePercentLabels,
} from "./percent-labels";

/*
 * 예산 화면의 구역 부품(I-08 8 ~ 13) — 폰 띠(band)와 데스크톱 카드(card)가 같은 내용을 같은 부품으로 그린다.
 * 띠 안은 구역이 제 좌우 24 를 갖고(band), 카드 안은 카드 본문(CardContent)이 24 를 갖는다.
 * 금액은 원까지 · 가리면 점(HIDE_AMOUNTS_MASK). 막대에 주의 구간 색은 없다 — 넘치면 끝까지 fg-critical(알림 기준은 "여유" 셈에만).
 */

type Placement = "band" | "card";

/** 총 예산 구역의 이름 글("12월 총 예산") — 제목 태그는 없지만 [다시 시도] 뒤 초점이 여기로 온다(result-section.md Behavior) */
export const TOTAL_NAME_ID = "budget-total-name";

/** 글 · 숫자 · 차트 구역의 본문 상자 — 띠는 좌우 24, 카드는 카드 본문 */
function Body({
  place,
  className,
  children,
}: {
  place: Placement;
  className?: string;
  children: ReactNode;
}) {
  return place === "band" ? (
    <div className={cn("px-x6 pb-x6", className)}>{children}</div>
  ) : (
    <CardContent className={cn("gap-0", className)}>{children}</CardContent>
  );
}

const KV_ROW = "[&_[data-slot=list-content]]:py-x2";

// ── 총 예산 ─────────────────────────────────────────────────────
/**
 * 총 예산 구역(8) — 눈썹 "{n}월 총 예산" · 설명 · 큰 숫자 + 막대 + 막대 아래 한 줄 · 지표 셋(폰 키-값 줄, 데스크톱 한 줄 세 칸) ·
 * 넘침 안내(Callout critical). 총 예산이 없으면 Callout neutral 안내.
 */
export function TotalSection({
  m,
  place,
}: {
  m: BudgetModel;
  place: Placement;
}) {
  const { t } = useTranslation("budget");
  const mask = useMasked("budget.header", "expense");
  if (m.coreFailed) {
    return (
      <Body place={place}>
        <BandFailure
          title={t("loadFailed.header")}
          query={m.coreQs}
          band={false}
          titleId={TOTAL_NAME_ID}
        />
      </Body>
    );
  }
  if (m.coreLoading) return <TotalSkeleton place={place} />;

  const left = m.totalLimit - m.totalSpent;
  const stats: KeyValue[] = [
    {
      key: "cap",
      name: t("totalCap"),
      value: mask(won(m.overallLimit)),
    },
    {
      key: "alloc",
      name: t("categoryAllocated"),
      value: mask(won(m.categoryLimitSum)),
    },
    {
      key: "assignable",
      name: t("manager.assignable"),
      // 0 은 부호 없이 "0원" · 기본 색(+ 와 brand 는 짝)
      value: mask(
        (m.overAllocated ? MINUS : plusOf(Math.abs(m.allocable))) +
          won(Math.abs(m.allocable)),
      ),
      tone: m.overAllocated
        ? "critical"
        : m.allocable === 0
          ? "default"
          : "brand",
    },
  ];
  return (
    <>
      <Body place={place} className={place === "band" ? "pb-0" : undefined}>
        <Eyebrow id={TOTAL_NAME_ID}>
          {t("monthlyCap", {
            month: m.month,
            monthName: formatMonthShort(m.month),
          })}
        </Eyebrow>
        <Desc className="mt-x1">{t("capHint")}</Desc>
        {m.overallBudget ? (
          <>
            <BigAmount
              className="mt-x3"
              value={mask(won(m.totalSpent))}
              limit={mask(won(m.totalLimit))}
            />
            <div className="mt-x4">
              <MeterBar
                label={t("monthlyCap", {
                  month: m.month,
                  monthName: formatMonthShort(m.month),
                })}
                value={m.totalSpent}
                max={m.totalLimit}
                formatValue={(n) => mask(won(n))}
                amountsHidden={mask.hidden}
              />
              <BarCaption
                left={t("usedPct", {
                  percent: formatPercent(m.pct, "progress"),
                })}
                right={
                  left >= 0
                    ? t("remainingAmt", { amount: mask(won(left)) })
                    : t("overAmt", { amount: mask(won(-left)) })
                }
                critical={left < 0}
              />
            </div>
          </>
        ) : (
          <>
            <Callout tone="neutral" className="mt-x3">
              {t("capUnset")}
            </Callout>
            {m.categoryLimitSum > 0 && (
              <p className="m-0 mt-x2 text-t3 text-fg-neutral-subtle">
                {t("categorySumNow", {
                  amount: mask(won(m.categoryLimitSum)),
                })}
              </p>
            )}
          </>
        )}
      </Body>
      {m.overallBudget ? (
        <>
          {place === "band" ? (
            <KeyValueRows className={cn("mt-x3", KV_ROW)} items={stats} />
          ) : (
            <StatGrid items={stats} />
          )}
          {m.overAllocated && (
            <div className={cn(place === "band" ? "px-x6 pt-x3" : "pt-x3")}>
              <Callout tone="critical">
                {t("manager.overCap", {
                  amount: mask(won(m.categoryLimitSum - m.overallLimit)),
                })}
              </Callout>
            </div>
          )}
          <div
            className={
              place === "band"
                ? m.overAllocated
                  ? "pb-x6"
                  : "pb-x4"
                : undefined
            }
          />
        </>
      ) : (
        <div className={place === "band" ? "pb-x6" : undefined} />
      )}
    </>
  );
}

export function TotalSkeleton({ place }: { place: Placement }) {
  return (
    <Body place={place}>
      <LoadingRegion
        pending
        showSlowText
        className="contents"
        fallback={
          <>
            <Skeleton text="t3" className="w-1/4" />
            <Skeleton text="t3" className="mt-x1 w-3/4" />
            <Skeleton text="t9" radius="8" className="mt-x3 w-1/2" />
            <Skeleton className="mt-x4 h-[8px] w-full" radius="full" />
            <Skeleton text="t3" className="mt-x2 w-1/2" />
            <div className="mt-x3">
              <KeyValueSkeleton rows={3} />
            </div>
          </>
        }
      />
    </Body>
  );
}

// ── 지출 페이스 ─────────────────────────────────────────────────
/** 지출 페이스(10) — 머리 오른쪽 배지 · 막대 8 + 오늘 표시선 2 × 14 · 막대 아래 한 줄 · 키-값 둘(폰) / 두 칸(데스크톱) */
export function PaceSection({
  m,
  place,
}: {
  m: BudgetModel;
  place: Placement;
}) {
  const { t } = useTranslation("budget");
  const mask = useMasked("budget.pace", "expense");
  const head = (
    <BandHead
      title={t("spendingPace")}
      band={place === "band"}
      aside={
        m.coreLoading || m.coreFailed ? undefined : (
          <Badge
            variant="weak"
            size="medium"
            tone={m.onTrack ? "positive" : "warning"}
          >
            {m.onTrack ? t("paceNormal") : t("paceFast")}
          </Badge>
        )
      }
    />
  );
  if (m.coreFailed) {
    return (
      <>
        {head}
        <Body place={place}>
          <BandFailure title={t("loadFailed.pace")} query={m.coreQs} />
        </Body>
      </>
    );
  }
  if (m.coreLoading) {
    return (
      <>
        {head}
        <Body place={place}>
          <LoadingRegion
            pending
            className="contents"
            fallback={
              <>
                <Skeleton className="h-[8px] w-full" radius="full" />
                <Skeleton text="t3" className="mt-x2 w-1/2" />
                <div className="mt-x3">
                  <KeyValueSkeleton rows={2} />
                </div>
              </>
            }
          />
        </Body>
      </>
    );
  }
  const elapsed = m.daysElapsedPct;
  const stats: KeyValue[] = [
    { key: "avg", name: t("dailyAvg"), value: mask(won(m.dailyActual)) },
    {
      key: "rec",
      name: t("recommendedDaily"),
      value: mask(won(m.dailyTarget)),
    },
  ];
  return (
    <>
      {head}
      <Body place={place} className={place === "band" ? "pb-0" : undefined}>
        <div className="relative">
          <MeterBar
            label={t("paceName")}
            value={m.totalSpent}
            max={Math.max(m.totalLimit, 0)}
            formatValue={(n) => mask(won(n))}
            amountsHidden={mask.hidden}
            valueText={t("paceValue", {
              used: formatPercent(m.pct, "progress"),
              elapsed: formatPercent(elapsed, "progress"),
            })}
          />
          {/* 오늘 표시선 2 × 14 — 막대 위로 3, 장식(aria-hidden) */}
          <span
            aria-hidden
            data-slot="pace-marker"
            className="pointer-events-none absolute -top-[3px] h-[14px] w-[2px] -translate-x-1/2 rounded-[1px] bg-fg-neutral"
            style={{ left: `${Math.min(100, Math.max(0, elapsed))}%` }}
          />
        </div>
        <BarCaption
          left={t("usedPct", { percent: formatPercent(m.pct, "progress") })}
          right={t("monthElapsed", {
            percent: formatPercent(elapsed, "progress"),
          })}
        />
      </Body>
      {place === "band" ? (
        <>
          <KeyValueRows className={cn("mt-x3", KV_ROW)} items={stats} />
          <div className="pb-x4" />
        </>
      ) : (
        <CardContent className="gap-0 pt-0">
          <StatGrid items={stats} />
        </CardContent>
      )}
    </>
  );
}

// ── 예산 현황 ───────────────────────────────────────────────────
/** 예산 현황(11) — 키-값 줄 둘("초과" · "여유", 값 "{n} 카테고리"). "여유" 의 셈은 알림 기준 이하인 카테고리 수 */
export function StatusSection({
  m,
  place,
}: {
  m: BudgetModel;
  place: Placement;
}) {
  const { t } = useTranslation("budget");
  const head = <BandHead title={t("status")} band={place === "band"} list />;
  if (m.coreFailed) {
    return (
      <>
        {head}
        <div className={place === "band" ? "pb-x6" : "px-x6 pb-x3"}>
          <BandFailure
            title={t("loadFailed.status")}
            query={m.coreQs}
            band={place === "band"}
          />
        </div>
      </>
    );
  }
  if (m.coreLoading) {
    return (
      <>
        {head}
        <div className={place === "band" ? "pb-x4" : undefined}>
          <KeyValueSkeleton rows={2} />
        </div>
      </>
    );
  }
  const items: KeyValue[] = [
    {
      key: "over",
      name: t("over"),
      value: t("categoryCount", { count: m.overList.length }),
      tone: m.overList.length > 0 ? "critical" : "default",
    },
    {
      key: "healthy",
      name: t("healthy"),
      value: t("categoryCount", { count: m.healthyList.length }),
      tone: "brand",
    },
  ];
  return (
    <>
      {head}
      <KeyValueRows className={KV_ROW} items={items} />
      {place === "band" && <div className="pb-x4" />}
    </>
  );
}

// ── 카테고리별 예산 ─────────────────────────────────────────────
/** 카테고리별 예산 줄(12) — 타일 40 · 이름 줄바꿈 · 설명 · 뒤 두 줄 + 줄 아래 ProgressBar 8 */
export function CategorySection({
  m,
  place,
  onSettings,
}: {
  m: BudgetModel;
  place: Placement;
  onSettings: () => void;
}) {
  const { t } = useTranslation("budget");
  const mask = useMasked("budget.categories", "expense");
  // 목록 이름은 바로 위 구역 머리 — 같은 글을 aria-label 로 두 번 두지 않는다(list.md ARIA)
  const headId = useId();
  const head = (
    <BandHead
      id={headId}
      title={t("categoryBudgets")}
      band={place === "band"}
      list
      aside={
        m.listLoading || m.listFailed ? undefined : (
          <HeadNote>
            {t("countSet", { count: m.categoryBudgets.length })}
          </HeadNote>
        )
      }
    />
  );
  const tail = place === "band" ? "pb-0" : undefined;
  if (m.listFailed) {
    return (
      <>
        {head}
        <div className={place === "band" ? "pb-x6" : "px-x6 pb-x3"}>
          <BandFailure
            title={t("loadFailed.categories")}
            query={m.listQs}
            band={place === "band"}
          />
        </div>
      </>
    );
  }
  if (m.listLoading) {
    return (
      <>
        {head}
        <LoadingRegion
          pending
          className="contents"
          fallback={
            <>
              <div className={tail}>
                {[0, 1, 2, 3].map((i) => (
                  <div key={i}>
                    <div className="flex items-center gap-x3 px-x6 py-x3">
                      <Skeleton radius="12" className="size-x10 shrink-0" />
                      <div className="flex min-w-0 flex-1 flex-col gap-x0_5">
                        <Skeleton text="t5" className="w-1/2" />
                        <Skeleton text="t3" className="w-1/3" />
                      </div>
                      <Skeleton text="t5" className="w-x10 shrink-0" />
                    </div>
                    <div className="px-x6 pb-x3 pt-x1">
                      <Skeleton className="h-[8px] w-full" radius="full" />
                    </div>
                  </div>
                ))}
              </div>
            </>
          }
        />
      </>
    );
  }
  if (m.categoryBudgets.length === 0) {
    return (
      <>
        {head}
        <div className={cn("px-x6", place === "band" ? "pb-x6" : "pb-x3")}>
          <BandEmpty>{t("noCategoryBudgets")}</BandEmpty>
          <div className="flex justify-center">
            <Button
              type="button"
              variant="ghost"
              ghostColor="neutralMuted"
              size="small"
              onClick={onSettings}
            >
              {t("goSetBudget")}
            </Button>
          </div>
        </div>
      </>
    );
  }
  return (
    <>
      {head}
      <List
        aria-labelledby={headId}
        className={place === "band" ? "pb-x3" : undefined}
      >
        {m.categoryBudgets.map((b) => {
          const catId = b.categoryRowId as number;
          const cat = m.categoryMap.get(catId);
          const palette = getPaletteByColor(cat?.color);
          const name =
            cat?.categoryName ??
            b.categoryName ??
            t("manager.categoryFallback", { id: catId });
          const spent = m.spentByCategory.get(catId) ?? 0;
          const limit = b.budgetAmount;
          const over = spent > limit;
          return (
            <BarredItem
              key={b.rowId}
              row={
                <ListItem
                  as="div"
                  align="top"
                  prefix={
                    <ListTile
                      style={{ background: palette.bg, color: palette.color }}
                    >
                      <Icon name={cat?.icon ?? "tag"} size={20} />
                    </ListTile>
                  }
                  title={name}
                  detail={
                    <span className={over ? "text-fg-critical" : undefined}>
                      {over
                        ? t("overAmt", { amount: mask(won(spent - limit)) })
                        : t("remainingAmt", {
                            amount: mask(won(Math.max(0, limit - spent))),
                          })}
                    </span>
                  }
                  suffix={
                    <StackedAmount
                      main={mask(won(spent))}
                      sub={mask(won(limit))}
                      critical={over}
                    />
                  }
                />
              }
              bar={
                <MeterBar
                  label={t("budgetName", { name })}
                  value={spent}
                  max={limit}
                  formatValue={(n) => mask(won(n))}
                  amountsHidden={mask.hidden}
                />
              }
            />
          );
        })}
      </List>
    </>
  );
}

// ── 최근 6개월 이행률 ───────────────────────────────────────────
type ComplianceDatum = {
  /**
   * 이 달의 자리(0 부터) — 막대 위 값 글(LabelList)이 제 달을 찾는 열쇠. recharts 는 값이 없는 달(예산 없음 · null)의 막대를 빼고
   * 남은 막대에만 값 글을 그리며, 값 글 content 의 `index` 는 그 남은 막대 안의 자리다. 그 index 로 달 목록을 읽으면 앞에 빈 달이
   * 있을 때 값 글이 모두 사라지거나 엉뚱한 달의 글이 섰다(QA 2026-11-19 — 예산을 이번 달에만 둔 계정에서 값 글 0 개)
   */
  index: number;
  label: string;
  percent: number | null;
  limit: number;
  spent: number;
  year: number;
  month: number;
  active: boolean;
};

/** 막대 색 — 100% 넘음 chart red · 고른 달 chart blue · 지난 달 회색(--chart-prev-period — 11-11 "B 회색") */
const complianceFill = (d: ComplianceDatum) =>
  d.percent != null && d.percent > 100
    ? "var(--color-chart-red)"
    : d.active
      ? "var(--color-chart-blue)"
      : "var(--chart-prev-period)";

function ComplianceTip({
  active,
  payload,
  card,
}: {
  active?: boolean;
  payload?: { payload?: ComplianceDatum }[];
  card: HideCardKey;
}) {
  const { t } = useTranslation("budget");
  const mask = useMasked(card, "expense");
  const d = payload?.[0]?.payload;
  if (!active || !d || d.percent == null) return null;
  return (
    <ChartTooltipContent
      active
      label={d.label}
      payload={
        [
          {
            dataKey: "percent",
            name: t("vsLimit"),
            value: d.percent,
            color: complianceFill(d),
          },
          { dataKey: "spent", name: t("spent"), value: d.spent },
          { dataKey: "limit", name: t("limit"), value: d.limit },
        ] as never
      }
      valueFormatter={(v, key) =>
        key === "percent"
          ? formatPercent(Number(v), "progress")
          : mask(won(Number(v)))
      }
    />
  );
}

/**
 * 최근 6개월 이행률(13) — ds Chart 막대. 막대 위 % 글 t2 · 700, 100% 자리 가로 점선, 막대마다 색.
 * 예산이 없는 달은 막대 대신 빈 자리(Q3-B) — 0% 로 지킨 것처럼 보이지 않게.
 */
export function ComplianceSection({
  m,
  place,
}: {
  m: BudgetModel;
  place: Placement;
}) {
  const { t } = useTranslation("budget");
  const mask = useMasked("budget.compliance", "expense");
  // 막대 위 값 글은 글자 크기 설정을 따르지 않는다(#260). 웹폰트가 도착하면(눈금 글꼴 판) 겹침 셈 · 바탕 폭을 다시 잰다
  const fontVersion = useTickFontVersion();
  const head = (
    <BandHead
      title={t("complianceTitle")}
      band={place === "band"}
      aside={<HeadNote>{t("vsLimitSpending")}</HeadNote>}
    />
  );
  if (m.complianceFailed) {
    return (
      <>
        {head}
        <Body place={place}>
          <BandFailure
            title={t("loadFailed.compliance")}
            query={m.complianceQ}
          />
        </Body>
      </>
    );
  }
  if (m.complianceLoading) {
    return (
      <>
        {head}
        <Body place={place}>
          <LoadingRegion
            pending
            className="contents"
            fallback={
              <>
                <Skeleton className="h-[180px] w-full" radius="16" />
              </>
            }
          />
        </Body>
      </>
    );
  }
  const rows = m.complianceQ.data ?? [];
  const data: ComplianceDatum[] = rows.map((b, index) => ({
    index,
    label: formatMonthShort(b.month),
    percent:
      b.totalLimit > 0 ? budgetUsedPercent(b.totalSpent, b.totalLimit) : null,
    limit: b.totalLimit,
    spent: b.totalSpent,
    year: b.year,
    month: b.month,
    active: b.year === m.year && b.month === m.month,
  }));
  const activeIndex = data.findIndex((d) => d.active);
  const labelTexts = data.map((d) =>
    d.percent == null ? null : formatPercent(d.percent, "progress"),
  );
  const name = t("complianceName");
  return (
    <>
      {head}
      <Body place={place}>
        {data.length === 0 ? (
          <BandEmpty>{t("noComplianceData")}</BandEmpty>
        ) : (
          <>
            <Chart label={name} height={180}>
              <BarChart
                data={data}
                margin={{
                  // 위 여백 = max(8 + 막대 위 값 자리(값 글 줄 높이 16 + 4), ⌈세로 눈금 줄 ÷ 2⌉) — 앱과 같은 식
                  top: BAR_CHART_TOP,
                  right: 8,
                  left: 8,
                  bottom: 0,
                }}
                barCategoryGap="25%"
              >
                <XAxis
                  dataKey="label"
                  // ds 가로축 길 — 글자 사이 8 로 건너뛰고 끝 달을 지키며 끝 글 반 폭을 비운다(chart.md "가로 눈금 건너뛰기"). 고른 달은 보일 때 진하게
                  {...chartXAxisProps(
                    data.map((d) => ({ label: d.label })),
                    { emphasize: activeIndex },
                  )}
                />
                <YAxis
                  hide
                  domain={[0, (dmax: number) => Math.max(100, dmax)]}
                />
                <ReferenceLine
                  y={100}
                  stroke="var(--color-stroke-neutral-weak)"
                  strokeDasharray="3 3"
                  ifOverflow="extendDomain"
                />
                <ChartTooltip
                  content={<ComplianceTip card="budget.compliance" />}
                />
                <Bar dataKey="percent" name={t("complianceRate")}>
                  {data.map((d) => (
                    <Cell
                      key={`${d.year}-${d.month}`}
                      fill={complianceFill(d)}
                    />
                  ))}
                  <LabelList
                    // 값은 달의 자리(index) — content 가 받는 index 는 그려진 막대 안의 자리라 빈 달이 앞에 있으면 어긋난다
                    dataKey="index"
                    content={(p: {
                      x?: number | string;
                      y?: number | string;
                      width?: number | string;
                      value?: number | string | boolean | null;
                    }) => {
                      const i = typeof p.value === "number" ? p.value : -1;
                      const w = Number(p.width ?? 0);
                      // barCategoryGap 25% 는 칸 양쪽에 걸리므로 막대 폭 = 한 칸의 50% → 한 칸 = 폭 × 2
                      const show = visiblePercentLabels(
                        labelTexts,
                        w * 2,
                        PERCENT_LABEL_PX,
                        fontVersion,
                      );
                      if (!labelTexts[i] || !show[i]) return null;
                      const cx = Number(p.x ?? 0) + w / 2;
                      // 글 줄 아래 끝을 막대 위 4 에 — 줄 높이 + 4 자리 안에 선다
                      const bottom = Number(p.y ?? 0) - BAR_VALUE_GAP;
                      // 값 글 상자 — 폭은 굵은 글 폭, 높이는 값 글 줄 높이(16)
                      const boxW = textWidth(
                        labelTexts[i],
                        PERCENT_LABEL_PX,
                        fontVersion,
                      );
                      const boxH = PERCENT_LABEL_LINE;
                      return (
                        <g data-slot="bar-value">
                          {/* 카드 면 색 바탕(글 상자 크기) — 100% 점선 · 격자가 글을 가로지르지 않고 글 뒤로 숨는다(chart.md
                              "막대 위 값 자리", #253). 다크는 같은 카드 면 토큰이 따라간다 */}
                          <rect
                            data-slot="bar-value-bg"
                            x={cx - boxW / 2}
                            y={bottom - boxH}
                            width={boxW}
                            height={boxH}
                            fill="var(--color-bg-layer-default)"
                          />
                          <text
                            x={cx}
                            y={bottom}
                            dominantBaseline="text-after-edge"
                            textAnchor="middle"
                            fontSize={PERCENT_LABEL_SIZE}
                            fontWeight={700}
                            fill="var(--color-fg-neutral)"
                          >
                            {labelTexts[i]}
                          </text>
                        </g>
                      );
                    }}
                  />
                </Bar>
              </BarChart>
            </Chart>
            <ChartDataTable
              caption={name}
              columns={[
                t("complianceTable.month"),
                t("complianceTable.percent"),
                t("spent"),
                t("limit"),
              ]}
              rows={data.map((d) => [
                d.label,
                d.percent == null ? "-" : formatPercent(d.percent, "progress"),
                mask(won(d.spent)),
                mask(won(d.limit)),
              ])}
            />
          </>
        )}
      </Body>
    </>
  );
}

// ── 예산이 하나도 없을 때(Q3-B) ─────────────────────────────────
/** 이번 달 예산이 없다 — Result Section empty + 버튼 "예산 설정"(띠 ① 안 · 데스크톱 첫 카드) */
export function EmptyMonth({
  m,
  onSettings,
}: {
  m: BudgetModel;
  onSettings: () => void;
}) {
  const { t } = useTranslation("budget");
  return (
    <ResultSection
      kind="empty"
      size="medium"
      as="h2"
      icon={<Icon name="wallet" size={40} />}
      title={t("emptyMonthTitle", {
        month: m.month,
        monthName: formatMonthShort(m.month),
      })}
      description={t("emptyMonthDesc")}
      primaryAction={{ label: t("manager.setBudget"), onClick: onSettings }}
      className="px-x6 [[data-slot=card]_&]:px-0"
    />
  );
}
