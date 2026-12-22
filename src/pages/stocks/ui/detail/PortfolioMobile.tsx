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
import type { SecuritiesBroker } from "@/features/stock/api/securitiesApi";
import {
  useSecuritiesExchangeRate,
  useSecuritiesHoldings,
} from "@/features/stock/model/useSecurities";
import { CompositionBody } from "@/features/stock/ui/phone/composition";
import { composition, holdingLines } from "../../model/invest";

/** 포트폴리오 구성 페이지 — 폰(I-13 19). 상단 바 ← + "포트폴리오 구성", 띠 하나(도넛 + 범례). 비중은 원화 환산 */
export function PortfolioMobile({ broker }: { broker: SecuritiesBroker }) {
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
        <Composition broker={broker} />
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

/** 구성 — 두 증권사가 같은 보유 응답(통화별 · 원화 환산은 서버가 낸다)으로 같은 셈을 한다 */
function Composition({ broker }: { broker: SecuritiesBroker }) {
  const { t } = useTranslation("stocks");
  const holdingsQ = useSecuritiesHoldings(broker);
  const fxQ = useSecuritiesExchangeRate(broker);
  const fx = fxQ.data?.rate ?? null;
  const data = useMemo(() => {
    const c = composition(holdingLines(holdingsQ.data?.items ?? [], fx));
    return {
      items: c.items,
      notice: c.fxMissing ? t("namu.donutNeedsFx") : undefined,
    };
  }, [holdingsQ.data, fx, t]);
  const retry = () => void holdingsQ.refetch();
  const failed = isHardError(holdingsQ);
  const loading = holdingsQ.isLoading;
  const result =
    failed || (!loading && (data.notice != null || data.items.length === 0));
  return (
    <Band result={result}>
      {/* 받아 둔 보유가 있는 채 다시 받기가 실패했다 — 구성은 두고 띠 한 줄(단계 4) */}
      {isStaleError(holdingsQ) && (
        <PriceStaleCallout
          onRetry={retry}
          retrying={holdingsQ.isFetching}
          className="pb-x2"
        />
      )}
      <CompositionBody
        page
        data={data}
        loading={loading}
        failed={failed}
        query={holdingsQ}
      />
    </Band>
  );
}
