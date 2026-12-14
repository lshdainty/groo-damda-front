import { useTranslation } from "react-i18next";
import {
  Navigate,
  useNavigate,
  useOutletContext,
  useParams,
} from "react-router-dom";
import { Plug } from "lucide-react";
import { cn } from "@/shared/lib/cn";
import { PageBanner } from "@/shared/ds/page-banner";
import { ResultSection } from "@/shared/ds/result-section";
import { Tabs, TabsList, TabsTrigger } from "@/shared/ds/tabs";
import {
  TopNavigation,
  TopNavigationBackButton,
  TopNavigationTitle,
} from "@/shared/ds/top-navigation";
import { useMyFeatures } from "@/features/subscription/model/useSubscription";
import {
  brokerFromSlug,
  brokerPath,
  defaultBroker,
  isKnownBroker,
  useBrokerLabel,
} from "@/features/stock/lib/broker";
import { StocksView } from "./StocksView";
import { StockDetailView } from "./detail/StockDetailView";
import { PortfolioMobile } from "./detail/PortfolioMobile";

interface OutletCtx {
  mobile: boolean;
}

/**
 * 증권 화면 셸 — 연결 게이트를 소유하고 본문만 갈아 끼운다.
 *
 * **증권사는 경로가 고른다**(`/desk/stocks/toss` · `/desk/stocks/namu`). 예전엔 페이지 안
 * 탭이 상태로 들고 있었는데, 그러면 사이드바가 "지금 어느 증권사를 보는 중" 을 알 수 없고
 * 링크·북마크·뒤로가기가 증권사를 기억하지 못한다. 선택을 URL 하나로 올려 두면 사이드바
 * 하위 메뉴·탭·직접 입력이 전부 같은 것을 가리킨다.
 *
 * 부모 경로 `/desk/stocks` 는 **남겨 둔다** — 모바일 전체 메뉴·기존 북마크가 여길 가리키고
 * 모바일 풀스크린 판정(`AppLayout` FULLSCREEN_PATHS)도 이 접두사를 본다. 들어오면 기본
 * 증권사로 넘긴다.
 *
 * **탭 하나 = 그 증권사 한 벌.** 두 증권사가 같은 컴포넌트로 같은 모양(`/v1/securities/**`)을 받고
 * 증권사는 `broker` 로 가른다 — 호가 · 체결 · 상하한가 · 투자 유의 · 기본 정보 · 장 상태 · 오늘 시세 ·
 * 투자자별 매매동향 · 주문 가능 금액(I-13b). 증권사에만 있는 것(토스 지수 · 순위)은 그 증권사 고유 경로가 그리고,
 * 값이 없는 줄은 그리지 않으며, 다른 증권사를 권하는 글 · 빈 자리를 두지 않는다. 합계는 증권사끼리 합치지 않는다.
 *
 * 가계부 자산은 반대다 — 필요한 게 시세뿐이라 사용자가 고른 기본 소스 하나로 통합돼 있다.
 */
export function StocksPage({
  view = "list",
}: {
  /** list = 증권사 목록 · detail = 종목 상세 페이지 · portfolio = 포트폴리오 구성 페이지(I-13 17) */
  view?: "list" | "detail" | "portfolio";
}) {
  const { t } = useTranslation("stocks");
  const { mobile } = useOutletContext<OutletCtx>();
  const navigate = useNavigate();
  const { broker: brokerSlug, symbol } = useParams();
  const { data: features, isLoading } = useMyFeatures();
  const brokerLabelOf = useBrokerLabel();

  const connected = features?.connectedBrokers ?? [];

  // 아직 모른다 — 여기서 리다이렉트하면 기본 증권사가 정해지기 전에 URL 이 굳는다.
  // (SecuritiesGate 가 같은 쿼리를 먼저 기다리므로 보통 여기 오면 이미 결정돼 있다.)
  if (isLoading) return null;

  // 개인키 미연결 시 전 화면 연결 유도 (mock 노출 금지).
  // 증권사 API 는 시세 포함 모든 조회가 개인키 토큰을 요구하므로, 어느 증권사든 하나는 연결돼야 한다.
  if (connected.length === 0) return <ConnectGate mobile={mobile} />;

  const requested = brokerFromSlug(brokerSlug);

  // 부모 경로이거나, 끊긴/모르는 증권사를 가리키는 링크 → 기본 소스 → 첫 연결 순으로 되돌린다.
  // (`defaultBroker` 는 connected 안에서만 고르므로 이 리다이렉트는 한 번에 끝난다.)
  if (!requested || !connected.includes(requested)) {
    const fallback = defaultBroker(connected, features?.primaryBroker);
    return <Navigate to={fallback ? brokerPath(fallback) : "/desk"} replace />;
  }

  // **모바일엔 사이드바가 없다** — 탭을 지우면 증권사를 바꿀 길이 사라진다. 그래서 데스크톱만
  // 탭을 접고(사이드바 하위 메뉴가 그 일을 한다) 모바일은 그대로 둔다. 다만 상태가 아니라
  // 경로를 바꾼다 — 선택이 사는 곳이 한 군데여야 뒤로가기가 말이 된다.
  // 증권사 고르기 = ds Tabs 1차 Line · Fill · medium 44 — 상단 바 바로 아래 화면 폭(I-13 6). 연결이 하나면 줄이 없다.
  const header =
    mobile && connected.length > 1 && view === "list" ? (
      <Tabs
        value={requested}
        onValueChange={(b) => navigate(brokerPath(b), { replace: true })}
      >
        <TabsList layout="fill" size="medium" aria-label={t("broker.tabsAria")}>
          {connected.map((b) => (
            <TabsTrigger key={b} value={b}>
              {brokerLabelOf(b)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    ) : undefined;

  // 포트폴리오 구성은 폰의 페이지다 — 768 이상은 같은 내용이 목록 화면의 카드로 있다(목록 화면으로 돌려보낸다)
  if (view === "portfolio" && !mobile)
    return <Navigate to={brokerPath(requested)} replace />;
  if (view === "portfolio" && isKnownBroker(requested))
    return <PortfolioMobile broker={requested} />;
  // 상세 주소: 폭이 모양을 정한다 — 폰은 상단 바 + 띠, 768 이상은 "‹ 증권" + 카드(같은 주소 · 같은 데이터, 13-2)
  if (view === "detail" && symbol) {
    if (isKnownBroker(requested))
      return (
        <StockDetailView
          broker={requested}
          symbol={symbol}
          layout={mobile ? "phone" : "desk"}
        />
      );
  }

  // 모르는 증권사 코드는 서버가 앞서 나갔다는 뜻이다 — 빈 화면 대신 안내를 띄운다.
  if (isKnownBroker(requested))
    return (
      <StocksView
        broker={requested}
        header={header}
        layout={mobile ? "phone" : "desk"}
      />
    );
  return <UnsupportedBroker mobile={mobile} header={header} />;
}

/**
 * 모르는(서버가 앞서 나간) 증권사 — Page Banner 가 그 화면 맨 위에 서고 본문은 비어 있다(Q4 결정 10-23: 새 표면을 만들지 않는다).
 * 연결이 끊긴 증권사도 같은 자리의 배너다 — 그 증권사 화면 맨 위(끊김 판정은 서버 응답을 확인한 뒤 붙인다).
 */
function UnsupportedBroker({
  mobile,
  header,
}: {
  mobile: boolean;
  header?: React.ReactNode;
}) {
  const { t } = useTranslation("stocks");
  const body = (
    <>
      {header}
      <PageBanner tone="warning">{t("broker.unsupported")}</PageBanner>
    </>
  );
  return mobile ? (
    <>
      <TopNavigation type="standard">
        <TopNavigationBackButton fallbackHref="/desk/more" />
        <TopNavigationTitle>{t("nav.title")}</TopNavigationTitle>
      </TopNavigation>
      {body}
    </>
  ) : (
    body
  );
}

/**
 * 연결된 증권사가 없다 — Result Section empty "처음"(Q4 결정 10-23). 증권 연결은 설정의 계정 절에 있다
 * (SecuritiesGate 와 같은 자리) — 절 없이 보내면 첫 절(카테고리 관리)이 열렸다(QA 30 16).
 */
function ConnectGate({ mobile }: { mobile: boolean }) {
  const { t } = useTranslation("stocks");
  const navigate = useNavigate();
  // 흰 면 위에 둔다 — 회색 바닥 위의 neutralWeak 단추는 채움이 사라져 글만 남는다(button.md "놓는 바탕").
  // 세로는 가운데(result-section.yaml root.alignItems — "놓인 자리의 가로 · 세로 가운데 · 남는 높이를 채운다").
  const gate = (
    <div
      data-slot="connect-gate"
      className={cn(
        "flex flex-col justify-center bg-bg-layer-default",
        // 남는 높이를 채운다 — 폰은 상단 바(56) 아래 화면 끝까지, 넓은 화면은 카드 높이
        mobile ? "min-h-[calc(100dvh-3.5rem)]" : "min-h-[70dvh] rounded-[16px]",
      )}
    >
      <ResultSection
        kind="empty"
        icon={<Plug aria-hidden />}
        title={t("connect.firstTitle")}
        description={t("connect.firstDesc")}
        primaryAction={{
          label: t("connect.firstAction"),
          onClick: () => navigate("/desk/settings?section=account"),
        }}
        className="px-x6 py-x6"
      />
    </div>
  );
  return mobile ? (
    <>
      <TopNavigation type="standard">
        <TopNavigationBackButton fallbackHref="/desk/more" />
        <TopNavigationTitle>{t("nav.title")}</TopNavigationTitle>
      </TopNavigation>
      {gate}
    </>
  ) : (
    gate
  );
}
