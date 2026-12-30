import {
  hashKey,
  type Query,
  type QueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { LOADING_TIMING } from "@/shared/ds/skeleton";
import { isHttpStatus } from "./base";

/*
 * 내용이 있는 채로 다시 받다 실패 — 공용 스낵바 "새로 고치지 못했어요." 한 줄(I-wrap-b2b 2-1 · result-section.md:53 · skeleton.md:167).
 *
 * QueryCache 의 onError(app/providers/QueryProvider)가 `notifyRefreshFailure` 를 부르고, 알릴 실패면 구독자
 * (app/providers/RefreshFailureNotice — 스낵바 훅이 Provider 안이라 컴포넌트가 듣는다)에게 알린다.
 * 처음 불러오기 실패(값이 없다)는 그 화면의 Result Section 이 맡는다 — 여기서 알리지 않는다(loadFailed).
 *
 * 기준은 "지금 보는 화면"이다(디자인시스템 판정 2026-12-07 — 앱 · 웹 같게). 지금 보는 화면이 그리는 내용이 다시 받다 실패하면
 * 알린다 — 그 화면이 그리는 참조(카테고리 이름 · 계좌 이름 …, `meta: REFERENCE_META`)도 값이 있었으면 함께다.
 * "지금 화면이 그린다" 는 그 질의를 켜 둔(enabled) 관찰자가 지금 붙어 있다는 것이다(`query.isActive()`) — 웹은 화면을 떠나면
 * 그 화면의 컴포넌트가 내려가 관찰자도 떨어지고, 셸(사이드바 · 머리)은 폭에 맞는 한 벌만 붙는다(AppLayout). 관찰자가 붙어 있어도
 * 꺼 둔 것(`enabled: false` — 설정의 숨은 탭처럼 그 화면이 지금 그리지 않는 참조)은 그리는 것이 아니다.
 *
 * 빼는 것
 *   - 폴링(`meta: POLL_META` — 시세 · 보유 · 호가 · 체결 …)과 실패를 그 자리 띠가 말하는 증권 조회(나무 보유 · 토스 계좌 ·
 *     평가 환율) — 그 자리가 실패를 말한다(단계 4 · skeleton.md "폴링 시세는 그 자리에서 알립니다")
 *   - 값이 없는 참조 실패 — ReferenceFailureNotice 가 "일부 정보를 불러오지 못했어요." 로 맡는다(처음 불러오기 실패라 여기 대상도 아니다)
 *   - 화면을 떠난 뒤 끝난 질의(관찰자 0)와 지금 그리지 않는 질의(켜 둔 관찰자 0) — 보이지 않는 내용의 실패다
 *   - 목록 끝(InfiniteListEnd)이 있는 무한 목록(`meta: LIST_END_META`)의 다음 쪽 실패(fetchNextPage) — 목록 끝이 말한다
 *     (snackbar.md ①, 디자인시스템 판정). 이 글은 같은 내용을 다시 받을 때의 글이다 — 같은 목록을 다시 받다(refetch) 실패하면
 *     그대로 알린다. 다음 쪽 실패는 연속 실패로도 세지 않는다. 목록 끝이 없는 무한 목록(대화 목록 [더 보기])은 뺄 자리가 없어 그대로다
 *   - 자기 띠로 말하는 자리가 맡은 실패(`holdRefreshFailure`) — 같은 실패를 두 자리에서 말하지 않는다(snackbar.md 102 · 132행)
 *   - 401 — 응답 인터셉터가 로그인으로 보낸다. 403 · 404 는 빼지 않는다 — 다른 기기에서 지운 경우가 많아 보는 내용이 낡았다
 *   - 저절로 받는 조회(돌아오기 · 60초 · 폴링)의 연달은 실패 — 같은 조회(queryKey)는 첫 실패만 알리고, 한 번 성공하면 다시 센다
 *     (웹 · 앱 공용 규칙, 2026-11-06). 홈 요약처럼 되풀이해 받는 조회가 망이 끊긴 동안 1분마다 같은 스낵바를 띄우지 않는다.
 *     사용자가 직접 새로 고친 것(`refreshByUser` — 자산 화면 [새로고침])은 이 규칙을 따르지 않는다 — 실패하면 그때마다 알린다
 *     (판정 2026-12-07). 떠 있는 동안 또 실패하면 새로 띄우지 않는 것은 RefreshFailureNotice 가 같게 맡는다(skeleton.md "이미 떠 있으면")
 *
 * 저절로 되풀이해 받는 조회(홈 요약 60초 다시 받기 — refetchInterval)는 빼지 않는다 — 첫 실패에 한 번 알린다(디자인시스템 판정
 * 2026-12-06). 빼는 것은 실패를 그 자리 Callout 이 말하는 폴링 시세(POLL_META)뿐이다(skeleton.md "폴링 시세는 그 자리에서 알립니다").
 * 오프라인이면 그 실패는 약 3초에 온다(request-budget) — 예전에는 오프라인 동안 다시 받기가 멈춰(paused) 끝내 알리지 못했다
 */

/** 시세처럼 되풀이해 받는 질의 — useQuery 의 meta 로 단다 */
export const POLL_META = { poll: true } as const;

export const isPollQuery = (meta: unknown): boolean =>
  typeof meta === "object" &&
  meta !== null &&
  (meta as { poll?: unknown }).poll === true;

type QueryLike = Pick<Query, "meta" | "isActive" | "queryHash"> & {
  state: { data: unknown; fetchMeta?: Query["state"]["fetchMeta"] };
};

/** 다음 쪽 실패를 목록 끝(InfiniteListEnd)이 말하는 무한 목록 — useInfiniteQuery 의 meta 로 단다 */
export const LIST_END_META = { listEnd: true } as const;

const isListEndQuery = (meta: unknown): boolean =>
  typeof meta === "object" &&
  meta !== null &&
  (meta as { listEnd?: unknown }).listEnd === true;

/** 목록 끝이 말하는 다음 쪽 받기였나 — react-query 의 isFetchNextPageError 와 같은 판정(fetchMeta.fetchMore.direction) */
export const isListEndNextPage = (
  query: Pick<QueryLike, "meta" | "state">,
): boolean =>
  isListEndQuery(query.meta) &&
  query.state.fetchMeta?.fetchMore?.direction === "forward";

/** 이 실패를 공용 스낵바로 알릴까 — 받아 둔 값이 있고 · 폴링이 아니고 · 지금 화면이 그리고 있고 · 401 이 아니면(참조도 같다) */
export const shouldNotifyRefreshFailure = (
  error: unknown,
  query: QueryLike,
): boolean =>
  query.state.data !== undefined &&
  !isPollQuery(query.meta) &&
  query.isActive() &&
  !isHttpStatus(error, 401);

const listeners = new Set<() => void>();

/** 구독 — 해제 함수를 돌려준다 */
export const onRefreshFailure = (cb: () => void): (() => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

// 지금 연달아 실패하고 있는 조회(queryHash) — 성공하면 빠진다
const failing = new Set<string>();

// 사용자가 직접 새로 고친 조회(queryHash → 누른 시각) — 그 받기가 끝나면(성공 · 실패) 빠진다. 끝을 알리지 않고 그친 받기(취소)가
// 남긴 표식이 나중의 저절로 받기를 직접으로 세지 않게, 요청 제한(10초)에 여유를 더한 시간이 지나면 보지 않는다
const byUser = new Map<string, number>();
const BY_USER_WINDOW = LOADING_TIMING.timeout + 5_000;

const takeByUser = (hash: string): boolean => {
  const at = byUser.get(hash);
  byUser.delete(hash);
  return at !== undefined && Date.now() - at <= BY_USER_WINDOW;
};

/**
 * 사용자가 직접 새로 고친다(새로 고침 단추) — 고른 키 아래 지금 화면이 그리는 질의를 다시 받는다(invalidateQueries 와 같다).
 * 그 받기가 실패하면 연달은 실패여도 알린다(판정 2026-12-07 "직접 새로 고치면 매번").
 */
export const refreshByUser = (
  client: QueryClient,
  keys: QueryKey[],
): Promise<void> => {
  const now = Date.now();
  for (const queryKey of keys)
    for (const q of client
      .getQueryCache()
      .findAll({ queryKey, type: "active" }))
      byUser.set(q.queryHash, now);
  return Promise.all(
    keys.map((queryKey) => client.invalidateQueries({ queryKey })),
  ).then(() => undefined);
};

// 자기 띠로 말하는 자리가 맡아 둔 조회(queryHash) — 그동안의 실패는 넘기지 않고 마지막 것만 들고 있는다
type Hold = { failed?: () => void };
const holds = new Map<string, Hold>();

/**
 * 이 조회가 실패하면 부른 자리가 자기 띠로 말한다 — 돌려준 함수를 부를 때까지 그 조회(키가 같은 것)의 실패를 공용 스낵바에
 * 넘기지 않는다. 다른 조회의 실패는 그대로 알린다.
 *
 * 끝낼 때 `said` 로 답한다: true 면 그 자리가 말했다(또는 다시 받아 성공했다) — 버린다. false 면 말하지 못했다(그 자리가 먼저
 * 사라졌다) — 아직 실패한 채면 이제 규칙대로 알린다.
 */
export const holdRefreshFailure = (
  queryKey: QueryKey,
): ((said: boolean) => void) => {
  const hash = hashKey(queryKey);
  const hold: Hold = {};
  holds.set(hash, hold);
  return (said) => {
    // 그 사이 같은 조회를 새로 맡은 자리가 있으면 그쪽 몫이다
    if (holds.get(hash) !== hold) return;
    holds.delete(hash);
    if (!said) hold.failed?.();
  };
};

/** QueryCache onError 에 건다 */
export const notifyRefreshFailure = (error: unknown, query: QueryLike) => {
  const hold = holds.get(query.queryHash);
  if (hold) {
    hold.failed = () => notifyRefreshFailure(error, query);
    return;
  }
  const userRefresh = takeByUser(query.queryHash);
  // 값이 없거나(처음 불러오기 실패) 지금 그리지 않는(켜 둔 관찰자 0) 실패는 연속 실패로 세지 않는다 — 알릴 대상이 아니었으니
  // 다음에 값이 있는 채 실패하면 그게 첫 번째다(검수 2차 L1)
  if (query.state.data === undefined || !query.isActive()) return;
  // 다음 쪽 실패는 목록 끝이 말한다(snackbar.md ①) — 알리지도, 다시 받기의 연속 실패로 세지도 않는다
  if (isListEndNextPage(query)) return;
  // 두 셈은 따로다(skeleton.md "같은 내용을 다시 받을 때", groo-design #293) — 직접 새로 고친 실패는 늘 알리고, 저절로 받기의
  // "첫 실패" 셈에 넣지도 빼지도 않는다. 저절로 받기의 셈은 저절로 받기 실패만 쌓는다. 어느 쪽이든 한 번 성공하면 처음부터 센다
  if (!userRefresh) {
    const again = failing.has(query.queryHash);
    failing.add(query.queryHash);
    if (again) return;
  }
  if (!shouldNotifyRefreshFailure(error, query)) return;
  listeners.forEach((cb) => cb());
};

/** QueryCache onSuccess 에 건다 — 그 조회의 연속 실패를 끝낸다 */
export const clearRefreshFailure = (
  _data: unknown,
  query: Pick<Query, "queryHash">,
) => {
  const hold = holds.get(query.queryHash);
  if (hold) hold.failed = undefined;
  failing.delete(query.queryHash);
  byUser.delete(query.queryHash);
};
