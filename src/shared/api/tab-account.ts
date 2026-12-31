/**
 * 이 탭이 누구의 화면인가.
 *
 * 로그인 쿠키는 브라우저의 모든 탭이 함께 쓴다 — 다른 탭에서 로그아웃하고 다른 계정으로 들어오면, 이 탭에 남은 앞 사람의
 * 화면이 보내는 쓰기([다시 시도] 띠 · 열어 둔 폼의 [저장])가 새 계정에 저장된다. 로그인할 때마다 새 표식을 남겨 두고,
 * 표식이 이 탭의 것과 달라졌으면 요청 전에 계정을 다시 묻는다 — 쓰기는 같은 사람일 때만 보내고(세션이 끊겨 다시 들어온 경우),
 * 받기도 다른 사람이면 보내지 않아 앞 사람의 화면에 새 계정의 값이 섞이지 않는다. 다른 탭의 알림(storage)이 오지 않아도
 * 보내는 순간 표식을 직접 읽으므로 막힌다.
 */
const AUTH_FLAG_KEY = "authenticated";
const LOGIN_MARK_KEY = "login-mark";
/** 로그인하는 중 — 쿠키가 언제 바뀔지 모르므로 이 표식인 동안은 쓰기마다 계정을 묻는다 */
const PENDING = "pending:";

const currentMark = () => localStorage.getItem(LOGIN_MARK_KEY);
const writeMark = (prefix = "") =>
  localStorage.setItem(
    LOGIN_MARK_KEY,
    `${prefix}${Date.now()}-${Math.random()}`,
  );

/** 이 탭이 아는 로그인 — 페이지를 열 때, 이 탭에서 로그인할 때, 같은 계정임을 확인했을 때 맞춘다 */
let tabMark = currentMark();
let tabAccount: number | null = null;

const listeners = new Set<() => void>();
/** 다른 사람으로 바뀐 것이 확인됐다 */
let accountChanged = false;
const changedListeners = new Set<() => void>();
const setAccountChanged = (next: boolean) => {
  if (accountChanged === next) return;
  accountChanged = next;
  changedListeners.forEach((listener) => listener());
};

/** 다른 계정이 된 탭의 요청 — 보내지 않았거나, 바뀌기 전에 떠난 요청의 답을 버렸다 */
export class AccountChangedError extends Error {
  constructor() {
    super("다른 탭에서 계정이 바뀌었다");
    this.name = "AccountChangedError";
  }
}
export const isTabAccountChanged = () => accountChanged;
/** 다른 사람으로 확인된 순간(돌아왔으면 그 순간도) 바로 부른다 — 그 요청의 결과가 호출처에 닿기 전이다 */
export const onTabAccountChanged = (listener: () => void) => {
  changedListeners.add(listener);
  return () => {
    changedListeners.delete(listener);
  };
};

/** 인가 코드 교환을 보내기 **전에** 부른다 — 답이 오면 쿠키가 먼저 바뀌므로, 그 뒤에 표식을 남기면 그 사이가 샌다 */
export const beginLogin = () => writeMark(PENDING);
/** 교환이 거절됐다 — 쿠키는 그대로다. 다른 탭은 한 번 더 묻고 이어 쓴다 */
export const cancelLogin = () => writeMark();

export const setAuthenticated = () => {
  writeMark();
  localStorage.setItem(AUTH_FLAG_KEY, "true");
  tabMark = currentMark();
  tabAccount = null;
  setAccountChanged(false);
};
export const clearAuthenticated = () => {
  localStorage.removeItem(AUTH_FLAG_KEY);
  listeners.forEach((listener) => listener());
};
export const isAuthenticated = (): boolean =>
  localStorage.getItem(AUTH_FLAG_KEY) === "true";

/** `/auth/check` 의 답을 적는다 — 이 탭의 로그인이 그대로일 때 처음 받은 것만이 이 탭의 주인이다 */
export const rememberTabAccount = (rowId: number | undefined) => {
  if (rowId != null && tabAccount == null && currentMark() === tabMark)
    tabAccount = rowId;
};

/** 지금 쿠키의 주인이 이 탭의 주인인가 — unknown 은 이 탭의 주인을 모르거나 물어보지 못했다 */
export type TabAccount = "same" | "other" | "unknown";

/** 표식이 그대로면 묻지 않는다. 묻지 못하면 던지지 않고 unknown 이다 */
export const checkTabAccount = async (
  askAccount: () => Promise<number | undefined>,
): Promise<TabAccount> => {
  const mark = currentMark();
  const loggingIn = !!mark?.startsWith(PENDING);
  if (mark === tabMark && !loggingIn) return "same";
  if (tabAccount == null) return "unknown";
  const now = await askAccount().catch(() => undefined);
  // 묻지 못했으면 앞서 확인한 대로다
  if (now == null) return accountChanged ? "other" : "unknown";
  setAccountChanged(now !== tabAccount);
  if (now !== tabAccount) return "other";
  // 로그인하는 중에는 맞추지 않는다 — 다음 쓰기가 다시 묻는다
  if (!loggingIn) tabMark = mark;
  return "same";
};

/**
 * 로그인이 끝나거나 바뀌었다 — 이 탭에서 끝났을 때, 다른 탭에서 로그아웃 · 다시 로그인했을 때(storage), 이 탭으로 돌아왔거나
 * (visibilitychange) 뒤로 가기로 되살아난 화면의 로그인이 그 사이 바뀌었을 때(pageshow) 부른다. 돌려주는 값은 그만 듣기다.
 */
export const onLoginChanged = (listener: () => void) => {
  const check = () => {
    if (!isAuthenticated() || currentMark() !== tabMark) listener();
  };
  const onStorage = ({ key }: StorageEvent) => {
    if (key === null || key === AUTH_FLAG_KEY || key === LOGIN_MARK_KEY)
      check();
  };
  const onPageShow = (e: PageTransitionEvent) => {
    if (e.persisted) check();
  };
  const onVisible = () => {
    if (document.visibilityState === "visible") check();
  };
  listeners.add(listener);
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("storage", onStorage);
  window.addEventListener("pageshow", onPageShow);
  return () => {
    listeners.delete(listener);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("pageshow", onPageShow);
  };
};
