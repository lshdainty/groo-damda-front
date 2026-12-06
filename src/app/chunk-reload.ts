/*
 * 새 배포 직후 옛 화면 코드 조각(지연 청크) 받기 실패를 한 번 새로 고침으로 푼다.
 *
 * 화면마다 코드를 따로 받는다(router/routes.tsx 의 lazy). 배포가 끝나면 서버에는 새 해시의 조각만 있어, 배포 전에 연 탭이
 * 아직 받지 않은 화면으로 옮기면 옛 이름의 조각이 404 다 — "Importing a module script failed."(Safari) ·
 * "Failed to fetch dynamically imported module"(크롬). 잡는 곳이 없으면 React 가 루트를 통째로 내려 #root 가 비고 흰 화면이
 * 된다(QA 2026-11-17 web_dt_after_close3 — 배포 dfe45d5e 직후).
 *
 * Vite 는 조각 받기에 실패하면 window 에 `vite:preloadError` 를 쏜다 — 새 index.html 을 받도록 한 번 새로 고친다. 미리 받기
 * (modulepreload · CSS)만이 아니라 조각 자체의 import() 가 거절돼도 쏜다 — 빌드가 화면마다 import() 를 __vitePreload 로 감싸고 그
 * 안이 `baseModule().catch(handlePreloadError)` 다(vite 8.3.8 dist/node/chunks/node.js 의 preload · 우리 빌드 산출물에서 확인).
 * Safari 가 import() 를 TypeError("Importing a module script failed.")로 거절해도 이 길을 탄다. 감싸지 않은 import() 나
 * Vite 밖에서 난 실패는 화면 경계 · 앱 경계가 같은 판정(isChunkLoadError)으로 받아 같은 표식으로 한 번만 고친다. 고친 뒤에도
 * 또 실패하면(서버가 정말 아픈 경우) 다시 고치지 않는다 — 고친 시각을 sessionStorage 에 남겨 RELOAD_WINDOW 안에서는 한 번만.
 * 그때는 오류가 화면 경계(router/RouteErrorBoundary)까지 가서 "문제가 생겼어요" + [다시 시도] 로 보인다.
 *
 * 오프라인(navigator.onLine === false)이면 새로 고치지 않는다 — 받아 둔 적 없는 화면으로 오프라인에서 옮기면 조각을 못 받는 게
 * 당연하고, 새로 고치면 문서도 못 받아 브라우저 오류 화면(크롬 공룡)이 떠 앱을 잃는다(QA 2026-12-06). 그 자리에 화면 경계의 실패 +
 * [다시 시도] 를 보이고, 다시 시도는 망이 돌아온 뒤에 새로 고친다(RouteErrorBoundary). 새 배포로 조각 이름이 바뀐 것(온라인 404)은
 * 그대로 한 번 새로 고친다. 오프라인에서는 조각을 받으러 가지도 않는다 — 앱의 모든 지연 조각은 shared/lib/lazy-chunk 의
 * lazyChunk 로 받고, 그것이 import() 를 보내지 않고 곧장 ChunkLoadError 로 거절한다(보내면 크롬이 살아 있던 연결을 붙잡아 약
 * 8.9초 동안 이전 화면 그대로였다 — QA 2026-12-06).
 */
const RELOADED_AT = "groo:chunk-reload-at";
const RELOAD_WINDOW = 10_000;

let reloading = false;

// 엔진마다 글이 다르다 — Safari "Importing a module script failed." · 크롬 "Failed to fetch dynamically imported module: <주소>" ·
// 파이어폭스 "error loading dynamically imported module: <주소>" · Vite 의 CSS 미리 받기 "Unable to preload CSS for <주소>"
const CHUNK_ERROR =
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i;

/** 지연 청크(화면 코드 조각)를 받지 못한 오류인가 — 글로 가르고, 이름이 ChunkLoadError 인 것(webpack 식 · 일부 도구)도 같다 */
export function isChunkLoadError(error: unknown): boolean {
  if (error instanceof Error && error.name === "ChunkLoadError") return true;
  const message = error instanceof Error ? error.message : String(error ?? "");
  return CHUNK_ERROR.test(message);
}

/** 문서를 새로 받는다 — 화면 경계의 [다시 시도] 가 쓴다(시험이 바꿔 낄 수 있게 한 자리) */
export function reloadDocument(): void {
  window.location.reload();
}

/** 연결이 없다고 확실한가 — 그때 새로 고치면 문서를 못 받아 앱을 잃는다 */
export const isOffline = (): boolean =>
  typeof navigator !== "undefined" && navigator.onLine === false;

/**
 * 새로 고침을 한 번 건다 — 최근(RELOAD_WINDOW) 이미 고쳤으면 걸지 않고 false. 저장소를 못 쓰면(사생활 보호 모드 등) 되풀이를
 * 막을 수 없어 고치지 않는다. 오프라인이면 걸지 않고 false(표식도 남기지 않는다 — 망이 돌아온 뒤 옛 조각이면 그때 한 번 고친다).
 */
export function reloadOnceForStaleChunk(
  reload: () => void = () => window.location.reload(),
): boolean {
  if (isOffline()) return false;
  try {
    const last = Number(window.sessionStorage.getItem(RELOADED_AT) ?? 0);
    if (Date.now() - last < RELOAD_WINDOW) return false;
    window.sessionStorage.setItem(RELOADED_AT, String(Date.now()));
  } catch {
    return false;
  }
  reloading = true;
  reload();
  return true;
}

/** 새로 고침을 걸어 둔 참인가 — 화면 경계는 그동안 실패 대신 빈 틀을 둔다(고침 직전 실패 화면이 번쩍이지 않게) */
export function isChunkReloadPending(): boolean {
  return reloading;
}

/**
 * `vite:preloadError` 를 듣는다 — 앱 시작에 한 번. 오류는 삼키지 않는다(preventDefault 하면 import 가 undefined 로 풀려
 * 엉뚱한 TypeError 가 된다) — 화면 경계가 받아 고치는 동안 빈 틀을 둔다.
 */
export function installChunkReload(reload?: () => void): () => void {
  const onPreloadError = () => {
    if (!reloading) reloadOnceForStaleChunk(reload);
  };
  window.addEventListener("vite:preloadError", onPreloadError);
  return () => window.removeEventListener("vite:preloadError", onPreloadError);
}
