import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChartPie, ChevronRight } from "lucide-react";
import { CardStat, type DeltaProps } from "@/shared/ds/card";
import { withCommaBreaks } from "@/shared/ds/i18n";
import { List, ListButtonItem, ListTile } from "@/shared/ds/list";
import { LoadingRegion, Skeleton } from "@/shared/ds/skeleton";
import type { RetryableQuery } from "@/shared/api";
import { BandFailure } from "@/shared/ui/groo/band-parts";
import { KvListItem } from "./phone-parts";
import { PriceStaleCallout } from "./price-fail-band";

/*
 * 띠 ① 내 투자(I-13 7 · 8) — 지표(라벨 · 금액 · 증감) + 키-값 줄 + 포트폴리오 구성 줄.
 * 띠 안은 카드 안과 같다: 위 24 · 좌우 24 · 아래 24. 지표 아래 12 에 키-값, 키-값 줄은 제 좌우 24 를 갖는다.
 * 금액은 글로 만들어 넘긴다(원까지 · 가리기 반영) — 이 부품은 값을 모른다.
 */

export interface InvestRow {
  key: string;
  name: string;
  value: ReactNode;
}

export function InvestBand({
  label,
  amount,
  delta,
  note,
  rows,
  onOpenPortfolio,
  extraLinks,
  loading,
  failed,
  failDescription,
  query,
  emptyNote,
  columns,
  priceFailed,
  priceRetrying,
  onRetryPrice,
}: {
  label: string;
  amount: string;
  delta?: DeltaProps;
  /** 지표 아래 한 줄 설명(환율 적용 — 증감 아님) */
  note?: string;
  rows: InvestRow[];
  /** 포트폴리오 구성 페이지로 — 없으면 줄을 두지 않는다 */
  onOpenPortfolio: (() => void) | null;
  /** 포트폴리오 구성 줄 다음에 오는 줄(나무 "계좌 자세히") */
  extraLinks?: ReactNode;
  loading?: boolean;
  failed?: boolean;
  /** 실패 설명 — 없으면 "잠시 뒤 다시 시도해주세요." */
  failDescription?: string;
  /** 실패 자리가 맡는 질의(보유) — [다시 시도] 와 다시 받는 동안의 버튼 로딩 */
  query: RetryableQuery | readonly RetryableQuery[];
  /** 보유가 없을 때 지표 아래 글(나무) */
  emptyNote?: string;
  /**
   * 데스크톱 · 태블릿 카드 안(13-2 28) — 키-값을 지표 아래 20 에 가로 칸으로 늘어놓는다(라벨 위 · 값 아래).
   * 포트폴리오 구성 줄은 두지 않는다(오른쪽 · 아래에 구성 카드가 있다).
   */
  columns?: boolean;
  /** 받아 둔 숫자가 있는 채 다시 받기(폴링)가 실패했다 — 숫자는 두고 지표 아래 띠 한 줄(단계 4) */
  priceFailed?: boolean;
  /** 다시 받는 중 — Callout 다시 누름을 무시한다 */
  priceRetrying?: boolean;
  onRetryPrice?: () => void;
}) {
  const { t } = useTranslation("stocks");
  return (
    <section aria-labelledby="stocks-invest-title" data-section="invest">
      <h2 id="stocks-invest-title" className="sr-only">
        {t("invest.title")}
      </h2>
      {failed ? (
        <div className="pb-x6 pt-x3">
          <BandFailure
            band
            title={t("invest.failTitle")}
            description={failDescription}
            query={query}
          />
        </div>
      ) : (
        <div className="pb-x6 pt-x6">
          {/* 섹션 첫 줄 — 숫자를 읽기 전에 "마지막으로 받은 값" 임을 먼저 알린다(앱 p4a 와 같은 자리) */}
          {!loading && priceFailed && (
            <PriceStaleCallout
              onRetry={onRetryPrice ?? (() => {})}
              retrying={priceRetrying}
              className="pb-x4"
            />
          )}
          <div className="px-x6">
            {loading ? (
              // 화면 맨 위 내 투자 금액 — 화면 전체를 대신해 기다리는 첫 영역이라 5초 오래 걸림 글을 화면에 둔다(앱 토스 · 나무 띠와
              // 같다). 이름(label)은 틀이라 영역 밖, 아래 값 칸 · 보유 목록은 부속(알림만)
              <div className="flex flex-col items-start">
                <span className="text-t3 font-medium text-fg-neutral-subtle">
                  {label}
                </span>
                <LoadingRegion
                  pending
                  showSlowText
                  className="flex w-full flex-col items-start"
                  noteClassName="mt-x1"
                  fallback={
                    <>
                      <Skeleton text="t9" className="mt-x1 w-3/5" />
                      <Skeleton text="t4" className="mt-x1 w-2/5" />
                    </>
                  }
                />
              </div>
            ) : (
              <CardStat label={label} value={amount} delta={delta} />
            )}
            {!loading && note && (
              <p className="m-0 mt-x1 text-t3 text-fg-neutral-subtle">{note}</p>
            )}
            {!loading && emptyNote && (
              <p className="m-0 mt-x2 text-t4 text-fg-neutral-subtle">
                {emptyNote}
              </p>
            )}
          </div>
          {columns ? (
            <dl
              className="m-0 mt-x5 grid gap-x4 px-x6"
              style={{
                gridTemplateColumns: `repeat(${Math.min(Math.max(rows.length, 1), 3)}, minmax(0, 1fr))`,
              }}
              aria-label={t("invest.title")}
            >
              {rows.map((r) => (
                <div key={r.key} className="min-w-0">
                  <dt className="text-t3 font-medium text-fg-neutral-subtle">
                    {r.name}
                  </dt>
                  <dd
                    data-slot="kv-value"
                    className="m-0 mt-x1 text-t5 font-bold tabular-nums text-fg-neutral [&_[data-slot=line-value]]:max-w-none [&_[data-slot=line-value]]:items-start"
                  >
                    {loading ? (
                      <Skeleton text="t5" className="w-[64px]" />
                    ) : typeof r.value === "string" ? (
                      withCommaBreaks(r.value)
                    ) : (
                      r.value
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <List className="mt-x3" aria-labelledby="stocks-invest-title">
              {rows.map((r) => (
                <KvListItem
                  key={r.key}
                  name={r.name}
                  value={r.value}
                  loading={loading}
                />
              ))}
              {onOpenPortfolio && <PortfolioLink onOpen={onOpenPortfolio} />}
              {extraLinks}
            </List>
          )}
        </div>
      )}
    </section>
  );
}

/** 포트폴리오 구성 줄 — 앞 아이콘 타일(회색 옅은 바탕) · 제목 · 설명 · 꺾쇠. 종목 타일이 아니다 */
function PortfolioLink({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation("stocks");
  return (
    <ListButtonItem
      prefix={
        <ListTile className="bg-bg-neutral-weak text-fg-neutral">
          <ChartPie size={20} aria-hidden />
        </ListTile>
      }
      title={t("portfolio.title")}
      detail={t("portfolio.allSub")}
      suffix={
        <ChevronRight
          size={20}
          aria-hidden
          className="text-fg-neutral-subtle"
        />
      }
      onClick={onOpen}
    />
  );
}
