/**
 * 금현물 상품 목록(KRX 금시장 — 금 99.99_1Kg · 미니금 99.99_100g) — 자산의 "금 추가" 가 고르는 목록.
 *
 * 종목 마스터에서 시장(`KRX_GOLD`)을 지정해 받는다. 시장을 안 주면 금은 검색에 섞이지 않는다(주식 종목 추가에 금이 나오지 않게).
 * 마스터는 하루 한 번 바뀌는 데이터라 세션 안에서는 캐시로 충분하다. 검색과 같이 구독 게이트가 없다(로그인만).
 */
import { useQuery } from "@tanstack/react-query";
import { stockKeys } from "@/shared/config";
import { GOLD_MARKET_CODE } from "@/entities/asset";
import { stockApi, type StockMasterItem } from "../api/stockApi";

export function useGoldProducts(opts?: { enabled?: boolean }) {
  return useQuery({
    queryKey: stockKeys.market(GOLD_MARKET_CODE),
    queryFn: () =>
      stockApi.searchStocks("", { marketCode: GOLD_MARKET_CODE, size: 20 }),
    enabled: opts?.enabled ?? true,
    retry: false,
    staleTime: 60 * 60_000,
    select: (page): StockMasterItem[] => page.content,
  });
}
