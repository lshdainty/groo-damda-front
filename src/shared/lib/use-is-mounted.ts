import { useCallback, useEffect, useRef } from "react";

/**
 * 이 컴포넌트가 아직 떠 있나 — 요청이 끝난 뒤에 묻는다.
 *
 * 요청의 결과를 알리는 일(스낵바 · 이어지는 요청)은 `mutateAsync().then(…)` 에 둔다. `mutate(값, { onError })` 의 콜백은
 * 부른 컴포넌트가 사라지거나 같은 훅으로 다음 요청을 보내면 불리지 않아 실패가 조용히 없어진다. 대신 `then` 은 화면이 닫힌
 * 뒤에도 불리므로, **화면을 닫거나 옮기는 일**(`onClose` · `navigate`)은 이 훅으로 떠 있을 때만 한다 — 그 사이 연 다른
 * 화면을 닫지 않게.
 */
export function useIsMounted(): () => boolean {
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return useCallback(() => mounted.current, []);
}
