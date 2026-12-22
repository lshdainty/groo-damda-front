import { useState } from "react";
import { Plus } from "lucide-react";
import { loadFailed, retryingFailure } from "@/shared/api";
import { Button } from "@/shared/ds/button";
import {
  SearchableList,
  SearchableListEmpty,
  SearchableListError,
  SearchableListInput,
  SearchableListItem,
  SearchableListResults,
  SearchableListSkeleton,
  matchesSearch,
} from "@/shared/ds/searchable-list";
import { useGoldProducts } from "@/features/stock/model/useGoldProducts";
import type { StockMasterItem } from "@/features/stock/api/stockApi";
import { pickHoldingName } from "@/entities/asset";
import { nextHoldingKey, type EditHolding } from "./form-lib";
import { PICK_LIST, PickResults, PickerSurface } from "./PickerField";
import type { AssetForm } from "./use-asset-form";
import { joinMeta } from "@/shared/ds/i18n";

const MANUAL = "__manual__";

/**
 * 금 추가 — Button "금 추가" → 금 상품 고르기 시트(1280 이상 팝오버). 종목 추가(StockAddButton)와 같은 표면 · 줄이다.
 * 줄은 KRX 금시장 상품(금 99.99_1Kg · 미니금 99.99_100g — 종목 마스터 `KRX_GOLD`)과 맨 아래 "직접 입력".
 *
 * - 금 시세 연결(증권 구독 + 나무증권 연결)이 있으면 상품을 고르면 **연동 금 줄**이 선다 — 시세(g 당 원화) × 수량(g)으로 평가하고,
 *   저장은 `holdingType GOLD · linked · KRX_GOLD · 상품 코드 · 수량` 만 싣는다(이름 · 평가액은 서버가 마스터 · 시세로 정한다).
 * - 연결이 없으면 시세를 못 받으므로 상품을 골라도 **직접 입력 금 줄**(이름 = 고른 상품 이름, 평가액 직접)이다 — 주식 검색이 시세
 *   게이트 밖에서 직접 입력 줄을 더하는 것과 같은 규칙. 수동 금은 코드를 가질 수 없다(서버 400)라 코드는 싣지 않는다.
 * - "직접 입력" 은 지금까지의 금 추가 그대로 — 이름 · 수량 · 평가액을 모두 손으로 적는 빈 줄.
 * 이미 담은 연동 금 상품은 목록에서 뺀다(같은 상품 연동 줄이 둘 서지 않게).
 */
export function GoldAddButton({ f }: { f: AssetForm }) {
  const { t, i18n, holdings, setHoldings, goldLiveEnabled } = f;
  const heldSymbols = holdings
    .filter((h) => h.holdingType === "GOLD" && h.linked && !!h.tossSymbol)
    .map((h) => h.tossSymbol as string);
  const add = (row: Omit<EditHolding, "key">) =>
    setHoldings((prev) => [...prev, { key: nextHoldingKey(), ...row }]);
  return (
    <PickerSurface
      surfaceTitle={t("holdings.addGoldTitle")}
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
          {t("holdings.addGold")}
        </Button>
      )}
    >
      {({ close }) => (
        <GoldProductList
          t={t}
          language={i18n.language}
          heldSymbols={heldSymbols}
          onPick={(p) => {
            add(
              goldLiveEnabled
                ? {
                    holdingType: "GOLD",
                    linked: true,
                    marketCode: p.marketCode,
                    tossSymbol: p.symbol,
                    // 연동 주식 · 앱(#694)처럼 1 로 시작한다 — 빈칸이면 0 으로 저장됐다
                    quantity: "1",
                    nameKr: p.nameKr,
                    nameEn: p.nameEn ?? undefined,
                  }
                : {
                    holdingType: "GOLD",
                    linked: false,
                    // 항목명(매매 짝 키)은 보이던 이름(화면 언어로 고른 이름) 그대로
                    holdingName: pickHoldingName(p, i18n.language).name,
                    holdingValue: 0,
                  },
            );
            close();
          }}
          onManual={() => {
            add({
              holdingType: "GOLD",
              linked: false,
              holdingName: "",
              holdingValue: 0,
            });
            close();
          }}
        />
      )}
    </PickerSurface>
  );
}

function GoldProductList({
  t,
  language,
  heldSymbols,
  onPick,
  onManual,
}: {
  t: AssetForm["t"];
  /** 상품 이름을 고를 화면 언어 — 마스터의 nameKr · nameEn */
  language: string;
  /** 목록에서 뺄 상품 코드 — 이미 담은 연동 금 */
  heldSymbols: string[];
  onPick: (p: StockMasterItem) => void;
  onManual: () => void;
}) {
  const [query, setQuery] = useState("");
  const productsQ = useGoldProducts();
  const products = (productsQ.data ?? []).filter(
    (p) =>
      !heldSymbols.includes(p.symbol) &&
      matchesSearch(query, p.nameKr, p.nameEn, p.symbol),
  );
  // 처음 받기 실패만 실패로 — 받아 둔 목록이 있으면 그대로 둔다
  const failed = loadFailed(productsQ);
  // 처음 받는 중 — 실패에서 다시 받는 동안(isLoading 도 켜진다)은 아니다. 직접 입력 줄도 그대로 둔다
  const loading = productsQ.isLoading && !failed;
  const showEmpty =
    !loading && !failed && products.length === 0 && query.trim() !== "";
  return (
    <SearchableList
      selectionMark="off"
      query={query}
      onQueryChange={setQuery}
      onValueChange={(v) => {
        if (v === MANUAL) return onManual();
        const p = products.find((x) => `${x.marketCode}:${x.symbol}` === v);
        if (p) onPick(p);
      }}
      className={PICK_LIST}
    >
      <SearchableListInput placeholder={t("holdings.goldSearchPlaceholder")} />
      {/* 흐림은 결과(상품 줄)에만 — 실패 · 0건 안내와 직접 입력 줄은 흐리지 않는다 */}
      <PickResults fog={!loading && !failed && products.length > 0}>
        {failed ? (
          <SearchableListError
            retrying={retryingFailure(productsQ)}
            onRetry={() => void productsQ.refetch()}
          />
        ) : loading ? (
          <SearchableListSkeleton rows={2} />
        ) : (
          showEmpty && <SearchableListEmpty />
        )}
        {/* 직접 입력 줄은 늘 맨 아래 — 상품을 받지 못해도 금을 적을 수 있다 */}
        {!loading && (
          <SearchableListResults aria-label={t("holdings.typeGold")}>
            {!failed &&
              products.map((p) => (
                <SearchableListItem
                  key={`${p.marketCode}:${p.symbol}`}
                  value={`${p.marketCode}:${p.symbol}`}
                  title={pickHoldingName(p, language).name}
                  detail={joinMeta([p.symbol, t("holdings.goldMarket")])}
                />
              ))}
            <SearchableListItem
              value={MANUAL}
              prefix={<Plus className="size-[20px]" />}
              title={t("holdings.addGoldManual")}
            />
          </SearchableListResults>
        )}
      </PickResults>
    </SearchableList>
  );
}
