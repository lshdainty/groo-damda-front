/**
 * 관심 그룹 시세 — 보이는 심볼만 한 번에(50 씩) 부르고, 받은 값은 안 보이게 돼도 남긴다(I-13 22).
 *
 * 심볼 목록은 부르는 쪽이 만든다(보이는 그룹의 합 — `visibleSymbols`). 여기서는 나누어 부르고 모은다.
 * **그 탭의 증권사로 부른다**(I-13b 16) — 기본 증권사가 아니라 `broker`. 전일 종가는 시세에 실려 온다
 * (토스도 서버가 채운다 — 예전엔 화면이 종목마다 일봉을 따로 불렀다). 주기만 증권사마다 다르다(`POLL`).
 */
import { useMemo, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { loadFailed } from "@/shared/api";
import type { SecuritiesBroker } from "../api/securitiesApi";
import { changePctOf } from "../lib/format";
import { chunkSymbols } from "../lib/watch-prices";
import { POLL, securitiesPricesQuery } from "./useSecurities";

/** 한 종목의 표시용 시세. 못 구한 값은 null — 행이 '—' 로 접는다. */
export interface RowQuote {
  price: number | null;
  changePct: number | null;
}

const NONE: RowQuote = { price: null, changePct: null };

/**
 * 받은 값을 모아 둔다 — 심볼 목록에서 빠져도(그룹이 화면 밖으로 나가도) 값은 남는다.
 * 새로 받은 값이 오면 렌더 중에 합친다(effect 로 상태를 되돌려 맞추지 않는다).
 */
function useKept<V>(fresh: Map<string, V>): Map<string, V> {
  const stamp = useMemo(
    () => [...fresh].map(([k, v]) => `${k}:${JSON.stringify(v)}`).join("|"),
    [fresh],
  );
  const [seen, setSeen] = useState("");
  const [kept, setKept] = useState<Map<string, V>>(() => new Map());
  if (stamp !== seen) {
    setSeen(stamp);
    if (fresh.size > 0) setKept((prev) => new Map([...prev, ...fresh]));
  }
  return kept;
}

export function useWatchQuotes(broker: SecuritiesBroker, symbols: string[]) {
  const chunks = useMemo(() => chunkSymbols(symbols), [symbols]);
  const results = useQueries({
    queries: chunks.map((c) =>
      securitiesPricesQuery(c, {
        broker,
        refetchInterval: POLL[broker].watch,
      }),
    ),
  });
  const fresh = useMemo(() => {
    const map = new Map<string, RowQuote>();
    for (const r of results)
      for (const q of r.data ?? [])
        map.set(q.symbol, {
          price: Number.isFinite(q.price) ? q.price : null,
          changePct: changePctOf(q.price, q.previousClose),
        });
    return map;
    // results 는 매 렌더 새 배열이다 — 받은 시각이 바뀔 때만 다시 센다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results.map((r) => r.dataUpdatedAt).join()]);
  const kept = useKept(fresh);
  return {
    isLoading: results.some((r) => r.isLoading),
    isError: results.length > 0 && results.every((r) => r.isError),
    /**
     * 못 받은 묶음이 있다 — 값 없이 처음 실패한 묶음이 있으면 "load"(그 자리 Result Section), 실패한 묶음이 모두 받아 둔
     * 값이 있으면 "stale"(Callout — 보이는 값은 마지막으로 받은 시세). 아니면 null(단계 4).
     * 값 없는 실패에서 다시 받는 동안(누름 · 폴링 · 망 복귀)도 "load" 다 — 실패 그대로 + 버튼 로딩(shared/api/query-state.ts)
     */
    failed: results.some(loadFailed)
      ? ("load" as const)
      : results.some((r) => r.isError)
        ? ("stale" as const)
        : null,
    /** 시세 묶음 질의 — load 실패 자리(PriceFailBand)가 [다시 시도] 와 버튼 로딩을 스스로 만든다 */
    queries: results,
    retrying: results.some((r) => r.isFetching),
    retry: () => {
      for (const r of results) if (r.isError) void r.refetch();
    },
    priceOf: (symbol: string): RowQuote => kept.get(symbol) ?? NONE,
  };
}
