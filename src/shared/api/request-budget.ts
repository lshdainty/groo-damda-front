import {
  AxiosError,
  CanceledError,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from "axios";

import { LOADING_TIMING } from "@/shared/ds/skeleton";

/*
 * 불러오기 요청 제한 10초 — skeleton.yaml region · skeleton.md "요청 제한 10초 · 다시 시도는 그 안에서"(2026-10-03 사용자 결정).
 * 처음 요청부터 다시 시도까지 합쳐 10초가 지나면 끊고 실패로 그린다(LoadingRegion 은 실패를 받아 그리기만 한다 —
 * 요청을 끊는 것은 제품의 요청 설정이다). 다시 시도는 읽기(GET)만 2번까지, 1초 · 2초 뒤. 10초를 넘기게 되면 하지 않는다.
 * 4xx 는 다시 하지 않고, 쓰기(POST · PUT · PATCH · DELETE)는 저절로 다시 보내지 않으며 제한도 걸지 않는다 — 오프라인이면
 * 보내지 않고 바로 실패다(아래 beginAttempt).
 *
 * 한 번의 불러오기(첫 시도 + 다시 시도)를 같은 요청 주소(getUri)로 묶어 처음 시간을 기억한다. 시도마다 axios timeout 을
 * 남은 시간으로 준다. 제한을 걸지 않는 읽기: 파일 받기(responseType blob · arraybuffer · stream), timeout 을 직접 준 요청.
 * 받기는 "진행이 10초 멈추면 실패" 규칙이라 따로다(내보내기 이관 때).
 * 증권 읽기도 10초 한도는 건다(앱과 같다) — 다시 시도는 각 쿼리의 retry: false 가 막는다.
 *
 * 오프라인(navigator.onLine === false — 연결이 없다고 확실할 때)이면 보내지 않고 망이 돌아오기를 약 3초 기다린다 — 처음 요청부터
 * 다시 시도 간격(1초 · 2초)을 합친 시간이다. 앱이 연결 오류에 1초 · 2초 뒤 다시 보내다 약 3초에 실패하는 것과 같은 끝이다
 * (디자인시스템 판정 · 사용자 결정 2026-12-06). 그 안에 돌아오면 남은 시간(10초 한도)으로 보내고, 아니면 망 오류로 끊는다 —
 * 오프라인에서는 다시 시도도 그 3초 안에서만 한다. 느린 망 · 응답 없음은 그대로 10초다.
 * react-query 가 오프라인 질의를 멈춰 두면(networkMode "online" 의 paused) 요청이 나가지 않아 이 시계가 돌지 않았다 — 화면은
 * 이전 결과 · 스켈레톤에 멈춘 채 실패로 가지 않았다(QA 2026-12-04, Android 크롬 종목 검색). 그래서 질의는 늘 돌게 두고
 * (app/providers/query-client.ts networkMode "always") 오프라인 기다림을 여기서 센다.
 */

const BUDGET = LOADING_TIMING.timeout;
const RETRY_DELAYS = LOADING_TIMING.retryDelays;
// 실패한 시도 뒤 이만큼 안에 같은 요청이 오면 다시 시도로 보고 이어 센다(가장 긴 다시 시도 간격 + 여유)
const LAST_DELAY = RETRY_DELAYS[RETRY_DELAYS.length - 1] ?? 2000;
const RETRY_WINDOW = LAST_DELAY + 500;
// 오프라인 한도 — 처음 요청부터 다시 시도 간격을 다 더한 시간(1초 + 2초 = 3초, skeleton.yaml region.offlineTimeout)
const OFFLINE_LIMIT = LOADING_TIMING.offlineTimeout;

type Chain = { start: number; lastFailedAt?: number };
const chains = new Map<string, Chain>();

type Config = Pick<
  AxiosRequestConfig,
  "method" | "url" | "baseURL" | "params" | "responseType" | "timeout"
>;

const isBounded = (config: Config): boolean =>
  (config.method ?? "get").toLowerCase() === "get" &&
  // axios 는 인터셉터에 인스턴스 기본값을 합친 config 를 넘기고 기본 timeout 은 0 이다 — "안 줌" 은 0
  !config.timeout &&
  config.responseType !== "blob" &&
  config.responseType !== "arraybuffer" &&
  config.responseType !== "stream";

const keyOf = (config: Config): string =>
  `${config.baseURL ?? ""}${config.url ?? ""}?${JSON.stringify(config.params ?? null)}`;

/**
 * 시도를 시작한다 — 처음이면 시간을 기억하고, 다시 시도면 이어 센다. axios timeout 을 남은 시간으로 준다.
 * 오프라인이면 처음 요청부터 약 3초(OFFLINE_LIMIT)까지 망이 돌아오기를 기다린다(돌아오면 그때 남은 시간으로 보낸다).
 * 그때까지 오프라인이면 망 오류(ERR_NETWORK — 브라우저가 보내지 못했을 때와 같은 오류)로 거절한다. 제한이 걸리지 않는 요청은
 * 기다리지 않는다 — 오프라인이면 보내지 않고 바로 같은 망 오류로 거절한다.
 */
export function beginAttempt(
  config: InternalAxiosRequestConfig,
): Promise<void> {
  // 기다리지 않는 요청(쓰기 · 파일 올리기 · 내보내기 · 받기)은 연결이 없으면 보내지 않고 바로 실패다(callout.md "연결 자체가 안 됨" ·
  // skeleton.md "쓰기도 연결 자체가 안 되면 기다리지 않고 그냥 실패"). 보내면 브라우저가 살아 있던 연결을 붙잡아 9초 가까이 매달린 뒤에야
  // 떨어지는 때가 있었다 — 저장 단추가 그동안 진행 원으로 남았다(QA 2026-12-06, 6번 중 2번 8.9초)
  if (!isBounded(config))
    return isOffline()
      ? Promise.reject(offlineError(config))
      : Promise.resolve();
  const key = keyOf(config);
  const now = Date.now();
  const chain = chains.get(key);
  const continued =
    chain?.lastFailedAt !== undefined &&
    now - chain.lastFailedAt <= RETRY_WINDOW;
  const start = continued ? chain!.start : now;
  chains.set(key, { start });
  config.timeout = Math.max(1, BUDGET - (now - start));
  return isOffline() ? waitForNetwork(config, start) : Promise.resolve();
}

const isOffline = (): boolean =>
  typeof navigator !== "undefined" && navigator.onLine === false;

/**
 * 연결이 없어 보내지 못했다 — 브라우저가 보내지 못했을 때(xhr onerror)와 같은 꼴의 망 오류: ERR_NETWORK · 요청 객체는 있고 응답이 없다.
 * 같은 꼴이라 호출처가 가르는 종류도 같다(담다 챗봇 설정의 "network" 등). 쓰기는 보낼 때 오프라인(sentOffline — base.ts 가 이보다 먼저
 * 적는다)이라 "확인 못 함" 이 아니라 그냥 실패다 — 폼 Callout · 스낵바가 지금까지의 오프라인 쓰기 실패와 같은 글로 말한다
 */
const offlineError = (config: InternalAxiosRequestConfig): AxiosError =>
  new AxiosError("Network Error", AxiosError.ERR_NETWORK, config, {});

/** 망이 돌아오기를 기다린다 — 처음 요청부터 OFFLINE_LIMIT 까지. 요청이 취소되면(signal) 기다림도 그친다 */
function waitForNetwork(
  config: InternalAxiosRequestConfig,
  start: number,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const signal = config.signal as AbortSignal | undefined;
    const stop = () => {
      clearTimeout(timer);
      window.removeEventListener("online", onOnline);
      signal?.removeEventListener?.("abort", onAbort);
    };
    const onOnline = () => {
      stop();
      config.timeout = Math.max(1, BUDGET - (Date.now() - start));
      resolve();
    };
    const onAbort = () => {
      stop();
      // axios 가 취소할 때와 같은 오류(isCancel)
      reject(new CanceledError(undefined, undefined, config));
    };
    const timer = setTimeout(
      () => {
        stop();
        reject(offlineError(config));
      },
      Math.max(0, OFFLINE_LIMIT - (Date.now() - start)),
    );
    window.addEventListener("online", onOnline);
    if (signal?.aborted) onAbort();
    else signal?.addEventListener?.("abort", onAbort);
  });
}

/** 불러오기가 끝났다(성공) — 기억을 지운다 */
export function endChain(config: Config | undefined): void {
  if (config) chains.delete(keyOf(config));
}

/**
 * 이 실패 뒤에 다시 시도해도 되나 — 제한이 걸린 읽기는 2번까지, 다시 시도 간격까지 더해 10초(오프라인이면 약 3초)를 넘기게
 * 되면 하지 않는다.
 * 제한이 걸리지 않은 요청(파일 받기 등)은 chain 이 없다 → undefined(호출한 쪽이 기본 규칙으로).
 */
export function mayRetryWithinBudget(
  failureCount: number,
  config: Config | undefined,
): boolean | undefined {
  if (!config) return undefined;
  const chain = chains.get(keyOf(config));
  if (!chain) return undefined;
  const delay = RETRY_DELAYS[failureCount];
  // 오프라인이면 다시 시도도 오프라인 한도(약 3초) 안에서만 — 다시 보낼 때도 망이 없으면 그 한도까지만 기다린다
  const limit = isOffline() ? OFFLINE_LIMIT : BUDGET;
  const ok = delay !== undefined && Date.now() - chain.start + delay < limit;
  if (!ok) chains.delete(keyOf(config));
  // 다시 한다고 답한 때만 이어 세기 표식을 남긴다 — 다시 시도하지 않는 요청(retry:false · 쿼리 밖 GET)이나
  // 사용자가 누른 "다시 시도" 는 새로 센다(skeleton.md "다시 시도를 누르면 처음부터")
  else chain.lastFailedAt = Date.now();
  return ok;
}

/** 다시 시도하기 전 기다리는 시간 — 1초 · 2초 */
export const retryDelay = (failureCount: number): number =>
  RETRY_DELAYS[failureCount] ?? LAST_DELAY;

/** 시험용 — 기억을 비운다 */
export function resetBudget(): void {
  chains.clear();
}
