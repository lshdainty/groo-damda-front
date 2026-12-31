import axios from "axios";
import type {
  AxiosInstance,
  AxiosRequestConfig,
  InternalAxiosRequestConfig,
  AxiosResponse,
} from "axios";
import { rememberCurrentPath } from "@/shared/lib/groo/login-redirect";
import { allowUnload } from "@/shared/lib/before-unload";
import { beginAttempt, endChain } from "./request-budget";
import {
  AccountChangedError,
  checkTabAccount,
  clearAuthenticated,
  isAuthenticated,
  rememberTabAccount,
  setAuthenticated,
} from "./tab-account";

// 하위 호환
export const setToken = (_token: string) => setAuthenticated();
export const getToken = (): string | null =>
  isAuthenticated() ? "cookie" : null;
export const removeToken = () => clearAuthenticated();
export const hasToken = (): boolean => isAuthenticated();

/**
 * 요청 설정의 "알림은 호출처가 한다" 표식.
 *
 * 전역 서버 원문 토스트는 없앴다(단계 9) — 응답 인터셉터는 더 이상 실패를 화면에 알리지 않는다. 실패는 늘
 * 호출처가 자기 자리에서 고정 글로 말한다(조회 = Result Section · 폼 저장 = Callout · 삭제 등 = 스낵바).
 * 그래서 아래 두 값은 **동작이 아니라 표식**이다 — 호출처 177줄이 "이 요청의 실패는 내가 말한다" 는 뜻으로 넘기고 있어
 * 타입과 이름을 남겼다. (옛 뜻: silent = 전역 토스트 끔 · silentStatuses = 예상된 상태 코드만 끔.)
 *
 * - `silent` — 이 요청의 실패는 호출처가 직접 알린다.
 * - `silentStatuses` — 적어 둔 상태 코드는 "예상된 답"(하위 자원 404 등)으로, 호출처가 `isHttpStatus` 로 알아보고
 *   도메인 값으로 옮긴다.
 */
export type QuietRequestConfig = AxiosRequestConfig & {
  silent?: boolean;
  silentStatuses?: readonly number[];
  /**
   * 쓰기 결과 확인 — **모든 쓰기(GET 이 아닌 요청)에 기본으로 켜져 있다**(앱 저장 실패 규칙과 같은 범위). 2xx 인데 응답 본문이
   * `{ success: true, … }` 모양이 아니거나(깨진 JSON 이 문자열로 들어옴 · 다른 모양) 요청은 나갔는데 응답 전에 끊기면
   * `WriteUnconfirmedError` 로 거절한다 — 서버는 처리했을 수 있으므로 호출처는 "…확인하지 못했어요" 로 말하고, 성공 때와
   * 같은 범위를 다시 받는다(app/providers/query-client.ts MutationCache). 본문이 비어 있으면(204 · 빈 응답) 성공이다.
   * false 면 끈다 — 저장이 아닌 POST(로그인 · 로그아웃 · 본인 확인 · 파일 올리기 · 검색 · 미리보기 · 문자 해석 등)는
   * "저장됐는지 확인하지 못했어요" 가 맞지 않아 `NOT_A_SAVE` 를 넘긴다(I-wrap-b2b 판단 (2) 예외).
   */
  confirmWrite?: boolean;
  /** 보낼 때 기기가 오프라인이었나 — 요청 인터셉터가 적는다(검수 3차 M1). 오류가 난 때가 아니라 보낸 때로 가른다 */
  sentOffline?: boolean;
  /**
   * 응답 없이 실패한 순간 기기가 오프라인이었나 — 응답 인터셉터가 적는다. 온라인에서 보낸 뒤 응답 전에 망이 끊긴 실패(지하철)를
   * 망이 돌아온 뒤에도 연결 없음으로 기억한다 — 끊긴 동안 설명은 연결 글인데 망이 돌아오면 "connect" 로 바뀌어 저절로 다시 받지
   * 않던 어긋남을 막는다(networkFailure, groo-design#340 "글과 동작이 늘 함께"). 쓰기의 "확인 못 함" 은 sentOffline 으로만 가른다
   */
  failedOffline?: boolean;
  /**
   * 이 요청의 401 은 "세션이 끊겼다" 가 아니라 **이 요청의 답**이다 — 응답 인터셉터가 `/login?expired=1` 로 보내지 않고
   * 그대로 호출처에 던진다. 로그인 단계 자신(인가 코드 교환)과 로그아웃이 쓴다(`AUTH_STEP`).
   * 교환의 401 을 세션 만료로 읽으면 로그인 화면이 곧장 그루 계정 로그인으로 다시 보내, 거절된 로그인이
   * 실패 화면 없이 맴돈다(보안 점검 CLI-6).
   */
  unauthorizedIsAnswer?: boolean;
};

/**
 * 확인 못 한 쓰기가 무슨 일이었나 — 스낵바 한 문장을 고르는 데 쓴다(shared/lib/write-unconfirmed-text.ts 한 곳).
 * 요청이 정하지 않으면 DELETE 는 delete, 그 밖은 save. 자리가 더 정확히 안다면(묶음 지우기 POST · 토글 · 연결) 자리가 넘긴다.
 */
export type WriteKind =
  "save" | "delete" | "action" | "toggle" | "connect" | "pay" | "withdraw";

/**
 * 다시 해도 같은 결과인 쓰기 표식(알림 읽음 · 모두 읽음 · 연결 끊기 · 기본 증권사 정하기 · 토큰 폐기) — 확인 못 함으로 바꾸지 않고
 * 그대로 실패 + [다시 시도] 다(두 번 들어갈 걱정이 없다).
 */
export const SAFE_TO_RETRY: Readonly<QuietRequestConfig> = Object.freeze({
  confirmWrite: false,
});

/**
 * 저장이 아닌 요청 표식 — 응답이 깨지거나 응답 전에 끊겨도 "확인하지 못함" 으로 바꾸지 않고 그대로 실패다.
 * 로그인 · 로그아웃 · 본인 확인 · 파일 올리기 · 읽기용 POST(검색 · 미리보기 · 문자 해석 · 건수)에 쓴다.
 */
export const NOT_A_SAVE: Readonly<QuietRequestConfig> = Object.freeze({
  confirmWrite: false,
});

/**
 * 로그인 · 로그아웃 단계 자신의 요청 표식 — 저장이 아니고(`NOT_A_SAVE`), 401 도 세션 만료가 아니라 이 단계의 답이다.
 * 인가 코드 교환이 거절되면(401) 콜백 화면이 갈 자리를 정하고, 로그아웃의 401 은 "이미 끊긴 세션" 이라
 * 로그아웃한 뒤 화면으로 그대로 간다.
 */
export const AUTH_STEP: Readonly<QuietRequestConfig> = Object.freeze({
  confirmWrite: false,
  unauthorizedIsAnswer: true,
});

/**
 * 쓰기 결과를 확인하지 못했다 — 응답을 풀지 못했거나(PARSE, 2xx) 요청은 나갔는데 응답 전에 끊겼다(status 0).
 * 서버는 처리했을 수 있다. 다시 누르면 같은 거래가 두 번 들어갈 수 있어 실패로 말하지 않는다(앱 M3 와 같은 규칙).
 */
export class WriteUnconfirmedError extends Error {
  readonly code = "PARSE";
  constructor(
    readonly status: number,
    /** 요청 방식으로 고른 기본 종류 — DELETE 는 delete, 그 밖은 save */
    readonly kind: WriteKind = "save",
  ) {
    super("write response could not be read");
    this.name = "WriteUnconfirmedError";
  }
}

const kindOf = (config: QuietRequestConfig | undefined): WriteKind =>
  (config?.method ?? "").toLowerCase() === "delete" ? "delete" : "save";

export const isWriteUnconfirmed = (
  error: unknown,
): error is WriteUnconfirmedError => error instanceof WriteUnconfirmedError;

const isEnvelope = (body: unknown): boolean =>
  typeof body === "object" &&
  body !== null &&
  (body as { success?: unknown }).success === true;

/** 결과를 확인할 쓰기인가 — GET · HEAD · OPTIONS 가 아니고, 파일을 받는 요청이 아니고, 끄지 않았다 */
const confirmsWrite = (config: QuietRequestConfig | undefined): boolean => {
  if (!config || config.confirmWrite === false) return false;
  const method = (config.method ?? "get").toLowerCase();
  if (method === "get" || method === "head" || method === "options")
    return false;
  const rt = config.responseType;
  return rt !== "blob" && rt !== "arraybuffer" && rt !== "stream";
};

/** 기기가 지금 오프라인인가 — `navigator.onLine === false` 일 때만(모르면 온라인으로 본다) */
export const isDeviceOffline = (): boolean =>
  typeof navigator !== "undefined" && navigator.onLine === false;

/**
 * 망 오류의 두 갈래 — 기기가 오프라인("offline": "인터넷에 연결돼 있지 않아요. 연결을 확인하고 …") · 온라인인데 서버에 닿지 못함
 * ("connect": "서버에 연결하지 못했어요. …"). 앱도 같은 둘로 가른다(Dio connectionError + 기기 연결 상태).
 */
export type NetworkFailure = "offline" | "connect";

/**
 * 망 오류인가, 어느 갈래인가 — 요청은 있는데 응답이 없다(오프라인이라 보내지 않음 · 연결 실패 · 시간 초과). 서버가 답한
 * 실패(4xx · 5xx)는 null 이다. 확인 못 한 쓰기는 따로 말하므로 null 이다. 보낼 때(sentOffline) · 실패한 순간(failedOffline)
 * 또는 지금 기기가 오프라인이면 "offline", 그 밖은 "connect". 실패한 순간을 남기므로 망이 돌아온 뒤에 물어도 같은 답이다 —
 * 끊긴 동안의 설명(Result Section)과 망 복귀 뒤 저절로 다시 받기(refetchOnReconnect)가 늘 함께 갈린다(shared/api/offline-failure.ts). 담다 챗봇의 망 오류도 같은 판정이다(features/assistant/lib/error-code.ts).
 */
export const networkFailure = (error: unknown): NetworkFailure | null => {
  if (isWriteUnconfirmed(error)) return null;
  const e = error as {
    request?: unknown;
    response?: unknown;
    config?: QuietRequestConfig;
  } | null;
  if (e?.request == null || e.response != null) return null;
  return e.config?.sentOffline === true ||
    e.config?.failedOffline === true ||
    isDeviceOffline()
    ? "offline"
    : "connect";
};

/**
 * 이 실패가 그 상태 코드인가.
 *
 * `silentStatuses` 로 넘긴 응답을 호출처가 알아보고 도메인 값(빈 목록 등)으로
 * 옮기는 자리에서 쓴다.
 */
export const isHttpStatus = (error: unknown, status: number): boolean =>
  (error as { response?: { status?: number } } | null | undefined)?.response
    ?.status === status;

/**
 * 서버가 쓰기를 거절했나 — 같은 것을 다시 보내도 같은 답이다(4xx). 시간 초과(408) · 잦은 요청(429)은 잠시 뒤 될 수 있다
 */
export const isRefusedWrite = (error: unknown): boolean => {
  const status = (error as { response?: { status?: number } } | null)?.response
    ?.status;
  return (
    status != null &&
    status >= 400 &&
    status < 500 &&
    status !== 408 &&
    status !== 429
  );
};

const apiBaseUrl = `${import.meta.env.VITE_BASE_URL}${import.meta.env.VITE_API_URL}`;

// Content-Type 기본값을 고정하지 않는다 — axios 가 바디 타입으로 자동 결정한다
// (객체 → application/json, FormData → multipart/form-data+boundary).
// 인스턴스 기본을 application/json 으로 박으면 axios v1 transformRequest 가
// FormData 를 JSON 으로 직렬화해버려 파일 업로드(/import/*, /files/upload)가
// 415(HttpMediaTypeNotSupportedException)로 깨진다.
export const apiClient: AxiosInstance = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
});

const AUTH_CHECK = "/v1/auth/check";
/** 계정을 묻는 요청 자신 — 막지 않고, 그 답으로 이 탭의 주인을 적지도 않는다 */
type AccountProbeConfig = QuietRequestConfig & { accountProbe?: boolean };
const PROBE: AccountProbeConfig = { silent: true, accountProbe: true };
const askAccount = async (): Promise<number | undefined> => {
  const answer: { data?: { rowId?: number } } = await apiClient.get(
    AUTH_CHECK,
    PROBE,
  );
  return answer.data?.rowId;
};
/** 지금 쿠키의 주인이 이 탭의 주인인가(tab-account.ts) */
export const askTabAccount = () => checkTabAccount(askAccount);
/** 로그인 · 로그아웃 단계 자신과 계정을 묻는 요청은 막지 않는다 */
const guarded = (config?: AccountProbeConfig) =>
  !!config && !config.accountProbe && !config.unauthorizedIsAnswer;
const isRead = (config: AxiosRequestConfig) =>
  (config.method ?? "get").toLowerCase() === "get";

apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    // 다른 탭에서 계정이 바뀌었으면 보내지 않는다(tab-account.ts). 물어보지 못했으면 받기만 보낸다
    if (guarded(config)) {
      const account = await askTabAccount();
      if (account === "other") throw new AccountChangedError();
      if (account === "unknown" && !isRead(config))
        throw new Error("계정을 확인하지 못해 보내지 않았다");
    }
    const lang = localStorage.getItem("i18nextLng") || "ko";
    config.headers["Accept-Language"] = lang;
    // 보내는 순간의 망 상태 — 응답 전에 끊겼을 때 "보내지도 못했다"(실패)와 "보냈는데 응답이 없다"(확인 못 함)를 가른다(검수 3차 M1)
    (config as QuietRequestConfig).sentOffline =
      typeof navigator !== "undefined" && navigator.onLine === false;
    // 불러오기는 처음 요청부터 다시 시도까지 합쳐 10초 안에 끝낸다(request-budget.ts) — 오프라인이면 약 3초까지 망을 기다리고,
    // 그래도 없으면 망 오류로 거절한다. 쓰기(· 파일 올리기 · 내보내기)는 기다리지 않고, 오프라인이면 보내지 않은 채 바로 망 오류다
    return beginAttempt(config).then(() => config);
  },
  (error) => Promise.reject(error),
);

/**
 * 응답 인터셉터 — 알림을 띄우지 않는다(전역 서버 원문 토스트 없음, 단계 9).
 * - 401 은 /login 으로 보낸다(세션 만료). 병렬 401 이 동시에 나도 이동은 1회만.
 * - 그 밖의 실패는 그대로 호출처에 던진다 — 호출처가 자기 자리에서 고정 글로 알린다
 *   (조회 = Result Section · 폼 저장 = Callout · 삭제 등 = 스낵바 + [다시 시도]).
 */

// 401 동시 발생 시 redirect 1회만 — 병렬 query 가 401 로 떨어질 때 리다이렉트 중복 방지
let isRedirectingToLogin = false;
/** 로그인 이동이 이만큼 지나도 이 페이지에 남아 있으면 취소된 것으로 본다 */
export const LOGIN_REDIRECT_SETTLE_MS = 3_000;

apiClient.interceptors.response.use(
  async (response: AxiosResponse) => {
    // 바뀌기 전에 떠난 요청의 답 — 받은 값은 버리고, 끝난 저장은 끝났다고 둔다(띠는 막혀 있다 — AccountChangeGuard)
    if (
      guarded(response.config) &&
      (await askTabAccount()) === "other" &&
      isRead(response.config)
    )
      throw new AccountChangedError();
    endChain(response.config);
    if (
      response.config.url === AUTH_CHECK &&
      !(response.config as AccountProbeConfig).accountProbe
    )
      rememberTabAccount(response.data?.data?.rowId);
    // 쓰기는 응답 모양을 확인한다 — 못 읽으면 성공도 실패도 아닌 PARSE
    if (
      confirmsWrite(response.config as QuietRequestConfig) &&
      response.status !== 204 &&
      response.data !== "" &&
      response.data != null &&
      !isEnvelope(response.data)
    )
      return Promise.reject(
        new WriteUnconfirmedError(
          response.status,
          kindOf(response.config as QuietRequestConfig),
        ),
      );
    return response.data;
  },
  async (error) => {
    // 다른 사람이 됐으면 실패의 까닭은 이것 하나다 — 401 이어도 로그인 화면으로 보내지 않는다(새 사람은 로그인돼 있다)
    if (guarded(error?.config) && (await askTabAccount()) === "other")
      return Promise.reject(new AccountChangedError());
    // 응답 없이 실패한 순간 기기가 오프라인이었다 — 망이 돌아온 뒤에도 연결 없음으로 판정하도록 적어 둔다(networkFailure)
    if (
      error?.config &&
      error.request != null &&
      error.response == null &&
      isDeviceOffline()
    )
      (error.config as QuietRequestConfig).failedOffline = true;
    if (
      error.response?.status === 401 &&
      // 로그인 · 로그아웃 단계 자신의 401 은 호출처가 받는다 — 세션 만료가 아니다(AUTH_STEP)
      !(error?.config as QuietRequestConfig | undefined)?.unauthorizedIsAnswer
    ) {
      if (!isRedirectingToLogin) {
        isRedirectingToLogin = true;
        clearAuthenticated();
        // 보던 자리를 적어 둔다 — 무음 재인증으로 돌아왔는데 늘 /desk 로 떨어지면
        // 세션이 끊긴 줄도 모르고 하던 일만 잃는다(QA #131).
        rememberCurrentPath();
        // 의도한 이동이라 "사이트에서 나가시겠습니까?" 를 묻지 않는다 — 물어서 [취소] 하면 다시는 로그인으로 못 간다(검수 3차 M3)
        const restoreUnload = allowUnload();
        // expired=1 — 로그인 페이지가 버튼 대기 없이 곧장 SSO 로 넘어가게 하는 신호.
        // SSO 에 Refresh 쿠키(7일)가 살아 있으면 무음 재인증으로 비밀번호 없이 돌아온다.
        window.location.href = "/login?expired=1";
        // 이동이 취소돼 이 페이지에 남았으면(떠났다면 이 타이머는 돌지 않는다) 표식을 되돌린다 — 다음 401 이 다시 로그인으로 보낸다
        window.setTimeout(() => {
          isRedirectingToLogin = false;
          restoreUnload();
        }, LOGIN_REDIRECT_SETTLE_MS);
      }
      return Promise.reject(error);
    }
    if (confirmsWrite(error?.config as QuietRequestConfig | undefined)) {
      // 게이트웨이(502 · 504) 뒤에서 서버는 이미 처리했을 수 있다 — 실패가 아니라 "확인하지 못했어요"(검수 2차 M3).
      // 503 · 그 밖 5xx 는 서버가 받지 않았다는 뜻이라 그대로 실패다(앱과 같은 규칙)
      const status = error.response?.status;
      const kind = kindOf(error?.config as QuietRequestConfig | undefined);
      if (status === 502 || status === 504)
        return Promise.reject(new WriteUnconfirmedError(status, kind));
      // 쓰기가 나갔는데 응답 전에 끊겼다(error.request 는 있고 response 가 없다) — 서버는 처리했을 수 있다.
      // 실패로 말하면 다시 눌러 두 번 들어간다 → PARSE 와 같은 "확인하지 못했어요" 쪽. 요청을 만들지도 못했거나
      // (request 없음) 시간 제한(ECONNABORTED) · 취소, 그리고 **보낼 때 이미 오프라인**이었으면(보내지도 못했다) 그대로 실패다.
      // 보낼 땐 온라인이었는데 응답 전에 망이 끊기면(지하철) 서버에 닿았을 수 있어 확인 못 함이다(검수 3차 M1).
      // 서버 꺼짐 · CORS 는 오프라인과 구분이 안 돼 확인 쪽으로 둔다
      if (
        error.request != null &&
        error.response == null &&
        error.code !== "ECONNABORTED" &&
        error.code !== "ERR_CANCELED" &&
        !(error?.config as QuietRequestConfig | undefined)?.sentOffline
      )
        return Promise.reject(new WriteUnconfirmedError(0, kind));
    }
    return Promise.reject(error);
  },
);
