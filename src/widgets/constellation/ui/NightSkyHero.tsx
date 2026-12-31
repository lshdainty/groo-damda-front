import { useId, useMemo, useRef, useState, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { ChevronRight, Cloud, Sparkles } from "lucide-react";
import { LoadingRegion, Skeleton } from "@/shared/ds/skeleton";
import { cn } from "@/shared/lib/cn";
import { SKY_BG } from "../lib/sky";
import {
  constellationName,
  parseStarMap,
  useConstellationCollection,
  type CollectionEntry,
  type ConstellationToday,
} from "@/features/constellation";
import { ConstellationDetailDialog } from "./ConstellationDetailDialog";
import { useChevronBelow } from "./use-chevron-below";
import { joinMeta } from "@/shared/ds/i18n";

/**
 * 밤하늘 하늘 카드(I-11 8 · 10-29 결정 1 = P2) — 오늘의 목표 별자리가 별빛만큼 점등된다.
 * 하늘 바탕은 역할 색 그라디언트(01-033 C — `SKY_BG`), 글은 흐르는 차례로 쌓아 겹치지 않고, 글 · 아이콘 색은 `fg-neutral-inverted` 하나다 —
 * 불투명도로 흐리지 않는다(달빛 · 잔별 · 그림 같은 장식 `aria-hidden` 만 투명도를 남긴다).
 * 배경 층 별자리는 걷고, 오른쪽 위에 별자리 썸네일 88(켠 별 밝게 · 남은 별 고리)을 둔다. 카드 전체(썸네일 포함)를 누르면 상세 시트.
 * 폰 · 원장 펼침은 안 여백 20, 데스크톱 카드(`wide`)는 24.
 */
const SKY_DIM_STARS: [number, number][] = [
  [5, 18],
  [11, 72],
  [17, 30],
  [22, 84],
  [28, 12],
  [33, 52],
  [38, 88],
  [45, 8],
  [55, 90],
  [62, 10],
  [68, 86],
  [75, 20],
  [83, 78],
  [90, 14],
  [95, 52],
  [8, 48],
  [92, 82],
  [60, 30],
  [20, 58],
  [86, 44],
];

const SIZE = 88;

/** 썸네일 — 정비율 88 안에 별자리(켠 별 + 글로 · 남은 별 고리 · 켠 별끼리만 점선). 장식이라 읽지 않는다 */
function HeroFigure({
  starMap,
  lit,
  done,
}: {
  starMap: string;
  lit: number;
  done: boolean;
}) {
  const map = useMemo(() => parseStarMap(starMap), [starMap]);
  const k = 100 / SIZE;
  const lineColor = done
    ? "color-mix(in srgb, var(--color-fg-neutral-inverted) 85%, transparent)"
    : "color-mix(in srgb, var(--color-fg-neutral-inverted) 50%, transparent)";
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 100"
      width={SIZE}
      height={SIZE}
      className="block shrink-0 overflow-visible"
    >
      {map.edges.map(([a, b], i) => {
        const pa = map.pts[a];
        const pb = map.pts[b];
        if (!pa || !pb || a >= lit || b >= lit) return null;
        return (
          <line
            key={i}
            x1={pa[0]}
            y1={pa[1]}
            x2={pb[0]}
            y2={pb[1]}
            stroke={lineColor}
            strokeWidth={1 * k}
            strokeLinecap="round"
            strokeDasharray={done ? "none" : `${3 * k} ${4 * k}`}
          />
        );
      })}
      {map.pts.map(([x, y], i) =>
        i < lit ? (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={2.5 * k}
            fill="var(--color-fg-neutral-inverted)"
            style={{
              filter:
                "drop-shadow(0 0 3px color-mix(in srgb, var(--color-fg-neutral-inverted) 55%, transparent))",
            }}
          />
        ) : (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={1.8 * k}
            fill="none"
            stroke="color-mix(in srgb, var(--color-fg-neutral-inverted) 45%, transparent)"
            strokeWidth={1 * k}
          />
        ),
      )}
    </svg>
  );
}

/** 상세 시트 — 도감은 시트를 열 때만 받는다(할 일 화면이 도감 86줄을 미리 받지 않게). 도감이 아직 없거나 실패하면 수집 줄을 뺀다 */
function TodaySkyDetail({
  today,
  onClose,
}: {
  today: ConstellationToday;
  onClose: () => void;
}) {
  const collectionQ = useConstellationCollection({ reference: true });
  const entry: CollectionEntry = useMemo(
    () =>
      collectionQ.data?.entries.find(
        (e) =>
          e.constellation.constellationKey ===
          today.constellation.constellationKey,
      ) ?? {
        constellation: today.constellation,
        collectCount: 0,
        lastCollectedDate: null,
      },
    [collectionQ.data, today.constellation],
  );
  return (
    <ConstellationDetailDialog
      entry={entry}
      today={today}
      collectKnown={!!collectionQ.data}
      onClose={onClose}
    />
  );
}

// 누르는 순간 기준 길이 max(높이, 폭 ÷ 4, 24) — Card 와 같다(그라디언트 면은 2px 축소만, card.yaml:184-186)
function measurePress(e: PointerEvent<HTMLElement>) {
  const el = e.currentTarget;
  el.style.setProperty(
    "--press-basis",
    String(Math.max(el.offsetHeight, el.offsetWidth / 4, 24)),
  );
}

/** 하늘 면 — 받은 뒤 카드와 기다리는 카드가 함께 쓴다 */
const HERO_SURFACE = cn(
  "relative flex w-full min-h-[168px] flex-col overflow-hidden rounded-r4 border-0 p-x5 text-left font-sans text-fg-neutral-inverted",
  SKY_BG,
);

/** 장식 — 달빛 · 잔별(aria-hidden, 투명도 남김) */
function SkyDecor() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div
        style={{
          position: "absolute",
          top: -40,
          right: -20,
          width: 180,
          height: 180,
          borderRadius: 999,
          background:
            "radial-gradient(circle, color-mix(in srgb, var(--color-fg-neutral-inverted) 16%, transparent) 0%, transparent 65%)",
        }}
      />
      {SKY_DIM_STARS.map(([x, y], i) => (
        <span
          key={i}
          style={{
            position: "absolute",
            left: `${x}%`,
            top: `${y}%`,
            width: i % 3 === 0 ? 2.5 : 1.5,
            height: i % 3 === 0 ? 2.5 : 1.5,
            borderRadius: 999,
            background:
              "color-mix(in srgb, var(--color-fg-neutral-inverted) 32%, transparent)",
            transform: "translate(-50%, -50%)",
          }}
        />
      ))}
    </div>
  );
}

// 짙은 하늘 면 위 스켈레톤 — 글 색 18%(홈 순자산 카드의 채움 위 스켈레톤과 같은 비율). 하늘 면이 어두운 화면에서 밝게 뒤집혀 글 색을 따른다
const SKY_SKELETON =
  "!bg-[color-mix(in_srgb,var(--color-fg-neutral-inverted)_18%,transparent)]";

/**
 * 하늘 카드를 기다리는 동안 — 같은 하늘 면을 먼저 그리고 그 안의 글 · 썸네일 자리만 스켈레톤으로 둔다. 회색 바닥 위에 스켈레톤만 두면
 * 바닥과 같은 색이라 사라진다(skeleton.md "흰 면 위에만"). 화면의 첫 영역이라 5초 오래 걸림 글을 카드 안에 둔다.
 */
export function NightSkyHeroSkeleton({ wide = false }: { wide?: boolean }) {
  return (
    <div
      data-slot="night-sky-hero-skeleton"
      className={cn(HERO_SURFACE, wide && "p-x6")}
    >
      <SkyDecor />
      <LoadingRegion
        pending
        showSlowText
        className="relative flex grow flex-col"
        noteClassName="text-fg-neutral-inverted"
        fallback={
          <>
            <div className="flex items-start gap-x3">
              <div className="min-w-0 flex-1">
                <Skeleton text="t3" className={cn("w-1/5", SKY_SKELETON)} />
                <Skeleton
                  text="t8"
                  className={cn("mt-x0_5 w-2/5", SKY_SKELETON)}
                />
              </div>
              <Skeleton
                className={cn(
                  "-mr-x1 -mt-x1 size-[88px] shrink-0",
                  SKY_SKELETON,
                )}
              />
            </div>
            <div className="mt-auto pt-x4">
              <Skeleton text="t3" className={cn("w-1/2", SKY_SKELETON)} />
              <Skeleton text="t3" className={cn("mt-x2 w-1/3", SKY_SKELETON)} />
            </div>
          </>
        }
      />
    </div>
  );
}

export function NightSkyHero({
  today,
  doneToday,
  wide = false,
}: {
  today: ConstellationToday;
  doneToday: number;
  /** 데스크톱 카드 — 안 여백 24 (폰 20) */
  wide?: boolean;
}) {
  const { t, i18n } = useTranslation("constellation");
  const [open, setOpen] = useState(false);
  const lit = Math.min(today.points, today.goal);
  const done = today.collected;
  const name = constellationName(today.constellation, i18n.language);
  const ids = { desc: useId(), rows: useId() };

  const label = done ? t("hero.collectedBang", { name }) : name;
  const starlight = t("hero.starlightCount", { lit, goal: today.goal });
  // › 는 이름 끝 — 이름의 끝 글자만 › 와 함께 꺾이게 될 때만 별빛 줄 끝으로
  const rowRef = useRef<HTMLSpanElement>(null);
  const below = useChevronBelow(rowRef, label);
  // 마지막 글자와 › 는 한 덩어리 — › 만 다음 줄에 남지 않게
  const withChevron = (text: string) => (
    <>
      {text.slice(0, -1)}
      <span className="whitespace-nowrap">
        {text.slice(-1)}
        <ChevronRight
          aria-hidden
          data-hero-chevron=""
          className="ml-x0_5 inline size-x5 align-[-3px]"
        />
      </span>
    </>
  );
  const caption = done
    ? t("hero.captionDone")
    : doneToday > 0 || today.memoPoints > 0
      ? joinMeta([
          t("hero.captionProgress", { count: doneToday }),
          today.memoPoints > 0
            ? t("hero.captionMemo", { count: today.memoPoints })
            : null,
          t("hero.captionRemain", { count: today.goal - lit }),
        ])
      : t("hero.captionEmpty");

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={t("hero.label", { name, lit, goal: today.goal })}
        aria-describedby={`${ids.desc} ${ids.rows}`}
        onClick={() => setOpen(true)}
        onPointerDown={measurePress}
        data-slot="night-sky-hero"
        className={cn(
          HERO_SURFACE,
          "cursor-pointer",
          "[transition:scale_var(--motion-duration-pressed-scale)_var(--motion-ease-pressed-scale)] active:[scale:calc(1-2/var(--press-basis,200))] motion-reduce:active:[scale:1]",
          wide && "p-x6",
        )}
      >
        <SkyDecor />

        {/* 글 왼쪽 · 썸네일 오른쪽 위(안 여백에서 −4, 글과 12). 글자를 줄이지 않고 낱말 중간에서 끊지 않는다 — 가장 긴 낱말이 글 칸에
            안 들면(글자 크게 · 긴 이름) 썸네일이 글 아래 줄 오른쪽 끝으로 내려가고 글이 카드 안 폭을 다 쓴다(card.md 머리와 같은 판정,
            디자인시스템 판정 2026-12-30 18번): 글 칸은 바탕 0 · 최소 폭 = 가장 긴 낱말(min-w-auto, 상한 max-w-full) · 늘어남 */}
        <span
          ref={rowRef}
          className="relative flex flex-wrap items-start gap-x3"
        >
          <span className="min-w-auto max-w-full grow basis-0">
            <span className="block text-t3 text-fg-neutral-inverted">
              {t("hero.todayTarget")}
            </span>
            <span className="mt-x0_5 flex flex-wrap items-baseline gap-x-x2">
              <span
                data-hero-name=""
                className="min-w-0 break-keep text-t8 font-bold text-fg-neutral-inverted [overflow-wrap:break-word]"
              >
                {below ? label : withChevron(label)}
              </span>
              {/* 한 줄에 들 때만 묶고, 안 들면 띄어쓰기에서 넘긴다 */}
              <span className="min-w-0 break-keep text-t4 font-bold tabular-nums text-fg-neutral-inverted [overflow-wrap:break-word]">
                {below ? withChevron(starlight) : starlight}
              </span>
            </span>
          </span>
          <span className="-mr-x1 -mt-x1 ml-auto">
            <HeroFigure
              starMap={today.constellation.starMap}
              lit={lit}
              done={done}
            />
          </span>
        </span>
        <span
          id={ids.desc}
          className="relative mt-auto block break-keep pt-x4 text-t3 text-fg-neutral-inverted [overflow-wrap:break-word]"
        >
          {caption}
        </span>
        <span
          id={ids.rows}
          className="relative mt-x2 flex flex-wrap items-center gap-x-x3 gap-y-x1_5 text-t3 text-fg-neutral-inverted"
        >
          <span className="inline-flex items-start gap-x1 font-bold">
            <span aria-hidden className="flex h-[1lh] items-center">
              <Sparkles className="size-x3_5 shrink-0" />
            </span>
            {t("hero.streak", { count: today.streak })}
          </span>
          <span className="inline-flex items-start gap-x1">
            <span aria-hidden className="flex h-[1lh] items-center">
              <Cloud className="size-x3_5 shrink-0" />
            </span>
            {t("hero.guardInfo", { count: today.guardCount })}
          </span>
        </span>
      </button>
      {open && <TodaySkyDetail today={today} onClose={() => setOpen(false)} />}
    </>
  );
}
