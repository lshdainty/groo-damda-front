import { loadFailed, retryingFailure } from "@/shared/api";
import {
  forwardRef,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { pickHoldingName } from "@/entities/asset";
import { cn } from "@/shared/lib/cn";
import { Search } from "lucide-react";
import { BottomSheet, BottomSheetContent } from "@/shared/ds/bottom-sheet";
import { useInputButtonSurface } from "@/shared/ds/input-button";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ds/popover";
import { ScrollFog } from "@/shared/ds/scroll-fog";
import {
  focusSearchableList,
  SearchableList,
  SearchableListEmpty,
  SearchableListError,
  SearchableListInput,
  SearchableListItem,
  SearchableListResults,
  SearchableListSkeleton,
  useServerSearch,
  useServerSearchResults,
} from "@/shared/ds/searchable-list";
import type { StockMasterItem } from "../../api/stockApi";
import { useStockSearch } from "../../model/useStockMaster";
import { exchangeName } from "../../lib/market-name";
import { joinMeta } from "@/shared/ds/i18n";

/*
 * 종목 찾기(I-13 10 · 24) — 입구는 밑줄형 검색칸 모양의 단추, 누르면 1280 미만 Bottom Sheet · 이상 Popover 의 Searchable List.
 * 결과 줄은 종목 이름 + "{코드} · {시장} · {유형}", 앞 타일도 오른쪽 라디오도 없다(고르면 상세로 가는 찾기 — selectionMark off).
 * 서버 검색은 마지막 입력 뒤 300ms 에 한 번(ds 가 기다린다). 고르면 표면을 닫고 `onPick` 이 상세 주소로 보낸다.
 */

/**
 * 입구 — Searchable List 칸 모양의 단추(밑줄형 large 40 · 앞 돋보기 24 · 글 t6).
 * 단추 자신이 Popover 트리거가 된다(`PopoverTrigger asChild`) — 감싼 div 가 트리거면 닫을 때 초점을 돌려줄 곳이 없다(검수 M8).
 * 그래서 ref 와 button 속성(aria-expanded · onClick …)을 그대로 받아 단추에 건다.
 */
const SearchEntryButton = forwardRef<
  HTMLButtonElement,
  ComponentPropsWithoutRef<"button"> & {
    /** 카드 머리(13-2 30) — 입구 폭은 둘러싼 상자가 정하고, 1280 이상은 medium 34 · 글 t5 · 돋보기 20 */
    compact?: boolean;
  }
>(({ compact, className, ...props }, ref) => {
  const { t } = useTranslation("stocks");
  return (
    <button
      ref={ref}
      type="button"
      aria-haspopup="dialog"
      aria-label={t("search.label")}
      {...props}
      // 보이는 높이 40(밑줄 입력 large — input.md 가 받아들인 값)은 그대로, 누르는 영역만 ::before 로 44 까지 넓힌다.
      // 아래는 바로 밑 칩 탭이 맞닿아 있어 위쪽으로만 넓힌다(밑줄 아래 칸이 없다)
      // 트리거가 넘기는 data-slot(popover-trigger)에 덮이지 않게 펼친 뒤에 둔다 — 폭과 상관없이 같은 이름
      data-slot="stock-search-entry"
      className={cn(
        compact
          ? "relative flex min-h-[40px] w-full cursor-pointer items-center gap-x2_5 py-x2 text-t6 text-fg-placeholder shadow-[inset_0_-1px_0_0_var(--color-stroke-neutral-weak)] before:absolute before:bottom-0 before:left-0 before:h-full before:min-h-[44px] before:w-full before:content-[''] lg:min-h-[34px] lg:gap-x2 lg:py-x1_5 lg:text-t5"
          : "relative flex min-h-[40px] w-full cursor-pointer items-center gap-x2_5 py-x2 text-t6 text-fg-placeholder shadow-[inset_0_-1px_0_0_var(--color-stroke-neutral-weak)] before:absolute before:bottom-0 before:left-0 before:h-full before:min-h-[44px] before:w-full before:content-['']",
        className,
      )}
    >
      <Search
        aria-hidden
        className={
          compact
            ? "size-[24px] shrink-0 lg:size-[20px]"
            : "size-[24px] shrink-0"
        }
      />
      <span className="min-w-0 truncate text-start">
        {t("search.placeholder")}
      </span>
    </button>
  );
});
SearchEntryButton.displayName = "SearchEntryButton";

export function StockSearchEntry({
  onPick,
  className,
  compact,
}: {
  onPick: (item: StockMasterItem) => void;
  className?: string;
  /** 종목 카드 머리의 입구(13-2 30) — 팝오버는 입구 오른쪽 끝에 맞춘다 */
  compact?: boolean;
}) {
  const { t } = useTranslation("stocks");
  const surface = useInputButtonSurface();
  const entryRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const body: ReactNode = open ? (
    <SearchBody
      onPick={(item) => {
        setOpen(false);
        onPick(item);
      }}
    />
  ) : null;
  return surface === "sheet" ? (
    <BottomSheet open={open} onOpenChange={setOpen}>
      <div className={className}>
        <SearchEntryButton
          ref={entryRef}
          compact={compact}
          aria-expanded={open}
          onClick={() => setOpen(true)}
        />
      </div>
      {/* 검색 시트 — 처음부터 화면 높이의 90% 로 고정(fixedHeight), 거르는 동안 검색칸이 제자리 */}
      <BottomSheetContent
        title={t("search.label")}
        fixedHeight
        onOpenAutoFocus={focusSearchableList}
        // 닫으면 초점은 입구로(B3 3A) — 시트에는 트리거가 없어 Radix 가 돌려줄 곳을 모른다
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          entryRef.current?.focus({ preventScroll: true });
        }}
      >
        <div className="flex min-h-0 flex-1 flex-col">{body}</div>
      </BottomSheetContent>
    </BottomSheet>
  ) : (
    <Popover open={open} onOpenChange={setOpen}>
      <div className={className}>
        <PopoverTrigger asChild>
          <SearchEntryButton compact={compact} />
        </PopoverTrigger>
      </div>
      <PopoverContent
        aria-label={t("search.label")}
        align={compact ? "end" : "start"}
        // 찾기 Popover 는 최대 폭 480(I-13 24 · popover.yaml 최대) — ds 폭 prop 은 없어 className 으로 준다(최대 480 이 상한이다)
        className="w-[480px]"
        // 검색 팝오버 — 처음부터 최대 높이(600 과 남은 공간 중 작은 쪽)로 고정
        fixedHeight
        onOpenAutoFocus={focusSearchableList}
      >
        <div className="flex min-h-0 flex-1 flex-col">{body}</div>
      </PopoverContent>
    </Popover>
  );
}

function SearchBody({ onPick }: { onPick: (item: StockMasterItem) => void }) {
  const { t, i18n } = useTranslation("stocks");
  const search = useServerSearch();
  const q = useStockSearch(search.keyword, 20);
  const asked = search.query.trim().length > 0;
  // 받는 동안(치는 300ms · 검색어가 바뀌어 질의)은 이전 결과를 1초까지 두고, 그 뒤와 처음은 줄 스켈레톤(처음 0 ~ 1초 빈 자리) —
  // "결과 없음" 은 실제로 0건일 때만(검수 M2 · use-server-search.ts)
  const {
    items: results,
    status,
    phase,
  } = useServerSearchResults(search, {
    data: q.data,
    fetching: q.isFetching,
    previous: q.isPlaceholderData,
    failed: loadFailed(q),
  });
  return (
    <SearchableList
      selectionMark="off"
      {...search.listProps}
      onValueChange={(v) => {
        const hit = results.find((s) => `${s.marketCode}:${s.symbol}` === v);
        if (hit) onPick(hit);
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <SearchableListInput placeholder={t("search.placeholder")} />
      {!asked ? (
        <p className="m-0 px-x6 pt-x4 text-t4 text-fg-neutral-subtle">
          {t("search.hint")}
        </p>
      ) : (
        // 흐림은 결과(이전 결과 · 줄 스켈레톤 포함)에만 — 0건 · 실패 안내는 같은 자리에서 흐림 없이 스크롤만
        // (searchable-list.md "끝 흐림은 결과에만")
        <ScrollFog
          use="overlayBody"
          fog={status === "results" || status === "loading"}
          className="min-h-0 flex-1"
        >
          {status === "error" ? (
            <SearchableListError
              title={t("search.failTitle")}
              retrying={retryingFailure(q)}
              onRetry={() => void q.refetch()}
            />
          ) : status === "loading" ? (
            <SearchableListSkeleton phase={phase} />
          ) : status === "empty" ? (
            <SearchableListEmpty />
          ) : (
            <SearchableListResults aria-label={t("search.label")}>
              {results.map((s) => (
                <SearchableListItem
                  key={`${s.marketCode}:${s.symbol}`}
                  value={`${s.marketCode}:${s.symbol}`}
                  title={pickHoldingName(s, i18n.language).name}
                  detail={joinMeta([
                    s.symbol,
                    exchangeName(t, s),
                    t(`securityType.${s.securityType}`, {
                      defaultValue: s.securityType,
                    }),
                  ])}
                />
              ))}
            </SearchableListResults>
          )}
        </ScrollFog>
      )}
    </SearchableList>
  );
}
