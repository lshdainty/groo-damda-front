import * as React from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";

import { ResultSection } from "@/shared/ds/result-section";
import { LOADING_TIMING } from "@/shared/ds/skeleton";

import {
  isChunkLoadError,
  isChunkReloadPending,
  isOffline,
  reloadDocument,
  reloadOnceForStaleChunk,
} from "../chunk-reload";

/*
 * 화면 경계 — 화면이 그리다 멈추면 빈 화면 대신 "문제가 생겼어요" + [다시 시도](result-section.md "찾을 수 없는 페이지 · 화면
 * 오류"). 경계가 없으면 React 는 잡히지 않은 오류에 루트를 통째로 내려 #root 가 빈다(QA 2026-11-17 web_dt_after_close3).
 *
 * 새 배포로 옛 화면 코드 조각을 못 받은 오류는 먼저 한 번 새로 고친다(chunk-reload.ts) — 고치는 동안은 빈 틀(높이만)이다.
 * [다시 시도] 는 문서를 새로 받는다 — 같은 트리를 다시 그리면 같은 조각 · 같은 오류로 또 멈춘다.
 * 다른 주소로 옮기면(resetKey) 경계를 풀어 그 화면을 그린다.
 *
 * 조각 받기 실패는 엔진마다 글이 다르다(Safari "Importing a module script failed." · 크롬 "Failed to fetch dynamically imported
 * module" · 파이어폭스 "error loading dynamically imported module" · 이름 ChunkLoadError) — 판정은 chunk-reload.ts 의
 * isChunkLoadError 한 곳이고, 새로 고침 표식(10초)도 vite:preloadError 와 같은 것을 쓴다.
 *
 * 라우터 밖(앱 맨 위의 알림 · 스낵바 자리 등)에서 멈춰도 루트가 통째로 내려가지 않게 같은 경계를 앱 맨 위에도 둔다(AppErrorBoundary).
 *
 * 경계는 둘이다 — 셸 안(본문 자리, ShellContentBoundary)과 셸 밖(RouteErrorBoundary). 셸(사이드바 · 머리 · 탭 바) 안에서 그리는 화면이
 * 멈추면 본문 자리에만 실패를 보이고 셸은 그대로 둔다 — 사이드바 · 탭 바로 다른 화면에 갈 수 있다(디자인시스템 판정 2026-12-07,
 * 오프라인에서 받아 둔 적 없는 화면을 연 때가 대표다). 셸 자체가 멈추면(셸 조각 · 로그인 · 해지 화면처럼 셸 없는 화면) 바깥 경계가
 * 화면 전체에 보인다.
 *
 * 오프라인이면 새로 고치지 않는다 — 받아 둔 적 없는 화면 조각을 오프라인에서 못 받은 것은 새 배포 탓이 아니고, 새로 고치면 문서도 못
 * 받아 브라우저 오류 화면(크롬 공룡)이 떠 앱을 잃는다(QA 2026-12-06). 곧장 실패 + [다시 시도] 를 보인다. [다시 시도] 도 오프라인이면
 * 새로 고치지 않고 망을 기다린다 — 불러오기 시간표처럼 약 3초(skeleton.md "연결이 없으면", region.offlineTimeout) 안에 망이 돌아오면
 * 새로 고치고(그 화면이 열린다), 아니면 실패 그대로 둔다.
 */

/** [다시 시도] — 온라인이면 문서를 새로 받고, 오프라인이면 약 3초 망을 기다렸다가 돌아오면 새로 받는다 */
function useRetryWhenOnline(): { retry: () => void; waiting: boolean } {
  const [waiting, setWaiting] = React.useState(false);
  const stopRef = React.useRef<(() => void) | null>(null);
  React.useEffect(() => () => stopRef.current?.(), []);
  const retry = () => {
    if (!isOffline()) {
      reloadDocument();
      return;
    }
    if (stopRef.current) return;
    setWaiting(true);
    const stop = () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", onOnline);
      stopRef.current = null;
    };
    const onOnline = () => {
      stop();
      reloadDocument();
    };
    const timer = window.setTimeout(() => {
      stop();
      setWaiting(false);
    }, LOADING_TIMING.offlineTimeout);
    window.addEventListener("online", onOnline);
    stopRef.current = stop;
  };
  return { retry, waiting };
}

/** 경계가 놓인 자리 — 화면 전체(셸 밖)면 화면 높이를, 본문 자리(셸 안)면 본문의 남는 높이를 채운다 */
type Place = "screen" | "content";
const FILL: Record<Place, string> = {
  screen: "min-h-dvh",
  content: "flex-1",
};

function ScreenError({ place, head }: { place: Place; head?: boolean }) {
  const { t } = useTranslation("common");
  const { retry, waiting } = useRetryWhenOnline();
  return (
    <div
      data-slot="route-error"
      data-place={place}
      className={`flex flex-col ${FILL[place]}`}
    >
      <ResultSection
        kind="failure"
        // 셸이 남긴 하위 화면 머리가 화면 제목(h1)이면 실패는 그 아래 머리말이다
        as={head ? "h2" : "h1"}
        title={t("screenError")}
        description={t("loadFailedDesc")}
        // 화면 오류는 질의 실패가 아니다 — 연결 없음 설명으로 바꾸지 않는다(이 자리의 연결 없음 글은 따로 정한다)
        offlineDescription={false}
        primaryAction={{
          label: t("retry"),
          onClick: retry,
          loading: waiting,
        }}
      />
    </div>
  );
}

type Props = {
  resetKey: string;
  place: Place;
  /** 실패를 보일 때 그 위에 남길 머리(폰 하위 화면의 ← + 제목) — 셸이 정해 넘긴다 */
  head?: React.ReactNode;
  children: React.ReactNode;
};
type State = { failed: boolean; reloading: boolean };

class Boundary extends React.Component<Props, State> {
  state: State = { failed: false, reloading: false };

  static getDerivedStateFromError(error: unknown): State {
    // 조각 받기 실패면 새로 고칠 참이라 빈 틀부터 — 고칠 수 없으면 componentDidCatch 가 실패로 바꾼다.
    // 오프라인이면 새로 고치지 않으므로 곧장 실패다(빈 틀이 번쩍이지 않게)
    return { failed: true, reloading: isChunkLoadError(error) && !isOffline() };
  }

  componentDidCatch(error: unknown) {
    if (!isChunkLoadError(error)) return;
    // vite:preloadError 가 이미 걸었으면 그대로 기다린다 — 최근에 고쳤는데 또 실패거나 오프라인이면 실패를 보인다
    if (!isChunkReloadPending() && !reloadOnceForStaleChunk()) {
      this.setState({ reloading: false });
    }
  }

  componentDidUpdate(prev: Props) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) {
      this.setState({ failed: false, reloading: false });
    }
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const { head, place } = this.props;
    return (
      <>
        {head}
        {this.state.reloading ? (
          <div data-slot="route-loading" className={FILL[place]} />
        ) : (
          <ScreenError place={place} head={head != null} />
        )}
      </>
    );
  }
}

/** 앱 맨 위에 둔다 — 라우터 밖에서 멈춘 것을 받는다. 주소를 모르므로 풀지 않는다([다시 시도] 는 문서를 새로 받는다) */
export function AppErrorBoundary({ children }: { children: React.ReactNode }) {
  return (
    <Boundary resetKey="app" place="screen">
      {children}
    </Boundary>
  );
}

/** 라우터 안 · 셸 밖에 둔다 — 셸 자체(셸 조각)와 셸 없는 화면이 멈춘 것을 받는다. 주소가 바뀌면 경계를 푼다 */
export function RouteErrorBoundary({
  children,
}: {
  children: React.ReactNode;
}) {
  const { pathname } = useLocation();
  return (
    <Boundary resetKey={pathname} place="screen">
      {children}
    </Boundary>
  );
}

/**
 * 셸 안 본문 자리에 둔다 — 셸이 그리는 화면이 멈추면 본문 자리에만 실패를 보이고 사이드바 · 머리 · 탭 바는 그대로 둔다.
 * 폰 하위 화면(탭 바 없이 화면이 제 ← 머리를 그리는 곳)은 그 머리도 화면 조각이 그리므로, 셸이 넘긴 머리(head)를 실패 위에
 * 남긴다 — 1280 이상에서 사이드바 · 머리가 남는 것과 같은 원리다(디자인시스템 판정 안 A, result-section.md).
 * 주소가 바뀌면 경계를 푼다(사이드바 · 탭 바 · ← 로 다른 화면에 가면 그 화면을 그린다)
 */
export function ShellContentBoundary({
  head,
  children,
}: {
  head?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { pathname } = useLocation();
  return (
    <Boundary resetKey={pathname} place="content" head={head}>
      {children}
    </Boundary>
  );
}
