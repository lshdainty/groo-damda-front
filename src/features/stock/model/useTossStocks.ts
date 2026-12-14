/**
 * 토스증권 고유 경로 훅 — 순위(발견 탭) · 시장 지표(지수 타일). 공통 경로에 없는 토스만의 기능이라 여기 남는다.
 * 시세 · 상세 · 보유 · 장 상태처럼 두 증권사가 같이 주는 것은 `useSecurities` 가 맡는다.
 */
import { POLL_META } from "@/shared/api";
import { useMemo } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { stockKeys } from "@/shared/config";
import {
  stockApi,
  type TossRankingDuration,
  type TossRankingType,
} from "../api/stockApi";

const COMMON = {
  retry: false,
  refetchOnWindowFocus: false,
  staleTime: 15_000,
} as const;

/** 주식 랭킹 (발견 탭). 등락률·거래대금 포함이라 별도 시세 조회가 필요 없다. */
export const useTossRankings = (
  type: TossRankingType,
  marketCountry: "KR" | "US",
  duration: TossRankingDuration,
  opts?: { count?: number; enabled?: boolean },
) =>
  useQuery({
    queryKey: stockKeys.rankings(
      type,
      marketCountry,
      duration,
      opts?.count ?? 20,
    ),
    queryFn: () =>
      stockApi.getRankings(type, marketCountry, duration, {
        count: opts?.count ?? 20,
      }),
    enabled: opts?.enabled ?? true,
    ...COMMON,
    staleTime: 30_000,
    refetchInterval: 60_000,
    // 되풀이해 받는 시세 — 다시 받기 실패는 공용 스낵바가 아니라 그 자리가 알린다
    meta: POLL_META,
  });

/** 시장 지표 현재가 (코스피·코스닥 지수 등 토스 카탈로그 8종) */
export const useTossIndicatorPrices = (symbols: string[], enabled = true) =>
  useQuery({
    queryKey: stockKeys.indicators(symbols),
    queryFn: () => stockApi.getIndicatorPrices(symbols),
    enabled: enabled && symbols.length > 0,
    ...COMMON,
    staleTime: 30_000,
    refetchInterval: 60_000,
    // 되풀이해 받는 시세 — 다시 받기 실패는 공용 스낵바가 아니라 그 자리가 알린다
    meta: POLL_META,
  });

/**
 * 시장 지표 캔들 — 상단 지수 타일의 추이선(스파크라인).
 *
 * **지수 수만큼만 호출이 나간다**(코스피·코스닥 = 2콜). 종목 수에 비례하지 않으므로
 * 유량과 무관하다. 지수는 하루 안에서만 움직이므로 1분봉을 받고, 캐시는 폴링 주기보다
 * 길게 잡아 탭을 오가도 재요청이 안 나가게 한다.
 *
 * 실패해도 화면은 멀쩡하다 — 타일은 숫자만 남고 추이선만 사라진다(`retry: false`).
 */
export const useTossIndicatorCandles = (symbols: string[], enabled = true) => {
  const results = useQueries({
    queries: symbols.map((symbol) => ({
      queryKey: stockKeys.indicatorCandles(symbol),
      queryFn: () =>
        stockApi.getIndicatorCandles(symbol, "1m" as const, SPARKLINE_POINTS),
      enabled: enabled && !!symbol,
      retry: false,
      refetchOnWindowFocus: false,
      staleTime: 60_000,
    })),
  });
  return useMemo(() => {
    const map = new Map<string, number[]>();
    results.forEach((r, i) => {
      const sym = symbols[i];
      if (!sym || !r.data) return;
      // 오름차순(과거→현재)으로 세워야 선이 왼쪽에서 오른쪽으로 흐른다.
      const closes = [...r.data]
        .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
        .map((c) => Number.parseFloat(c.closePrice))
        .filter(Number.isFinite);
      // 점이 하나뿐이면 선이 아니라 점이다 — 그릴 게 없으므로 넣지 않는다.
      if (closes.length >= 2) map.set(sym, closes);
    });
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results.map((r) => r.dataUpdatedAt).join(","), symbols.join(",")]);
};

/** 스파크라인 한 줄에 쓸 봉 수. 촘촘할수록 선이 자글거리고 적으면 추세가 안 보인다. */
const SPARKLINE_POINTS = 60;
