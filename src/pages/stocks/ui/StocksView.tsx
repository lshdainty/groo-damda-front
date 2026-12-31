import { useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import { useIsMounted } from "@/shared/lib/use-is-mounted";
import { List } from "@/shared/ds/list";
import { ResultSection } from "@/shared/ds/result-section";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@/shared/ds/segmented-control";
import { ChipTabsList, ChipTabsTrigger, Tabs } from "@/shared/ds/tabs";
import {
  TopNavigation,
  TopNavigationBackButton,
  TopNavigationTitle,
} from "@/shared/ds/top-navigation";
import { Skeleton } from "@/shared/ds/skeleton";
import { Card } from "@/shared/ds/card";
import { BandFailure } from "@/shared/ui/groo/band-parts";
import { ScreenBands } from "@/shared/ui/groo/screen-bands";
import { formatChangeRate } from "@/shared/lib/groo/format";
import { useMasked, won } from "@/shared/lib/groo/money-text";
import { amountText } from "@/features/stock/lib/amount-text";
import { BROKER_COPY, brokerPath } from "@/features/stock/lib/broker";
import { fmtFxRate, num } from "@/features/stock/lib/format";
import { marketLookup } from "@/features/stock/lib/market-state";
import {
  isHardError,
  isStaleError,
  isUnsupported,
} from "@/features/stock/lib/query-state";
import { visibleSymbols } from "@/features/stock/lib/watch-prices";
import type { SecuritiesBroker } from "@/features/stock/api/securitiesApi";
import type { WatchGroup } from "@/features/stock/api/stockApi";
import { useWatchGroups } from "@/features/stock/api/watchlistApi";
import {
  useMarketStatus,
  useSecuritiesCash,
  useSecuritiesExchangeRate,
  useSecuritiesHoldings,
} from "@/features/stock/model/useSecurities";
import {
  useTossIndicatorCandles,
  useTossIndicatorPrices,
} from "@/features/stock/model/useTossStocks";
import { useVisibleIds } from "@/features/stock/model/useVisibleIds";
import { useWatchQuotes } from "@/features/stock/model/useWatchQuotes";
import { InvestBand } from "@/features/stock/ui/phone/invest-band";
import {
  MarketBand,
  type IndexLine,
  type MarketState,
} from "@/features/stock/ui/phone/market-band";
import {
  BandTitle,
  DeltaText,
  LineSkeletons,
  LineValue,
  SourceLine,
  StockLine,
} from "@/features/stock/ui/phone/phone-parts";
import { StockSearchEntry } from "@/features/stock/ui/phone/stock-search";
import {
  WatchGroupDeleteConfirm,
  WatchGroupForm,
  WatchGroups,
} from "@/features/stock/ui/phone/watch-groups";
import { DeskColumns, DeskFrame, DeskSlot } from "./desk/desk-frame";
import { CompositionCard, StocksCard } from "./desk/desk-cards";
import {
  composition,
  directionOf,
  directionOfPct,
  holdingLines,
  investSummary,
  type CurrencyTotal,
} from "../model/invest";
import { TossDiscoverMobile } from "./TossDiscoverMobile";
import { joinMeta } from "@/shared/ds/i18n";

/** 지수로 세울 것 — 토스 시장 지표 카탈로그 8종 중 코스피 · 코스닥. 이름 키를 모르는 심볼은 그리지 않는다 */
const INDEX_SYMBOLS: string[] = ["KOSPI", "KOSDAQ"];

type Seg = "holdings" | "watch" | "discover";
type MarketFilter = "ALL" | "KRW" | "USD";

/**
 * 증권 화면 — 토스 · 나무가 **같은 컴포넌트로 같은 모양**(`/v1/securities/**`)을 받고 증권사는 `broker` 로 가른다.
 * 폰(I-13 B)은 상단 바(← 증권) → (증권사 Line) → 띠 ① 내 투자 → ② 시장 → ③ 종목.
 * 데스크톱 · 태블릿(I 26 ~ 31)은 같은 값을 카드로 — 1280 이상 왼쪽 열 내 투자 + 종목 · 오른쪽 열 시장 + 포트폴리오 구성,
 * 미만은 한 칸.
 *
 * 증권사에만 있는 것은 그 증권사 경로가 그린다 — 지수 줄 · 발견 탭은 토스 고유 경로(시장 지표 · 순위)라 토스만.
 * 나머지(보유 · 예수금 · 장 상태 · 환율 · 관심 시세)는 두 증권사가 같은 셈이다. 값이 없는 줄(나무 일간 손익 등)은
 * 증권사 이름이 아니라 **값이 없어서** 그리지 않는다. 증권사가 주지 않는 기능(409 `SEC_013`)은 그 부분만 접는다.
 * 종목 줄을 누르면 상세 페이지(`/desk/stocks/<broker>/:symbol`)로 간다. 탭은 `?tab=` 에 둬 돌아오면 그대로다.
 */
export function StocksView({
  broker,
  header,
  layout = "phone",
}: {
  broker: SecuritiesBroker;
  header?: ReactNode;
  /** phone = 띠 셋(768 미만) · desk = 카드 2 : 1(1280 이상) / 한 칸 720(768 ~ 1279) */
  layout?: "phone" | "desk";
}) {
  const { t } = useTranslation("stocks");
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const copy = BROKER_COPY[broker];
  // 지수 · 발견은 토스 고유 경로(시장 지표 · 순위)다
  const hasTossExtras = broker === "TOSS";
  const segs: Seg[] = hasTossExtras
    ? ["holdings", "watch", "discover"]
    : ["holdings", "watch"];
  const tabParam = params.get("tab");
  const seg: Seg = segs.includes(tabParam as Seg)
    ? (tabParam as Seg)
    : "holdings";
  const setSeg = (next: Seg) =>
    setParams(
      (p) => {
        if (next === "holdings") p.delete("tab");
        else p.set("tab", next);
        return p;
      },
      { replace: true },
    );
  const [filter, setFilter] = useState<MarketFilter>("ALL");
  const desk = layout === "desk";
  const stockPath = (symbol: string) =>
    `${brokerPath(broker)}/${encodeURIComponent(symbol)}`;
  const open = (symbol: string) => navigate(stockPath(symbol));
  const mask = useMasked("stocks.holdings");

  // ---- 내 투자 ---------------------------------------------------------------
  const holdingsQ = useSecuritiesHoldings(broker);
  const fxQ = useSecuritiesExchangeRate(broker);
  const fxRaw = fxQ.data?.rate ?? null;
  const fxRate = fxRaw != null && fxRaw > 0 ? fxRaw : null;
  const summary = investSummary(holdingsQ.data);
  const lines = useMemo(
    () => holdingLines(holdingsQ.data?.items ?? [], fxRate),
    [holdingsQ.data, fxRate],
  );
  const loading = holdingsQ.isLoading;
  const unsupported = isUnsupported(holdingsQ);
  const failed = !unsupported && isHardError(holdingsQ);

  const pctOf = (p: number) => formatChangeRate(Math.abs(p), { sign: "none" });
  const cur = (c: CurrencyTotal) => mask(amountText(c.evalAmount, c.currency));
  const pnlNode = (c: CurrencyTotal) => (
    <DeltaText
      dir={directionOf(c.profitLoss)}
      text={mask(
        joinMeta([
          amountText(Math.abs(c.profitLoss), c.currency),
          pctOf(c.profitRatePct),
        ]),
      )}
    />
  );

  // 지표 — 통화가 섞였고 서버가 원화 환산 합계를 냈으면 합계, 아니면 있는 통화 하나(국내 먼저)
  const main: CurrencyTotal | null =
    summary.mixed && summary.totalKrw
      ? summary.totalKrw
      : (summary.krw ?? summary.usd);
  const isTotal = main != null && main === summary.totalKrw;
  const metric = (() => {
    if (!main)
      return {
        label: t("summary.title"),
        // 보유를 못 받았으면 값 자리를 비운다 — 실패를 "0원" 으로 보이지 않는다(content-placeholder.md)
        amount: failed ? "" : mask(won(0)),
      };
    const label = isTotal
      ? t("namu.krwTotal")
      : summary.mixed
        ? main.currency === "KRW"
          ? t("namu.domesticValue")
          : t("namu.overseasValue")
        : t("summary.title");
    return {
      label,
      amount: isTotal
        ? mask(`≈ ${won(Math.round(main.evalAmount))}`)
        : cur(main),
      note:
        isTotal && fxRate != null
          ? t("namu.fxApplied", {
              rate: Math.round(fxRate).toLocaleString(),
            })
          : undefined,
      delta: {
        direction: directionOf(main.profitLoss),
        value: mask(
          joinMeta([
            amountText(Math.abs(main.profitLoss), main.currency),
            pctOf(main.profitRatePct),
          ]),
        ),
        text: t("invest.vsPurchase"),
        basis: t("invest.purchaseBasis"),
      },
    };
  })();

  // 주문 가능 · 예수금(I-13b 18) — 값이 없으면(null) 줄을 그리지 않고, 질의가 실패하면 이름만 두고 값 자리를 비운다
  // (구역 실패가 아니다 · "—" 를 두지 않는다 — groo-design content-placeholder.md "숫자 자리를 '—' · '0원' 으로 채우지 않습니다").
  // 증권사가 주지 않으면(409) 줄이 없다
  const cashKrwQ = useSecuritiesCash(broker, "KRW");
  const cashUsdQ = useSecuritiesCash(broker, "USD");
  const cashRow = (
    key: string,
    name: string,
    q: typeof cashKrwQ,
    pick: (c: NonNullable<typeof cashKrwQ.data>) => string | null,
    format: (n: number) => string,
  ) => {
    if (isUnsupported(q)) return [];
    const v = q.data ? pick(q.data) : null;
    const has = v != null && v.trim() !== "";
    if (!isHardError(q) && !q.isLoading && !has) return [];
    return [
      {
        key,
        name,
        value: q.isLoading ? (
          <Skeleton text="t5" className="w-[64px]" />
        ) : has ? (
          mask(format(num(v)))
        ) : null,
      },
    ];
  };
  const usdText = (n: number) => amountText(n, "USD");
  const investRows = [
    // 합계가 지표일 때는 두 통화를 줄로 풀어 보이고, 하나가 지표일 때는 다른 통화가 있으면 그것만 줄로
    ...(summary.mixed && summary.krw && main !== summary.krw
      ? [
          {
            key: "krw",
            name: t("namu.domesticValue"),
            value: (
              <LineValue
                amount={cur(summary.krw)}
                delta={pnlNode(summary.krw)}
              />
            ),
          },
        ]
      : []),
    ...(summary.mixed && summary.usd && main !== summary.usd
      ? [
          {
            key: "usd",
            name: t("namu.overseasValue"),
            value: (
              <LineValue
                amount={cur(summary.usd)}
                delta={pnlNode(summary.usd)}
              />
            ),
          },
        ]
      : []),
    ...(main?.purchaseAmount != null
      ? [
          {
            key: "purchase",
            name: t("holding.purchaseAmount"),
            value: mask(amountText(main.purchaseAmount, main.currency)),
          },
        ]
      : []),
    ...(main?.dailyProfitLoss != null
      ? [
          {
            key: "daily",
            name: t("holding.dailyPnl"),
            value: (
              <DeltaText
                strong
                dir={directionOfPct(main.dailyProfitRatePct ?? 0)}
                text={mask(
                  joinMeta([
                    amountText(Math.abs(main.dailyProfitLoss), main.currency),
                    pctOf(main.dailyProfitRatePct ?? 0),
                  ]),
                )}
              />
            ),
          },
        ]
      : []),
    ...cashRow(
      "orderable-krw",
      t("invest.orderableKrw"),
      cashKrwQ,
      (c) => c.orderable,
      won,
    ),
    // 달러는 주문 가능 금액을 주는 증권사(토스)와 예수금만 주는 증권사(나무)가 있다 — 이름은 그 증권사가 주는 칸을 따른다
    ...cashRow(
      copy.usdCash === "orderable" ? "orderable-usd" : "deposit-usd",
      t(
        copy.usdCash === "orderable"
          ? "invest.orderableUsd"
          : "invest.depositUsd",
      ),
      cashUsdQ,
      (c) => (copy.usdCash === "orderable" ? c.orderable : c.deposit),
      usdText,
    ),
    {
      key: "count",
      name: t("summary.holdingsCount"),
      value: summary.mixed
        ? t("namu.countSplit", { kr: summary.krwCount, us: summary.usdCount })
        : t("unit.count", { count: summary.count }),
    },
  ];
  // 받아 둔 보유 · 예수금이 있는 채 다시 받기가 실패했다 — 숫자는 두고 띠 한 줄(단계 4)
  const investStale =
    isStaleError(holdingsQ) || isStaleError(cashKrwQ) || isStaleError(cashUsdQ);
  const retryInvestStale = () => {
    if (holdingsQ.isError) void holdingsQ.refetch();
    if (cashKrwQ.isError) void cashKrwQ.refetch();
    if (cashUsdQ.isError) void cashUsdQ.refetch();
  };

  // ---- 시장 ----------------------------------------------------------------
  const idxQ = useTossIndicatorPrices(INDEX_SYMBOLS, hasTossExtras);
  const idxCandles = useTossIndicatorCandles(INDEX_SYMBOLS, hasTossExtras);
  const krQ = useMarketStatus(broker, "KR");
  const usQ = useMarketStatus(broker, "US");
  // 장 상태는 서버가 판정한 것만 그린다 — 못 받았으면(실패 · 미지원) 그 시장을 줄에서 빼고, 아직이면 Skeleton(검수 H4)
  const states: MarketState[] = [];
  for (const m of [
    {
      key: "kr",
      name: desk ? t("market.krFull") : t("market.krShort"),
      q: krQ,
    },
    {
      key: "us",
      name: desk ? t("market.usFull") : t("market.usShort"),
      q: usQ,
    },
  ]) {
    if (isUnsupported(m.q)) continue;
    const s = marketLookup(m.q);
    if (!s) continue;
    if (s.pending)
      states.push({
        key: m.key,
        name: m.name,
        open: false,
        label: "",
        pending: true,
      });
    else
      states.push({
        key: m.key,
        name: m.name,
        open: s.open,
        label: t(s.labelKey, s.time ? { time: s.time } : undefined),
      });
  }
  const indices: IndexLine[] = [];
  for (const i of hasTossExtras ? (idxQ.data ?? []) : []) {
    // 이름 키가 없는 심볼은 "코스닥" 으로 접지 않고 그리지 않는다(I-13 9)
    if (!t(`market.${i.symbol}`, { defaultValue: "" })) continue;
    if (num(i.lastPrice) <= 0) continue;
    const series = idxCandles.get(i.symbol);
    const trendPct =
      series && series.length >= 2 && series[0]! > 0
        ? ((series[series.length - 1]! - series[0]!) / series[0]!) * 100
        : null;
    indices.push({
      symbol: i.symbol,
      name: t(`market.${i.symbol}`),
      value: num(i.lastPrice).toLocaleString(undefined, {
        maximumFractionDigits: 2,
      }),
      series,
      trendPct,
    });
  }
  // 구역(상태 줄 · 지수 줄 · 환율 줄)마다 따로 실패한다 — 받은 구역은 그대로 그리고 못 받은 구역만 비운다.
  // 전부 못 받았을 때만 한 벌 실패(앱과 같은 규칙: 구역별 부분 실패 · 전부일 때만 한 벌).
  const downOf = (q: typeof krQ) => isHardError(q) || isUnsupported(q);
  const marketFailed =
    (!hasTossExtras || isHardError(idxQ)) &&
    downOf(krQ) &&
    downOf(usQ) &&
    isHardError(fxQ);
  // 한 벌 실패 자리가 맡는 질의 — [다시 시도] 는 그 가운데 실패한 것을 다시 부른다
  const marketQueries = hasTossExtras ? [idxQ, krQ, usQ, fxQ] : [krQ, usQ, fxQ];
  const refetchMarket = () => {
    for (const q of marketQueries) void q.refetch();
  };

  // ---- 종목 ----------------------------------------------------------------
  const watchQ = useWatchGroups();
  const groups = useMemo(() => watchQ.data ?? [], [watchQ.data]);
  const { visibleIds, track, allVisible } = useVisibleIds();
  const quoteSymbols = useMemo(
    () =>
      seg === "watch"
        ? visibleSymbols(
            groups,
            allVisible ? new Set(groups.map((g) => g.rowId)) : visibleIds,
          )
        : [],
    [seg, groups, visibleIds, allVisible],
  );
  const quotes = useWatchQuotes(broker, quoteSymbols);
  const [form, setForm] = useState<{ group: WatchGroup | null } | null>(null);
  const [deleting, setDeleting] = useState<WatchGroup | null>(null);
  const isMounted = useIsMounted();

  const shown =
    filter === "ALL" || !summary.mixed
      ? lines
      : lines.filter((l) => l.currency === filter);
  // 실패를 받는 중보다 먼저 본다 — 실패에서 다시 받는 동안(isLoading)도 실패 그대로 + 버튼 로딩이다
  const holdingsList = failed ? (
    <BandFailure band title={t("holdings.failTitle")} query={holdingsQ} />
  ) : loading ? (
    <LineSkeletons label={t("holdings.loading")} />
  ) : unsupported ? (
    <ResultSection
      kind="empty"
      size="medium"
      as="h3"
      icon={<Search aria-hidden />}
      title={t("unsupported.feature")}
    />
  ) : (
    <>
      {/* 받아 둔 값이 있는 채 실패는 맨 위 내 투자 띠의 Callout 하나가 말한다(같은 실패에 하나 — 검수 2차 L5) */}
      {summary.mixed && (
        <div className="px-x6 pb-x2 pt-x1">
          <SegmentedControl
            aria-label={t("namu.filterAria")}
            value={filter}
            onValueChange={(v) => setFilter(v as MarketFilter)}
          >
            <SegmentedControlItem value="ALL">
              {t("namu.filterAll")}
            </SegmentedControlItem>
            <SegmentedControlItem value="KRW">
              {t("namu.tabDomestic")}
            </SegmentedControlItem>
            <SegmentedControlItem value="USD">
              {t("namu.tabOverseas")}
            </SegmentedControlItem>
          </SegmentedControl>
        </div>
      )}
      {shown.length === 0 ? (
        <ResultSection
          kind="empty"
          size="medium"
          as="h3"
          icon={<Search aria-hidden />}
          title={
            lines.length === 0 ? t("holdings.empty") : t("namu.filterEmpty")
          }
        />
      ) : (
        <List aria-label={t("segments.holdings")}>
          {shown.map((l) => (
            <StockLine
              key={l.key}
              name={l.name}
              detail={
                l.holdingType === "GOLD"
                  ? t("holding.lineDescGold", {
                      code: l.symbol,
                      countText: l.qty.toLocaleString(),
                    })
                  : t("holding.lineDesc", {
                      code: l.symbol,
                      count: l.qty,
                      countText: l.qty.toLocaleString(),
                    })
              }
              amount={mask(amountText(l.value, l.currency))}
              pct={l.returnPct}
              // 금현물은 종목 상세가 없다(서버가 시세만 준다 — 상세 · 호가 · 차트 409) — 누르지 않는 줄로 둔다
              onClick={
                l.holdingType === "GOLD" ? undefined : () => open(l.symbol)
              }
            />
          ))}
        </List>
      )}
    </>
  );

  const investBand = (columns: boolean) => (
    <InvestBand
      label={metric.label}
      amount={metric.amount}
      delta={"delta" in metric ? metric.delta : undefined}
      note={"note" in metric ? metric.note : undefined}
      rows={investRows}
      loading={loading}
      failed={failed}
      failDescription={copy.investFailDesc ? t(copy.investFailDesc) : undefined}
      query={holdingsQ}
      priceFailed={investStale}
      priceRetrying={
        holdingsQ.isFetching || cashKrwQ.isFetching || cashUsdQ.isFetching
      }
      onRetryPrice={retryInvestStale}
      columns={columns}
      emptyNote={
        unsupported
          ? t("unsupported.feature")
          : !loading && !failed && summary.count === 0
            ? t("holdings.empty")
            : undefined
      }
      onOpenPortfolio={
        columns ? null : () => navigate(`${brokerPath(broker)}/portfolio`)
      }
    />
  );
  const marketBand = (
    <MarketBand
      markets={states}
      indices={indices}
      fx={{
        value: fxRate != null ? fmtFxRate(fxRate) : null,
        loading: fxQ.isLoading,
        base: t("market.fxBase"),
      }}
      loading={hasTossExtras && idxQ.isLoading}
      failed={marketFailed}
      priceFailed={
        (hasTossExtras && isStaleError(idxQ)) ||
        isStaleError(krQ) ||
        isStaleError(usQ)
      }
      priceRetrying={idxQ.isFetching || krQ.isFetching || usQ.isFetching}
      onRetryPrice={refetchMarket}
      query={marketQueries}
    />
  );
  const comp = composition(lines);
  const stocksTabs = (
    <>
      <Tabs value={seg} onValueChange={(v) => setSeg(v as Seg)}>
        <ChipTabsList
          variant="solid"
          size="medium"
          aria-label={t("list.tabsAria")}
        >
          <ChipTabsTrigger value="holdings">
            {t("segments.holdings")}
          </ChipTabsTrigger>
          <ChipTabsTrigger value="watch">{t("segments.watch")}</ChipTabsTrigger>
          {hasTossExtras && (
            <ChipTabsTrigger value="discover">
              {t("segments.discover")}
            </ChipTabsTrigger>
          )}
        </ChipTabsList>
      </Tabs>
      <div role="tabpanel" aria-labelledby="stocks-list-title">
        {seg === "holdings" ? (
          holdingsList
        ) : seg === "watch" ? (
          <WatchGroups
            groups={groups}
            loading={watchQ.isLoading}
            failed={isHardError(watchQ)}
            query={watchQ}
            priceOf={quotes.priceOf}
            quotesFailed={quotes.failed}
            quotesQuery={quotes.queries}
            quotesRetrying={quotes.retrying}
            onRetryQuotes={quotes.retry}
            track={track}
            onOpen={open}
            onAddGroup={() => setForm({ group: null })}
            onRenameGroup={(g) => setForm({ group: g })}
            onDeleteGroup={setDeleting}
          />
        ) : (
          <TossDiscoverMobile onOpen={open} />
        )}
      </div>
    </>
  );
  const dialogs = (
    <>
      {form && (
        <WatchGroupForm group={form.group} onClose={() => setForm(null)} />
      )}
      {deleting && (
        <WatchGroupDeleteConfirm
          group={deleting}
          onClose={() => setDeleting(null)}
          onAskAgain={(g) => {
            if (!isMounted()) return false;
            setDeleting(g);
            return true;
          }}
        />
      )}
    </>
  );

  // 폭으로 갈리는 건 몸통(폰 띠 · 넓은 화면 카드)뿐이다 — 관심 그룹 폼 · 삭제 확인은 갈림 밖 한 자리에 둔다.
  // 두 갈래에 따로 두면 폭이 768 을 넘나들 때 폼이 다시 붙으며 쓰던 이름이 빈다(I-wrap-b1 ε 9)
  const body = desk ? (
    <DeskFrame
      slot="stocks-desktop"
      title={t("nav.title")}
      source={t(copy.dataNotice)}
    >
      <DeskColumns
        left={
          <>
            <DeskSlot order={1} slot="invest">
              <Card className="p-0">{investBand(true)}</Card>
            </DeskSlot>
            <DeskSlot order={4} slot="stocks">
              <StocksCard onPick={open}>{stocksTabs}</StocksCard>
            </DeskSlot>
          </>
        }
        right={
          <>
            <DeskSlot order={2} slot="market">
              <Card className="p-0">{marketBand}</Card>
            </DeskSlot>
            <DeskSlot order={3} slot="composition">
              <CompositionCard
                data={{
                  items: comp.items,
                  notice: comp.fxMissing ? t("namu.donutNeedsFx") : undefined,
                }}
                loading={loading}
                failed={failed}
                query={holdingsQ}
              />
            </DeskSlot>
          </>
        }
      />
    </DeskFrame>
  ) : (
    <>
      <TopNavigation type="standard">
        <TopNavigationBackButton fallbackHref="/desk/more" />
        <TopNavigationTitle>{t("nav.title")}</TopNavigationTitle>
      </TopNavigation>
      {header}
      <ScreenBands>
        <div data-band="flush" data-section="invest">
          {investBand(false)}
        </div>
        <div data-band="flush" data-section="market">
          {marketBand}
        </div>
        <div data-band="flush" data-section="stocks">
          <BandTitle id="stocks-list-title">{t("list.title")}</BandTitle>
          <StockSearchEntry
            className="px-x6 pt-x2"
            onPick={(item) => open(item.symbol)}
          />
          {stocksTabs}
          <SourceLine>{t(copy.dataNotice)}</SourceLine>
        </div>
      </ScreenBands>
    </>
  );

  return (
    <>
      {body}
      {dialogs}
    </>
  );
}
