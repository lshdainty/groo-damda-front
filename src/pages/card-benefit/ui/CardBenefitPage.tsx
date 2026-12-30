import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Search, SearchX } from "lucide-react";
import {
  loadFailed,
  retryingFailure,
  useInfiniteListEnd,
  type RetryableQuery,
} from "@/shared/api";
import { Card } from "@/shared/ds/card";
import { Checkbox } from "@/shared/ds/checkbox";
import { useDsText } from "@/shared/ds/i18n";
import { InfiniteListEnd } from "@/shared/ds/infinite-list";
import { Input } from "@/shared/ds/input";
import { List, ListHeader } from "@/shared/ds/list";
import { useWideSurface } from "@/shared/ds/overlay";
import { Pagination } from "@/shared/ds/pagination";
import { ResultSection } from "@/shared/ds/result-section";
import { ScrollFog } from "@/shared/ds/scroll-fog";
import { LoadingRegion, Skeleton } from "@/shared/ds/skeleton";
import {
  TopNavigation,
  TopNavigationBackButton,
  TopNavigationTitle,
} from "@/shared/ds/top-navigation";
import { PageHead } from "@/shared/ui/groo/page-head";
import {
  useCardCatalogs,
  useInfiniteCardCatalogs,
} from "@/features/card-catalog";
import type { CardType } from "@/entities/card";
import {
  DESKTOP_PAGE_SIZE,
  PHONE_PAGE_SIZE,
  formatKRW,
  type BenefitFilterKey,
  type TypeFilterKey,
} from "../model/card-format";
import { CardBenefitDetailDialog } from "./CardBenefitDetailDialog";
import { CardDetailContent, DetailSkeleton } from "./CardDetailContent";
import { CardFilterBar } from "./CardFilterBar";
import { CardRow } from "./CardRow";

type OutletCtx = { onAddTx: () => void; mobile: boolean };

/**
 * 카드 혜택 (I-20 E 30 ~ 37) — 신규 API 없이 useCardCatalogs(params) 만 쓴다.
 *  - 폰(768 미만): 상단 바 + 흰 면 하나 — 밑줄 검색칸 → 거르기 칩 → "총 n장" + 단종 포함 → 카드 줄 → 끝없이 불러오기. 줄을 누르면 조회 시트.
 *  - 768 ~ 1279: 가운데 720 한 칸 — 제목 줄 · 조절 줄 · 개수 줄 · 목록 카드 + 쪽 넘김(`?page=N`). 줄을 누르면 시트.
 *  - 1280 이상: 가운데 1040 — 목록 카드 | 오른쪽 상세 패널 400. 처음 고른 카드는 그 쪽의 첫 줄.
 * 요청 실패는 전역 서버 원문 토스트 없이(silent) 그 자리 Result Section 으로 알린다.
 */

function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

/**
 * 불러오는 동안의 줄 — 카드 그림 56 · 세 줄. 화면 전체를 대신해 기다리는 첫 영역이라 5초 오래 걸림 글을 화면에 둔다
 * (skeleton.md 시간표 — 앱 card_benefits_screen 의 목록 영역과 같다). 실패(10초 요청 제한 포함)는 부르는 쪽이 그 자리에 그린다
 */
function RowsSkeleton({ count }: { count: number }) {
  return (
    <LoadingRegion
      pending
      showSlowText
      noteClassName="px-global-gutter"
      fallback={Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-start gap-x4 px-global-gutter py-x3">
          <Skeleton className="aspect-[1.586] w-[56px] shrink-0" radius="6" />
          <div className="flex min-w-0 flex-1 flex-col gap-x0_5">
            <Skeleton text="t5" className="w-3/4" />
            <Skeleton text="t3" className="w-1/2" />
            <Skeleton text="t3" className="w-2/5" />
          </div>
        </div>
      ))}
    />
  );
}

export const CardBenefitPage = () => {
  const { t } = useTranslation("card");
  // 카드 목록의 이름은 화면 제목(폰 상단 바 · 768 이상 머리) — 같은 글을 aria-label 로 두 번 두지 않는다(list.md ARIA)
  const titleId = useId();
  const countId = useId();
  const dsT = useDsText();
  const { mobile } = useOutletContext<OutletCtx>();
  const wide = useWideSurface();
  const listRef = useRef<HTMLDivElement | null>(null);
  const [params, setParams] = useSearchParams();

  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilterKey>("all");
  const [benefitKey, setBenefitKey] = useState<BenefitFilterKey>("all");
  const [includeDiscontinued, setIncludeDiscontinued] = useState(false);
  // 1280 미만 조회 시트 · 1280 이상 패널이 보여 주는 카드
  const [sheetId, setSheetId] = useState<number | null>(null);
  const [pickedId, setPickedId] = useState<number | null>(null);

  // 쪽은 주소에 — ?page=N(1부터). 검색 · 조건을 바꾸면 1쪽(주소에서 page 를 지운다)
  const rawPage = Number(params.get("page"));
  const page =
    Number.isInteger(rawPage) && rawPage >= 1 ? Math.min(rawPage, 100000) : 1;
  const resetPage = () => {
    if (!params.has("page")) return;
    const next = new URLSearchParams(params);
    next.delete("page");
    setParams(next, { replace: true });
  };
  const goPage = (n: number) => {
    const next = new URLSearchParams(params);
    if (n <= 1) next.delete("page");
    else next.set("page", String(n));
    setParams(next);
  };

  const debouncedQuery = useDebounced(query.trim(), 300);
  const baseParams = {
    keyword: debouncedQuery || undefined,
    cardType: typeFilter === "all" ? undefined : (typeFilter as CardType),
    benefitType: benefitKey === "all" ? undefined : benefitKey,
    includeDiscontinued,
  };

  // 폰: 끝없이 불러오기 / 768 이상: 쪽 넘김 — 쓰는 쪽 질의만 켠다
  const pageQ = useCardCatalogs(
    { ...baseParams, page: page - 1, size: DESKTOP_PAGE_SIZE },
    { enabled: !mobile, silent: true },
  );
  const infQ = useInfiniteCardCatalogs(
    { ...baseParams, size: PHONE_PAGE_SIZE },
    { enabled: mobile, silent: true },
  );
  // 목록 끝 — 다음 쪽 실패 · 연결 없음 · 다시 받는 중 · 망 복귀 뒤 저절로 다시 받기(groo-design#342)
  const listEnd = useInfiniteListEnd(infQ);

  const cards = mobile
    ? (infQ.data?.pages.flatMap((p) => p.content) ?? [])
    : (pageQ.data?.content ?? []);
  const total = mobile
    ? (infQ.data?.pages[0]?.meta.totalElements ?? cards.length)
    : (pageQ.data?.meta.totalElements ?? cards.length);
  const isLoading = mobile ? infQ.isLoading : pageQ.isLoading;
  // 실패 자리 — 다시 받는 동안(누름 · 망 복귀)도 실패 그대로 + 버튼 로딩(shared/api/query-state.ts). 쪽 넘김 질의는 다시 받는 동안
  // 앞 조건의 값(placeholder)이 비칠 수 있다 — 그 값은 받은 값이 아니므로 실패 판정에서 뺀다
  const listQ: RetryableQuery = mobile
    ? infQ
    : {
        data: pageQ.isPlaceholderData ? undefined : pageQ.data,
        isError: pageQ.isError,
        isFetching: pageQ.isFetching,
        isFetchedAfterMount: pageQ.isFetchedAfterMount,
        refetch: pageQ.refetch,
      };
  const failed = loadFailed(listQ);
  // 조건 · 쪽을 바꾼 직후(앞 값이 비치는 placeholder)에는 앞 조건의 줄 · 개수 · 패널을 보이지 않는다 — 틀린 정보(이 화면에서만, 공용 질의는 그대로).
  // 실패 뒤 다시 받는 동안은 받는 중이 아니다 — 값 없는 질의는 다시 받는 동안 isLoading 이 다시 켜져, 1280 이상에서 패널 스켈레톤이 서고
  // 실패 카드가 두 칸 격자로 좁아졌다(QA 12-25 W2 F2). 실패 그대로 + 버튼 로딩이다
  const waiting =
    !failed && (isLoading || (!mobile && pageQ.isPlaceholderData));
  const totalPages = pageQ.data?.meta.totalPages ?? 1;

  // 주소의 쪽이 전체 쪽 수를 넘으면(저장한 주소 · 조건이 줄어든 뒤 뒤로 가기) 마지막 쪽으로 옮긴다 — 주소를 바꿔 쓴다(replace)
  const outOfRange =
    !mobile &&
    !!pageQ.data &&
    !pageQ.isPlaceholderData &&
    totalPages > 0 &&
    page > totalPages;
  useEffect(() => {
    if (!outOfRange) return;
    const next = new URLSearchParams(params);
    if (totalPages <= 1) next.delete("page");
    else next.set("page", String(totalPages));
    setParams(next, { replace: true });
  }, [outOfRange, totalPages, params, setParams]);

  // 1280 으로 넓어지면 열린 시트는 닫히고 그 카드가 패널에 고른 채 보인다(상태는 여기)
  if (wide && sheetId != null) {
    setPickedId(sheetId);
    setSheetId(null);
  }
  // 패널의 카드 — 지금 쪽에 없으면(쪽을 넘김 · 조건이 바뀜) 그 쪽의 첫 줄
  const panelId =
    cards.find((c) => c.rowId === pickedId)?.rowId ?? cards[0]?.rowId ?? null;
  const openCard = (rowId: number) => {
    if (wide) setPickedId(rowId);
    else setSheetId(rowId);
  };

  const search = (
    <Input
      variant="underline"
      size="responsive"
      value={query}
      onChange={(e) => {
        setQuery(e.target.value);
        resetPage();
      }}
      placeholder={t("benefit.searchPlaceholder")}
      aria-label={t("benefit.searchPlaceholder")}
      prefixIcon={<Search />}
      clearable
      autoComplete="off"
      enterKeyHint="search"
      rootClassName={mobile ? undefined : "min-w-0 max-w-[420px] flex-1"}
    />
  );
  const filters = (
    <CardFilterBar
      type={typeFilter}
      benefit={benefitKey}
      onType={(v) => {
        setTypeFilter(v);
        resetPage();
      }}
      onBenefit={(v) => {
        setBenefitKey(v);
        resetPage();
      }}
      wide={wide}
    />
  );
  const countRow = (
    <ListHeader
      as="div"
      variant="mediumWeak"
      className={mobile ? undefined : "px-0"}
    >
      <h2 id={countId} className="tabular-nums" aria-live="polite">
        {waiting || failed
          ? ""
          : t("benefit.resultCount", {
              count: total,
              countText: formatKRW(total),
            })}
      </h2>
      <Checkbox
        size="large"
        checked={includeDiscontinued}
        onCheckedChange={(v) => {
          setIncludeDiscontinued(v === true);
          resetPage();
        }}
        label={t("benefit.includeDiscontinued")}
      />
    </ListHeader>
  );

  let body: ReactNode;
  if (failed) {
    body = (
      <ResultSection
        size={mobile ? "large" : "medium"}
        kind="failure"
        titleId={countId}
        title={t("benefit.listFailTitle")}
        description={t("benefit.failDesc")}
        primaryAction={{
          label: dsT("common.retry"),
          onClick: () => void listQ.refetch(),
          loading: retryingFailure(listQ),
        }}
      />
    );
  } else if (waiting || outOfRange) {
    body = <RowsSkeleton count={6} />;
  } else if (cards.length === 0) {
    body = (
      <ResultSection
        size={mobile ? "large" : "medium"}
        icon={<SearchX />}
        title={t("benefit.emptyTitle")}
        description={t("benefit.emptyDesc")}
      />
    );
  } else {
    body = (
      <>
        <List aria-labelledby={titleId}>
          {cards.map((c) => (
            <CardRow
              key={c.rowId}
              card={c}
              picked={wide && !mobile && c.rowId === panelId}
              onClick={() => openCard(c.rowId)}
            />
          ))}
        </List>
        {mobile && (
          <InfiniteListEnd
            {...listEnd}
            endText={t("benefit.endText")}
            className={
              !infQ.hasNextPage && (infQ.data?.pages.length ?? 0) < 2
                ? "hidden"
                : undefined
            }
          />
        )}
      </>
    );
  }

  const sheet = !wide && sheetId != null && (
    <CardBenefitDetailDialog rowId={sheetId} onClose={() => setSheetId(null)} />
  );

  // 폭으로 갈리는 건 몸통뿐이다 — 조회 시트는 두 return 모두 바깥 Fragment 의 둘째 자리에 둔다(몸통은 첫째 한 덩어리).
  // 두 return 에 따로 두면 폭이 768 을 넘나들 때 시트가 다시 붙으며 상세를 처음부터 다시 불러온다(I-wrap-b1 ε 9)
  // ── 폰 — 흰 면 하나 ──────────────────────────────────────────────────────
  if (mobile) {
    return (
      <>
        <>
          <TopNavigation type="standard">
            <TopNavigationBackButton fallbackHref="/desk/more" />
            <TopNavigationTitle id={titleId}>
              {t("benefit.headerTitle")}
            </TopNavigationTitle>
          </TopNavigation>
          {/* 세로 flex — 결과(실패 · 비어 있음)가 남은 자리의 가운데에 선다(groo-design result-section.md "놓인 자리의 가운데") */}
          <div className="flex flex-1 flex-col bg-bg-layer-default pb-screen-bottom">
            <div className="px-global-gutter pt-x2">{search}</div>
            <div className="px-global-gutter pt-x3">{filters}</div>
            {countRow}
            {body}
          </div>
        </>
        {sheet}
      </>
    );
  }

  // ── 768 이상 — 제목 줄 · 조절 줄 · 개수 줄 · 목록 카드 (1280 이상은 오른쪽에 패널) ──
  const listCard = (
    <div ref={listRef}>
      <Card body="list" data-slot="card-benefit-list">
        {body}
      </Card>
      {!failed && !waiting && totalPages > 1 && (
        <Pagination
          aria-label={t("benefit.pageNav")}
          totalPages={totalPages}
          page={page}
          getHref={(n) => (n <= 1 ? "?" : `?page=${n}`)}
          onPageChange={goPage}
          scrollTarget={listRef}
          disabled={pageQ.isFetching}
        />
      )}
    </div>
  );
  return (
    <>
      <div
        data-slot="card-benefit-desktop"
        className="px-[var(--layout-margin)] pb-screen-bottom pt-nav-to-title"
      >
        <div className="mx-auto w-full max-w-[var(--layout-max-low)] lg:max-w-[var(--layout-max-medium)]">
          <PageHead
            title={t("benefit.headerTitle")}
            titleId={titleId}
            description={t("benefit.headerSub")}
            style={{ marginBottom: "var(--spacing-x6)" }}
          />
          <div className="flex flex-wrap items-center gap-x4 pb-x2">
            {search}
            {filters}
          </div>
          {countRow}
          {wide ? (
            <div
              className={
                panelId != null || waiting
                  ? "grid grid-cols-[minmax(0,1fr)_400px] items-start gap-x6"
                  : undefined
              }
            >
              {listCard}
              {(panelId != null || waiting) && (
                <aside
                  aria-label={t("benefit.detailTitle")}
                  className="sticky top-x5"
                >
                  <Card className="p-0">
                    {/* 스크롤바는 숨긴다 — 혜택을 펼쳐 내용이 길어질 때 스크롤바(약 14)가 생겨 본문이 왼쪽으로 밀리지 않게(흐림이 넘침을 알린다) */}
                    <ScrollFog
                      key={panelId}
                      className="px-x6 max-h-[calc(100dvh-var(--spacing-x14)-var(--spacing-x10))] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                    >
                      {panelId != null && !waiting ? (
                        <CardDetailContent rowId={panelId} />
                      ) : (
                        <DetailSkeleton />
                      )}
                    </ScrollFog>
                  </Card>
                </aside>
              )}
            </div>
          ) : (
            listCard
          )}
        </div>
      </div>
      {sheet}
    </>
  );
};
