import { loadFailed, retryingFailure } from "@/shared/api";
import { Plus } from "lucide-react";
import { Button } from "@/shared/ds/button";
import {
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
import { useStockSearch } from "@/features/stock/model/useStockMaster";
import { exchangeName } from "@/features/stock/lib/market-name";
import { useTranslation } from "react-i18next";
import { pickHoldingName, type HoldingType } from "@/entities/asset";
import { nextHoldingKey } from "./form-lib";
import { PICK_LIST, PickResults, PickerSurface } from "./PickerField";
import type { AssetForm } from "./use-asset-form";
import { joinMeta } from "@/shared/ds/i18n";

const MANUAL = "__manual__";

/**
 * 종목 추가(I-17 20) — Button "종목 추가" → 종목 검색 시트(1280 이상 팝오버). 서버 검색은 마지막 입력 뒤 300ms 에 한 번.
 * 줄은 "고르면 그 종목을 더한다"(이미 담은 연동 종목은 목록에서 뺀다), 검색어가 있으면 맨 아래 "직접 추가 — 평가액 입력".
 * 시세 게이트가 꺼져 있으면(비구독 · 토스 미연결) 연동해도 평가액을 못 구하므로 검색 결과도 직접 입력 줄로 더한다(사용자 결정).
 * 그 수동 줄도 고른 종목의 코드(`marketCode` · `tossSymbol`)와 마스터 이름을 들고 간다(2026-12-03 결정 D) — 유형은 늘 STOCK 이다
 * (금만 든 자산에서 골라도 금이 아니다, QA D8). 구독 뒤 같은 종목을 고르면 그 옆에 연동 줄이 서고, 저장하면 서버가 한 줄로 합친다(승격).
 */
export function StockAddButton({ f }: { f: AssetForm }) {
  const { t, i18n, holdings, setHoldings, liveEnabled, manualHoldingType } = f;
  // 이미 담은 종목은 목록에서 뺀다 — 연동 줄은 늘, 코드 든 수동 줄은 같은 수동 줄이 또 생길 때(시세 게이트 밖)만.
  // 게이트 안에서는 수동 줄의 종목을 골라 연동 줄을 세울 수 있어야 한다(승격)
  const heldSymbols = holdings
    .filter((h) => !!h.tossSymbol && (h.linked || !liveEnabled))
    .map((h) => h.tossSymbol as string);
  return (
    <PickerSurface
      surfaceTitle={t("holdings.addStockTitle")}
      trigger={({ open, show }) => (
        <Button
          type="button"
          variant="neutralOutline"
          size="small"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={show}
        >
          <Plus aria-hidden />
          {t("holdings.addStock")}
        </Button>
      )}
    >
      {({ close }) => (
        <StockSearchList
          t={t}
          language={i18n.language}
          linkedSymbols={heldSymbols}
          onAddFound={(s) => {
            setHoldings((prev) => [
              ...prev,
              liveEnabled
                ? {
                    key: nextHoldingKey(),
                    holdingType: "STOCK" as HoldingType,
                    linked: true,
                    // 검색 결과가 시장을 알고 있다 — 여기서 안 담으면 서버는 심볼로 되짚어야 하고, 여러 시장에 걸리면 확정하지 못한다.
                    marketCode: s.marketCode,
                    tossSymbol: s.symbol,
                    quantity: "1",
                    nameKr: s.nameKr,
                    nameEn: s.nameEn ?? undefined,
                  }
                : {
                    key: nextHoldingKey(),
                    // 검색으로 고른 줄은 주식이다 — 기관 · 이미 든 보유로 정하는 유형(manualHoldingType)을 따르지 않는다(QA D8)
                    holdingType: "STOCK" as HoldingType,
                    linked: false,
                    marketCode: s.marketCode,
                    tossSymbol: s.symbol,
                    // 항목명(매매 짝 키)은 보이던 이름(화면 언어로 고른 이름) 그대로 — 표시는 마스터 이름을 언어에 맞춰 고른다
                    holdingName: pickHoldingName(s, i18n.language).name,
                    nameKr: s.nameKr,
                    nameEn: s.nameEn ?? undefined,
                    holdingValue: 0,
                  },
            ]);
            close();
          }}
          onAddManual={(name) => {
            setHoldings((prev) => [
              ...prev,
              {
                key: nextHoldingKey(),
                holdingType: manualHoldingType,
                linked: false,
                holdingName: name,
                holdingValue: 0,
              },
            ]);
            close();
          }}
        />
      )}
    </PickerSurface>
  );
}

function StockSearchList({
  t,
  language,
  linkedSymbols,
  onAddFound,
  onAddManual,
}: {
  t: AssetForm["t"];
  /** 종목 이름을 고를 화면 언어 */
  language: string;
  /** 목록에서 뺄 종목 코드 — 이미 담은 종목 */
  linkedSymbols: string[];
  onAddFound: (s: {
    symbol: string;
    marketCode: string;
    nameKr: string;
    nameEn: string | null;
  }) => void;
  onAddManual: (name: string) => void;
}) {
  // 결과 줄의 시장 이름(나스닥 · 코스피 …)은 stocks 표 — 코드를 화면에 쓰지 않는다
  const { t: ts } = useTranslation("stocks");
  const search = useServerSearch();
  const searchQ = useStockSearch(search.keyword);
  // 받는 동안은 이전 결과를 1초까지 두고, 그 뒤와 처음은 줄 스켈레톤(처음 0 ~ 1초 빈 자리) — 0건 안내는 실제로 0건일 때만
  // (use-server-search.ts)
  const { items, status, phase } = useServerSearchResults(
    search,
    {
      data: searchQ.data,
      fetching: searchQ.isFetching,
      previous: searchQ.isPlaceholderData,
      // 처음 받기 실패만 — 받아 둔 결과가 있으면 그대로 둔다
      failed: loadFailed(searchQ),
    },
    // 이미 담은 종목은 뺀 뒤에 0건인지 본다
    { filter: (s) => !linkedSymbols.includes(s.symbol) },
  );
  const results = items.slice(0, 6);
  const query = search.query.trim();
  return (
    <SearchableList
      selectionMark="off"
      onValueChange={(v) => {
        if (v === MANUAL) return onAddManual(query);
        const s = results.find((r) => `${r.marketCode}:${r.symbol}` === v);
        if (s) onAddFound(s);
      }}
      {...search.listProps}
      className={PICK_LIST}
    >
      <SearchableListInput placeholder={t("holdings.searchPlaceholder")} />
      {query === "" ? null : (
        // 흐림은 결과(이전 결과 · 줄 스켈레톤 포함)에만 — 0건 · 실패의 안내와 직접 추가 줄은 흐리지 않는다
        <PickResults fog={status === "results" || status === "loading"}>
          {status === "error" ? (
            // 실패는 0건과 따로 — "결과가 없어요" 로 보이지 않는다(searchable-list.md)
            <SearchableListError
              retrying={retryingFailure(searchQ)}
              onRetry={() => void searchQ.refetch()}
            />
          ) : status === "loading" ? (
            <SearchableListSkeleton phase={phase} />
          ) : (
            status === "empty" && <SearchableListEmpty />
          )}
          {/* 직접 추가 줄은 늘 맨 아래(I-17 20) — 처음 받는 중에는 아직 그리지 않는다 */}
          {status !== "loading" && (
            <SearchableListResults aria-label={t("holdings.sectionTitle")}>
              {status === "results" &&
                results.map((s) => (
                  <SearchableListItem
                    key={`${s.marketCode}:${s.symbol}`}
                    value={`${s.marketCode}:${s.symbol}`}
                    title={pickHoldingName(s, language).name}
                    detail={joinMeta([s.symbol, exchangeName(ts, s)])}
                  />
                ))}
              <SearchableListItem
                value={MANUAL}
                prefix={<Plus className="size-[20px]" />}
                title={t("holdings.addManual", { name: query })}
              />
            </SearchableListResults>
          )}
        </PickResults>
      )}
    </SearchableList>
  );
}
