import { lazy } from "react";

/*
 * 지연 청크(화면 · 대화상자 코드 조각) 받기 — 모든 `lazy` 는 이 래퍼를 지난다(eslint.config.js 가 react 의 `lazy` ·
 * `React.lazy` 를 막는다).
 *
 * 오프라인(navigator.onLine === false)이면 import() 를 보내지 않고 곧장 ChunkLoadError 로 거절한다. 보내면 크롬이 살아 있던
 * 연결을 붙잡아 약 8.9초 뒤에야 떨어지고(QA 2026-12-06 — 통계 8.94초 · 더치페이 8.91초, 예전 쓰기 요청이 매달리던 것과 같은
 * 값), 그동안 주소만 바뀌고 화면은 이전 화면 그대로라 기다린다는 표시도 없다. 곧장 거절하면 화면 경계(app/router/
 * RouteErrorBoundary)가 바로 "문제가 생겼어요" + [다시 시도] 를 보이고, [다시 시도] 는 망을 약 3초 기다렸다가 돌아오면
 * 새로 고친다. 온라인에서 난 실패(새 배포로 옛 조각 404)는 지금처럼 import() 가 거절하고 경계 · vite:preloadError 가 한 번
 * 새로 고친다(app/chunk-reload.ts).
 *
 * 오류 이름은 ChunkLoadError 다 — 판정은 app/chunk-reload.ts 의 isChunkLoadError 한 곳이고, 그 판정이 이름으로도 가른다.
 */

/** 오프라인이라 지연 청크를 받으러 가지 않았다 */
export class OfflineChunkError extends Error {
  constructor() {
    super("Failed to fetch dynamically imported module (offline)");
    this.name = "ChunkLoadError";
  }
}

const offline = (): boolean =>
  typeof navigator !== "undefined" && navigator.onLine === false;

/** 지연 청크를 받는다 — 오프라인이면 보내지 않고 곧장 거절한다 */
export function loadChunk<T>(load: () => Promise<T>): Promise<T> {
  if (offline()) return Promise.reject(new OfflineChunkError());
  return load();
}

/** `React.lazy` 대신 쓴다 — 받기가 loadChunk 를 지난다(타입은 React.lazy 그대로) */
export const lazyChunk: typeof lazy = (load) => lazy(() => loadChunk(load));
