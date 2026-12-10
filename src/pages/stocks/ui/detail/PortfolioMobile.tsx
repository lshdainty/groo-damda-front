import { isHardError, isStaleError } from "@/features/stock/lib/query-state";
import { PriceStaleCallout } from "@/features/stock/ui/phone/price-fail-band";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  TopNavigation,
  TopNavigationBackButton,
  TopNavigationTitle,
} from "@/shared/ds/top-navigation";
import { ScreenBands } from "@/shared/ui/groo/screen-bands";
import { cn } from "@/shared/lib/cn";
import type { ReactNode } from "react";
import { brokerPath } from "@/features/stock/lib/broker";
import { mergeNamuHoldings } from "@/features/stock/lib/holdings";
import { num } from "@/features/stock/lib/format";
import {
  useNamuExchangeRate,
  useNamuHoldings,
} from "@/features/stock/model/useNamu";
import {
  useTossAccounts,
  useTossExchangeRate,
  useTossHoldings,
} from "@/features/stock/model/useTossStocks";
import { CompositionBody } from "@/features/stock/ui/phone/composition";
import {
  composition,
  namuHoldingLines,
  tossHoldingLines,
} from "../../model/invest";

/** 포트폴리오 구성 페이지 — 폰(I-13 19). 상단 바 ← + "포트폴리오 구성", 띠 하나(도넛 + 범례). 비중은 원화 환산 */
export function PortfolioMobile({ broker }: { broker: "TOSS" | "NAMU" }) {
  const { t } = useTranslation("stocks");
  return (
    <>
      <TopNavigation type="standard">
        <TopNavigationBackButton fallbackHref={brokerPath(broker)} />
        <TopNavigationTitle>{t("portfolio.title")}</TopNavigationTitle>
      </TopNavigation>
      {/* 띠 하나(도넛 + 범례). 결과만 남으면 띠가 남은 높이를 채우고 결과는 그 세로 가운데 — 아래 회색 바닥을 남기지 않는다
          (result-section.md "결과만 남은 화면 — 흰 면 위에") */}
      <ScreenBands className="flex-1">
        {broker === "TOSS" ? <TossComposition /> : <NamuComposition />}
      </ScreenBands>
    </>
  );
}

/** 구성 띠 — 결과(실패 · 환율 없음 · 보유 0)만 남으면 남은 높이를 채운다 */
function Band({ result, children }: { result: boolean; children: ReactNode }) {
  return (
    <div
      data-band="flush"
      data-fill={result || undefined}
      className={cn(result && "flex flex-1 flex-col")}
    >
      {children}
    </div>
  );
}

function TossComposition() {
  const { t } = useTranslation("stocks");
  const accountsQ = useTossAccounts();
  const seq = accountsQ.data?.[0]?.accountSeq ?? null;
  const holdingsQ = useTossHoldings(seq);
  const fxQ = useTossExchangeRate();
  const fx = fxQ.data ? num(fxQ.data.rate) : null;
  const data = useMemo(() => {
    const c = composition(tossHoldingLines(holdingsQ.data?.items ?? [], fx));
    return {
      items: c.items,
      notice: c.fxMissing ? t("namu.donutNeedsFx") : undefined,
    };
  }, [holdingsQ.data, fx, t]);
  const retry = () => {
    void accountsQ.refetch();
    void holdingsQ.refetch();
  };
  const failed = isHardError(accountsQ) || isHardError(holdingsQ);
  const loading = accountsQ.isLoading || (seq != null && holdingsQ.isLoading);
  const result =
    failed || (!loading && (data.notice != null || data.items.length === 0));
  return (
    <Band result={result}>
      {/* 받아 둔 보유가 있는 채 다시 받기가 실패했다 — 구성은 두고 띠 한 줄(단계 4) */}
      {!failed && (isStaleError(accountsQ) || isStaleError(holdingsQ)) && (
        <PriceStaleCallout
          onRetry={retry}
          retrying={accountsQ.isFetching || holdingsQ.isFetching}
          className="pb-x2"
        />
      )}
      <CompositionBody
        page
        data={data}
        loading={loading}
        failed={failed}
        onRetry={retry}
      />
    </Band>
  );
}

function NamuComposition() {
  const { t } = useTranslation("stocks");
  const krwQ = useNamuHoldings("KRW");
  const usdQ = useNamuHoldings("USD");
  const fxQ = useNamuExchangeRate();
  const view = useMemo(
    () => mergeNamuHoldings(krwQ.data, usdQ.data, fxQ.data?.rate ?? null),
    [krwQ.data, usdQ.data, fxQ.data],
  );
  const c = composition(namuHoldingLines(view));
  const failed = isHardError(krwQ) && isHardError(usdQ);
  // 한 통화만 못 받았거나(그 통화가 구성에서 빠진다) 받아 둔 값이 있는 채 실패했다 — 띠 한 줄(단계 4)
  const partial = !failed && (krwQ.isError || usdQ.isError);
  const loading = krwQ.isLoading || usdQ.isLoading;
  const notice =
    view.fxMissing || c.fxMissing ? t("namu.donutNeedsFx") : undefined;
  const result =
    failed || (!loading && (notice != null || c.items.length === 0));
  return (
    <Band result={result}>
      {partial && (
        <PriceStaleCallout
          retrying={krwQ.isFetching || usdQ.isFetching}
          onRetry={() => {
            if (krwQ.isError) void krwQ.refetch();
            if (usdQ.isError) void usdQ.refetch();
          }}
          className="pb-x2"
        />
      )}
      <CompositionBody
        page
        data={{ items: c.items, notice }}
        loading={loading}
        failed={failed}
        onRetry={() => {
          void krwQ.refetch();
          void usdQ.refetch();
        }}
      />
    </Band>
  );
}
