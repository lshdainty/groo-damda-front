import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import {
  TopNavigation,
  TopNavigationActions,
  TopNavigationBackButton,
  TopNavigationTitle,
} from "@/shared/ds/top-navigation";
import { ScreenBands } from "@/shared/ui/groo/screen-bands";
import { formatChangeRate } from "@/shared/lib/groo/format";
import { useMasked, won } from "@/shared/lib/groo/money-text";
import { BROKER_COPY, brokerPath } from "@/features/stock/lib/broker";
import { exchangeName } from "@/features/stock/lib/market-name";
import { formatDateLong } from "@/shared/lib/date";
import {
  changePctOf,
  fmtByCurrency,
  fmtCapKRW,
  fmtCapUsd,
  fmtShares,
  num,
} from "@/features/stock/lib/format";
import type { SecuritiesBroker } from "@/features/stock/api/securitiesApi";
import {
  useSecuritiesCandles,
  useSecuritiesExchangeRate,
  useSecuritiesHoldings,
  useSecuritiesInstruments,
  useSecuritiesInvestors,
  useSecuritiesQuote,
} from "@/features/stock/model/useSecurities";
import { useStockBySymbol } from "@/features/stock/model/useStockMaster";
import { pickHoldingName } from "@/entities/asset";
import { BandTitle, DeltaText } from "@/features/stock/ui/phone/phone-parts";
import { KR_TZ, US_TZ, dateKeyIn } from "@/features/stock/lib/market-day";
import {
  isHardError,
  isStaleError,
  isUnsupported,
} from "@/features/stock/lib/query-state";
import { useDayKey } from "@/features/stock/model/useDayKey";
import { BandFailure } from "@/shared/ui/groo/band-parts";
import { Card } from "@/shared/ds/card";
import { DeskColumns, DeskFrame, DeskSlot } from "../desk/desk-frame";
import { directionOf, directionOfPct, returnPctOf } from "../../model/invest";
import {
  DailyBand,
  DailyCard,
  HeadBand,
  InvestorBand,
  InvestorCard,
  KvBand,
  NamuNotice,
  QuotesBand,
  TradeTail,
  WatchToggle,
  type KvLine,
} from "./detail-parts";
import { joinMeta } from "@/shared/ds/i18n";

/**
 * "12주" · "1 share" · "1,234 shares" — 수(count)는 숫자로 넘겨 영어 단 · 복수를 고르고, 보이는 글은 쉼표를 넣은 값이다.
 * i18next 는 count 가 문자열이면 복수형을 고르지 않는다.
 */
const sharesUnit = (t: TFunction<"stocks">, n: number): string =>
  t("holding.sharesUnit", { count: n, countText: n.toLocaleString() });

/**
 * 종목 상세 페이지(I-13 18 ~ 21 · 33 ~ 35). 폰은 상단 바(← "종목 상세" + 관심 Toggle) 아래 띠:
 * ① 머리 · 차트 ② 내 보유(보유일 때만) ③ 오늘 시세 ④ 호가 · 체결 ⑤ 투자자별 매매동향(국내 종목) ⑥ 기본 정보 ⑦ 일별 시세(+ 토스는 끝에 매매)
 * — 두 증권사 공통(I-13b U3). 768 이상은 같은 구역을 카드로 — 제목 줄 위 "‹ 증권", 1280 이상 2 : 1
 * (왼쪽 머리 · 차트 → 투자자별 → 일별 시세, 오른쪽 내 보유 → 오늘 시세 → 호가 · 체결 → 기본 정보), 미만은 폰 띠 차례의 한 칸 720.
 * 주소만으로 열린다 — 보유 종목인지는 같은 보유 질의에서 찾는다.
 *
 * **두 증권사가 같은 본문이다** — 상세 시세(`quote`) + 기본 정보(`instruments`) + 보유 · 투자자별 · 캔들을 공통 경로로
 * 받는다. 예전엔 토스 상세를 다섯 경로(시세 · 상하한가 · 종목 정보 · 경고 · 전일 종가용 일봉)로 짜 맞추고 나무 상세는
 * 따로 그렸다. 값이 없는 칸(토스 업종 · 나무 일간 손익 등)은 증권사 이름이 아니라 값이 없어서 줄을 그리지 않는다.
 */
export function StockDetailView({
  broker,
  symbol,
  layout = "phone",
}: {
  broker: SecuritiesBroker;
  symbol: string;
  layout?: "phone" | "desk";
}) {
  const { t } = useTranslation("stocks");
  const master = useStockBySymbol(symbol, { reference: true }).data ?? null;
  const desk = layout === "desk";
  const body = <DetailBody broker={broker} symbol={symbol} desk={desk} />;
  if (desk)
    return (
      <DeskFrame
        slot="stock-detail-desktop"
        title={t("detail.sheetTitle")}
        parent={{ to: brokerPath(broker), label: t("nav.title") }}
        source={t(BROKER_COPY[broker].dataNotice)}
      >
        {body}
      </DeskFrame>
    );
  return (
    <>
      <TopNavigation type="standard">
        <TopNavigationBackButton fallbackHref={brokerPath(broker)} />
        <TopNavigationTitle>{t("detail.sheetTitle")}</TopNavigationTitle>
        <TopNavigationActions>
          <WatchToggle symbol={symbol} marketCode={master?.marketCode} />
        </TopNavigationActions>
      </TopNavigation>
      <ScreenBands>{body}</ScreenBands>
    </>
  );
}

const flush = (name: string, node: React.ReactNode) =>
  node ? (
    <div data-band="flush" data-section={name}>
      {node}
    </div>
  ) : null;

/** 빈 문자열 · 없는 칸 → null (모든 칸이 문자열이고 null 일 수 있다) */
const numOrNull = (v: string | null | undefined): number | null => {
  if (v == null || v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const textOrNull = (v: string | null | undefined): string | null =>
  v != null && v.trim() !== "" ? v.trim() : null;
/** 20231227 → 2023-12-27 (이미 날짜 꼴이면 그대로) */
const dateText = (v: string): string =>
  /^\d{8}$/.test(v) ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6)}` : v;

function DetailBody({
  broker,
  symbol,
  desk,
}: {
  broker: SecuritiesBroker;
  symbol: string;
  desk: boolean;
}) {
  const { t, i18n } = useTranslation("stocks");
  const mask = useMasked("stocks.detail");
  const master = useStockBySymbol(symbol, { reference: true }).data ?? null;
  // 상세 시세 하나 — 머리 · 오늘 시세 · 상하한가(+ 같은 응답에 오면 호가)가 이 응답이다. 10초 · 상세가 보일 때만
  const quoteQ = useSecuritiesQuote(broker, symbol);
  const q = quoteQ.data?.quote ?? null;
  const quoteFailed = isHardError(quoteQ);
  // 상세 시세가 끝난 뒤(성공 · 실패 모두) 기본 정보 · 투자자별 · 일별 시세를 연다 — 처음 한꺼번에 몰리지 않게
  // (나무 사용자당 초당 한도). 나무 기본 정보는 같은 상세 응답으로 서버가 채워 두어 상류를 다시 부르지 않는다
  const afterQuote = quoteQ.isFetched;
  const infoQ = useSecuritiesInstruments(broker, [symbol], afterQuote);
  const info =
    infoQ.data?.find((i) => i.symbol === symbol) ?? infoQ.data?.[0] ?? null;
  const infoUnsupported = isUnsupported(infoQ);
  const holdingsQ = useSecuritiesHoldings(broker);
  const holding =
    holdingsQ.data?.items.find((h) => h.symbol === symbol) ?? null;
  const fxQ = useSecuritiesExchangeRate(broker);
  const fxRaw = fxQ.data?.rate ?? null;
  const fxRate = fxRaw != null && fxRaw > 0 ? fxRaw : null;

  // 이름은 화면 언어를 따른다(마스터 nameKr · nameEn) — 마스터에 없으면 시세 · 정보 · 보유 이름, 그것도 없으면 종목 코드
  const name = pickHoldingName(
    {
      nameKr: master?.nameKr,
      nameEn: master?.nameEn,
      holdingName: q?.name || info?.name || holding?.name,
      symbol,
    },
    i18n.language,
  ).name;
  // 통화는 시세 응답의 것을 먼저 쓴다. 어디서도 모르면 빈 값 — 숫자만 보이고 KRW 로 추정하지 않는다(검수 M6)
  const currency =
    q?.currency ??
    info?.currency ??
    holding?.currency ??
    master?.currency ??
    "";
  // 시장 — 통화로, 통화를 모르면 마스터 국가로
  const isUs =
    currency === "USD" || (!currency && master?.countryCode === "US");
  const isKr =
    currency === "KRW" || (!currency && master?.countryCode === "KR");
  const last = numOrNull(q?.price);
  const prevClose = numOrNull(q?.previousClose);
  const changePct = changePctOf(last, prevClose);
  // 머리 증감의 금액 — 전일 종가를 못 받았으면 둘 다 없다(0.00% 를 지어내지 않는다)
  const changeAmount =
    last != null && prevClose != null && prevClose > 0
      ? last - prevClose
      : null;
  const marketCode = master?.marketCode ?? info?.marketCode ?? q?.marketCode;
  // 시장 표시 — 거래소(나스닥 · 뉴욕 …)를 먼저, 모르면 시장. 미국은 시장이 `US` 하나라 거래소라야 갈린다
  const market = exchangeName(t, {
    exchangeCode: master?.exchangeCode ?? info?.exchangeCode ?? q?.exchangeCode,
    marketCode,
  });
  const securityType = info?.securityType ?? master?.securityType;
  const kind =
    securityType === "ETF"
      ? "ETF"
      : t(`securityType.${master?.securityType ?? "STOCK"}`, {
          defaultValue: t("info.stock"),
        });

  // 내 보유 — 한 줄에 하나. 값이 없는 칸(나무 일간 손익 · 토스 매도가능 등)은 줄이 없다
  const holdRows: KvLine[] = [];
  if (holding) {
    const cur = holding.currency.toUpperCase();
    const ev = num(holding.evalAmount);
    const pnl = num(holding.profitLoss);
    const pnlPct = returnPctOf(holding);
    const purchase = numOrNull(holding.purchaseAmount) ?? ev - pnl;
    const day = numOrNull(holding.dailyProfitLoss);
    const commission = numOrNull(holding.commission);
    const tax = numOrNull(holding.tax);
    const sellable = numOrNull(holding.sellableQuantity);
    const d = (n: number, text: string) => (
      <DeltaText dir={directionOf(n)} text={mask(text)} strong />
    );
    holdRows.push(
      {
        key: "ev",
        name: t("holding.marketValue"),
        value: mask(fmtByCurrency(ev, cur)),
      },
      {
        key: "pnl",
        name: t("holding.profitLoss"),
        value: d(pnl, fmtByCurrency(Math.abs(pnl), cur)),
      },
      {
        key: "rate",
        name: t("holding.returnRate"),
        value: (
          <DeltaText
            strong
            dir={directionOfPct(pnlPct)}
            text={formatChangeRate(Math.abs(pnlPct), { sign: "none" })}
          />
        ),
      },
      {
        key: "qty",
        name: t("holding.quantity"),
        value: sharesUnit(t, num(holding.quantity)),
      },
      {
        key: "avg",
        name: t("holding.avgPrice"),
        value: fmtByCurrency(num(holding.avgPrice), cur),
      },
      {
        key: "cost",
        name: t("holding.purchaseAmount"),
        value: mask(fmtByCurrency(purchase, cur)),
      },
      ...(day != null
        ? [
            {
              key: "day",
              name: t("holding.dailyPnl"),
              value: d(day, fmtByCurrency(Math.abs(day), cur)),
            },
          ]
        : []),
      ...(commission != null || tax != null
        ? [
            {
              key: "fees",
              name: t("holding.feesTax"),
              value: fmtByCurrency((commission ?? 0) + (tax ?? 0), cur),
            },
          ]
        : []),
      ...(sellable != null
        ? [
            {
              key: "sell",
              name: t("holding.sellable"),
              value: sharesUnit(t, sellable),
            },
          ]
        : []),
    );
  }

  // 오늘 시세(I-13b 20) — 시가 · 고가 · 저가 · 거래량 · 상하한가는 상세 시세. 상세 시세가 시고저 · 거래량을 주지 않으면(토스)
  // 일봉의 오늘 봉(마지막 봉 날짜가 그 시장의 오늘일 때만)으로 채운다
  const quoteHasDay =
    q != null &&
    [q.open, q.high, q.low, q.volume].some((v) => numOrNull(v) != null);
  const needBar = quoteQ.isFetched && !quoteHasDay && !!currency;
  const todayQ = useSecuritiesCandles(broker, symbol, "1d", 3, {
    enabled: needBar,
    refetchInterval: 60_000,
  });
  // 오늘 봉 — "오늘" 은 그 시장의 거래일이다(미국은 뉴욕 날짜). 한국 날짜로 가르면 한국 자정 뒤 미국 장중에 띠가 사라진다(검수 M7).
  // 순서를 가정하지 않는다 — 날짜로 찾는다. 날이 바뀌면 `useDayKey` 가 다시 판정하게 한다
  const dayKey = useDayKey(isUs ? US_TZ : KR_TZ);
  const todayBar = needBar
    ? ((todayQ.data?.candles ?? []).find(
        (c) => dateKeyIn(c.timestamp, isUs ? US_TZ : KR_TZ) === dayKey,
      ) ?? null)
    : null;
  const todayRows: KvLine[] = [];
  const px = (label: string, key: string, v: number | null) => {
    if (v != null)
      todayRows.push({
        key,
        name: t(label),
        value: fmtByCurrency(v, currency),
      });
  };
  px("today.open", "open", numOrNull(q?.open ?? todayBar?.openPrice));
  px("today.high", "high", numOrNull(q?.high ?? todayBar?.highPrice));
  px("today.low", "low", numOrNull(q?.low ?? todayBar?.lowPrice));
  const vol = numOrNull(q?.volume ?? todayBar?.volume);
  if (vol != null)
    todayRows.push({
      key: "volume",
      name: t("today.volume"),
      value: sharesUnit(t, Math.round(vol)),
    });
  const upper = numOrNull(q?.upperLimit);
  if (upper != null)
    todayRows.push({
      key: "up",
      name: t("info.upperLimit"),
      value: fmtByCurrency(upper, currency),
      tone: "critical",
    });
  const lower = numOrNull(q?.lowerLimit);
  if (lower != null)
    todayRows.push({
      key: "low-limit",
      name: t("info.lowerLimit"),
      value: fmtByCurrency(lower, currency),
      tone: "informative",
    });
  const todayLoading = quoteQ.isPending || (needBar && todayQ.isPending);
  // 상세 시세도 일봉도 못 받았다 — 실패 한 벌(일봉이 필요 없으면 상세 시세 실패만으로)
  const todayFailed =
    quoteFailed && (!needBar || isHardError(todayQ)) && todayRows.length === 0;
  const todayStale = isStaleError(quoteQ) || (needBar && isStaleError(todayQ));
  const retryToday = () => {
    void quoteQ.refetch();
    if (needBar) void todayQ.refetch();
  };
  const todayBand =
    todayLoading || todayFailed || todayRows.length > 0 ? (
      <KvBand
        id="stock-today"
        title={t("today.title")}
        rows={
          todayLoading
            ? (["open", "high", "low", "volume"] as const).map((k) => ({
                key: k,
                name: t(`today.${k}`),
                value: "",
              }))
            : todayRows
        }
        loading={todayLoading}
        stale={
          !todayFailed && todayStale
            ? {
                onRetry: retryToday,
                retrying: quoteQ.isFetching || todayQ.isFetching,
              }
            : undefined
        }
        failed={
          todayFailed
            ? {
                title: t("today.failTitle"),
                query: needBar ? [quoteQ, todayQ] : quoteQ,
              }
            : undefined
        }
      />
    ) : null;

  // 기본 정보 — 시장 · 종목 유형 · 통화 + 받은 것만(업종 · 시가총액 · 상장일 · 주식 수 · 거래상태)
  const priceInKrw =
    last == null
      ? null
      : isUs
        ? fxRate == null
          ? null
          : last * fxRate
        : isKr
          ? last
          : null;
  const shares = numOrNull(info?.sharesOutstanding) ?? 0;
  const infoRows: KvLine[] = [
    {
      key: "market",
      name: t("info.market"),
      value: market ? market : isUs ? t("market.usShort") : t("market.krShort"),
    },
    {
      key: "type",
      name: t("info.securityType"),
      value: securityType === "ETF" ? "ETF" : t("info.stock"),
    },
    { key: "cur", name: t("info.currency"), value: info?.currency ?? currency },
  ];
  const sector = textOrNull(info?.sector);
  if (sector)
    infoRows.push({ key: "sector", name: t("info.sector"), value: sector });
  // 시가총액 — 서버가 주면 그 값(거래 통화 기준: 원은 그대로, 달러는 환율이 있으면 원, 없으면 줄을 지우지 않고 달러 —
  // 환율 없이 원으로 지어내지 않는다). 주지 않으면(토스) 현재가 × 주식 수의 원화 환산
  const cap = numOrNull(info?.marketCap);
  const capText =
    cap != null && cap > 0
      ? isUs
        ? fxRate != null
          ? fmtCapKRW(cap * fxRate)
          : fmtCapUsd(cap)
        : isKr
          ? fmtCapKRW(cap)
          : null
      : priceInKrw != null && shares > 0
        ? fmtCapKRW(priceInKrw * shares)
        : null;
  if (capText)
    infoRows.push({ key: "cap", name: t("info.marketCap"), value: capText });
  const listed = textOrNull(info?.listingDate);
  if (listed)
    infoRows.push({
      key: "list",
      name: t("info.listDate"),
      value: formatDateLong(dateText(listed)),
    });
  if (shares > 0)
    infoRows.push({
      key: "shares",
      name: isUs ? t("info.sharesOutstanding") : t("info.listedShares"),
      value: fmtShares(shares),
    });
  // 거래상태는 증권사가 알려 줄 때만(국내 종목) — 모르는 값을 "정상" 으로 말하지 않는다(미국 · 빈 응답은 줄 없음, 검수 M5)
  if (info?.tradingSuspended != null)
    infoRows.push({
      key: "status",
      name: t("info.tradingStatus"),
      value: info.tradingSuspended ? t("info.suspended") : t("info.normal"),
      tone: info.tradingSuspended ? "critical" : "positive",
    });

  // 투자자별 매매동향 — 국내 종목만(시장을 알기 전엔 부르지 않는다). 미국이면 띠 · 카드가 없다
  const investorsQ = useSecuritiesInvestors(broker, symbol, isKr && afterQuote);
  const showInvestors = isKr && !isUnsupported(investorsQ);

  const head = (
    <HeadBand
      name={name}
      detail={joinMeta([symbol, market, kind])}
      priceText={
        last != null && last > 0 ? fmtByCurrency(last, currency) : null
      }
      pct={changePct}
      changeAmount={changeAmount}
      currency={currency}
      approx={
        isUs && last != null && fxRate != null
          ? `≈ ${won(Math.round(last * fxRate))}`
          : undefined
      }
      unavailable={
        !quoteFailed && !quoteQ.isPending && (last == null || last === 0)
          ? t(BROKER_COPY[broker].priceUnavailable)
          : undefined
      }
      // 실패에서 다시 받는 동안(isPending)은 받는 중이 아니라 실패 그대로다 — 가격 자리 스켈레톤을 두지 않는다
      loading={quoteQ.isPending && !quoteFailed}
      // 처음 실패는 그 자리 Result Section, 받아 둔 값이 있는 채 다시 받기 실패는 값을 두고 Callout(단계 4)
      failed={quoteFailed}
      stale={isStaleError(quoteQ)}
      query={quoteQ}
      warnings={(info?.warnings ?? []).map((w) =>
        t(`warning.${w.warningType}`, { defaultValue: w.warningType }),
      )}
      symbol={symbol}
      isUs={isUs}
      broker={broker}
      watch={
        desk ? (
          <WatchToggle symbol={symbol} marketCode={master?.marketCode} body />
        ) : undefined
      }
      chartHeight={desk ? 200 : 168}
    />
  );
  const holdBand = holding && (
    <KvBand
      id="stock-holding"
      title={t("holding.title")}
      rows={holdRows}
      stale={
        isStaleError(holdingsQ)
          ? {
              onRetry: () => void holdingsQ.refetch(),
              retrying: holdingsQ.isFetching,
            }
          : undefined
      }
    />
  );
  const quotesBand = (
    <QuotesBand
      broker={broker}
      symbol={symbol}
      currency={currency}
      lastPrice={last}
      changePct={changePct}
      quoteBook={{
        data: quoteQ.data?.orderbook ?? null,
        isPending: quoteQ.isPending,
        isError: false,
        isFetching: quoteQ.isFetching,
        isFetchedAfterMount: quoteQ.isFetchedAfterMount,
        refetch: () => quoteQ.refetch(),
      }}
    />
  );
  // 정보 조회가 실패했는데 "정상" 으로 그리면 거래정지 종목이 멀쩡해 보인다 — 실패 한 벌(검수 H2).
  // 증권사가 주지 않으면(409) 실패가 아니다 — 마스터로 아는 세 줄만
  const infoBand =
    isHardError(infoQ) && !infoUnsupported ? (
      <section aria-labelledby="stock-info">
        <BandTitle id="stock-info">{t("info.title")}</BandTitle>
        <div className="pb-x6 pt-x3">
          <BandFailure
            band
            title={t("info.failTitle")}
            query={infoQ}
            // 성공하면 KvBand 로 바뀌며 제목이 새로 붙는다
            titleId="stock-info"
          />
        </div>
      </section>
    ) : (
      <KvBand
        id="stock-info"
        title={t("info.title")}
        rows={infoRows}
        loading={infoQ.isPending && !infoUnsupported}
      />
    );
  // 일별 시세 끝 — 토스는 매매(주문 전 막힌 단추 · 수수료 안내 · 토스 출처 두 줄), 나무는 시세 안내 한 줄(I-13 21)
  const tail = broker === "TOSS" ? <TradeTail isUs={isUs} /> : <NamuNotice />;

  if (desk)
    return (
      <DeskColumns
        left={
          <>
            <DeskSlot order={1} slot="head">
              <Card>{head}</Card>
            </DeskSlot>
            {showInvestors && (
              <DeskSlot order={5} slot="investor">
                <InvestorCard q={investorsQ} />
              </DeskSlot>
            )}
            <DeskSlot order={7} slot="daily">
              <DailyCard
                symbol={symbol}
                broker={broker}
                enabled={afterQuote}
                currency={currency}
                tail={tail}
              />
            </DeskSlot>
          </>
        }
        right={
          <>
            {holdBand && (
              <DeskSlot order={2} slot="holding">
                <Card className="p-0">{holdBand}</Card>
              </DeskSlot>
            )}
            {todayBand && (
              <DeskSlot order={3} slot="today">
                <Card className="p-0">{todayBand}</Card>
              </DeskSlot>
            )}
            <DeskSlot order={4} slot="quotes">
              <Card className="p-0">{quotesBand}</Card>
            </DeskSlot>
            <DeskSlot order={6} slot="info">
              <Card className="p-0">{infoBand}</Card>
            </DeskSlot>
          </>
        }
      />
    );

  return (
    <>
      <div>{head}</div>
      {holdBand && flush("holding", holdBand)}
      {flush("today", todayBand)}
      {flush("quotes", quotesBand)}
      {showInvestors && flush("investor", <InvestorBand q={investorsQ} />)}
      {flush("info", infoBand)}
      {flush(
        "daily",
        <DailyBand
          symbol={symbol}
          broker={broker}
          enabled={afterQuote}
          currency={currency}
          tail={tail}
        />,
      )}
    </>
  );
}
