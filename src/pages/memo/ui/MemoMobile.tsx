import { retryingFailure } from "@/shared/api";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  SearchX,
  StickyNote,
  Trash2,
} from "lucide-react";
import { FloatingActionButton } from "@/shared/ds/floating-action-button";
import { Input } from "@/shared/ds/input";
import { List, ListHeader } from "@/shared/ds/list";
import { ResultSection } from "@/shared/ds/result-section";
import { SwipeActions } from "@/shared/ds/swipe-actions";
import {
  TopNavigation,
  TopNavigationBackButton,
  TopNavigationTitle,
} from "@/shared/ds/top-navigation";
import { cn } from "@/shared/lib/cn";
import type { Memo } from "@/entities/memo";
import type { MemoScreen } from "../model/use-memo-screen";
import { MemoDeleteConfirm } from "./MemoDeleteConfirm";
import { MemoRow, MemoRowSkeleton } from "./MemoRow";
import { LoadingRegion } from "@/shared/ds/skeleton";
import { MemoTagChips } from "./MemoTagChips";
import { joinMeta } from "@/shared/ds/i18n";

/**
 * 메모 폰 화면(I-15 5 ~ 12) — 흰 면 하나: 상단 바(← "메모") → 밑줄형 검색칸 → 태그 칩 줄(가로로 밀림) →
 * "고정 · N" + 줄 → "모든 메모 · N" + 줄 → 떠 있는 [+](메모 추가). 띠 · 카드 · 줄 사이 선이 없고 흰 면이 화면 아래 끝까지 닿는다.
 * 줄을 밀면 [고정 / 고정 해제, 수정, 삭제] — 줄 끝 ⋮ 는 두지 않는다(좁은 목록 줄 — 10-25).
 */
export function MemoMobile({ screen }: { screen: MemoScreen }) {
  const { t } = useTranslation("memo");
  const { t: tc } = useTranslation("common");
  const [askDelete, setAskDelete] = useState<Memo | null>(null);
  const { memos, query, setQuery, pinned, others, filtered, loading, failed } =
    screen;

  const rows = (items: Memo[]) =>
    items.map((m) => (
      <SwipeActions
        key={m.rowId}
        rowLabel={m.title || t("untitled")}
        enabled
        actions={[
          {
            label: m.isPinned ? t("swipeUnpin") : t("swipePin"),
            icon: m.isPinned ? <PinOff /> : <Pin />,
            kind: "neutral",
            onSelect: () => void screen.pinOf(m),
          },
          {
            label: tc("edit"),
            icon: <Pencil />,
            kind: "primary",
            onSelect: () => screen.openEditor(m),
          },
          {
            label: tc("delete"),
            icon: <Trash2 />,
            kind: "destructive",
            onSelect: () => setAskDelete(m),
          },
        ]}
      >
        <List>
          <MemoRow memo={m} onOpen={screen.setViewing} />
        </List>
      </SwipeActions>
    ));

  // 결과(실패 · 비어 있음 · 검색 0건)를 보이는가 — 목록 · 스켈레톤이 아니다
  const result = failed || (!loading && filtered.length === 0);
  let body;
  if (failed) {
    body = (
      <ResultSection
        kind="failure"
        title={t("loadFailed")}
        description={t("loadFailedDesc")}
        primaryAction={{
          label: tc("retry"),
          onClick: () => void screen.memosQ.refetch(),
          loading: retryingFailure(screen.memosQ),
        }}
      />
    );
  } else if (loading) {
    // 화면 전체를 대신해 기다리는 첫 영역 — 5초 오래 걸림 글을 화면에 둔다(앱 memo 와 같다)
    body = (
      <LoadingRegion
        pending
        showSlowText
        noteClassName="px-global-gutter"
        fallback={[0, 1, 2, 3].map((i) => (
          <MemoRowSkeleton key={i} />
        ))}
      />
    );
  } else if (filtered.length === 0) {
    body = query ? (
      <ResultSection
        icon={<SearchX />}
        title={t("noResults")}
        description={t("noResultsHint")}
      />
    ) : (
      <ResultSection
        icon={<StickyNote />}
        title={t("noMemos")}
        description={t("noMemosHint")}
      />
    );
  } else {
    body = (
      <>
        {pinned.length > 0 && (
          <section>
            <ListHeader as="h2">
              {joinMeta([t("pin"), pinned.length])}
            </ListHeader>
            {rows(pinned)}
          </section>
        )}
        {others.length > 0 && (
          <section>
            {pinned.length > 0 && (
              <ListHeader as="h2" className="pt-x4">
                {joinMeta([t("allMemosSection"), others.length])}
              </ListHeader>
            )}
            {rows(others)}
          </section>
        )}
      </>
    );
  }

  return (
    <>
      <TopNavigation type="standard">
        <TopNavigationBackButton fallbackHref="/desk/more" />
        <TopNavigationTitle>{t("title")}</TopNavigationTitle>
      </TopNavigation>
      {/* 목록이 짧아도 흰 면이 화면 아래 끝까지 닿는다 — 아래 96 은 [+] 가 마지막 줄을 가리지 않게 하는 흰 면 안 여백(목록 · 스켈레톤만).
          세로 flex 라 결과(실패 · 메모 0 · 검색 0건 — ResultSection 이 grow)가 검색칸 · 칩 줄 아래 남은 자리의 가운데에 선다
          (groo-design result-section.md "놓인 자리의 가운데"). 검색칸 · 칩 줄 · 목록은 늘지 않아 위에 그대로 선다 */}
      <div
        data-slot="memo-phone"
        className={cn(
          "relative flex flex-1 flex-col bg-bg-layer-default",
          !result && "pb-[96px]",
        )}
      >
        {/* 검색칸은 받아 둔 메모만 거른다 — 받지 못했으면(실패) 거를 것이 없어 함께 숨긴다. 실패 안내 옆에 홀로 남지 않게 */}
        {!failed && (
          <div className="px-global-gutter pt-x1">
            <Input
              variant="underline"
              size="large"
              prefixIcon={<Search />}
              clearable
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("search")}
              aria-label={t("search")}
            />
          </div>
        )}
        {!failed && !loading && memos.length > 0 && (
          <div className="mb-x1 mt-x3">
            <MemoTagChips screen={screen} />
          </div>
        )}
        {body}
        <FloatingActionButton
          icon={<Plus />}
          aria-label={t("newMemo")}
          onClick={() => screen.openEditor({ _new: true })}
        />
      </div>
      {askDelete && (
        <MemoDeleteConfirm
          memo={askDelete}
          remove={screen.remove}
          onClose={() => setAskDelete(null)}
        />
      )}
    </>
  );
}
