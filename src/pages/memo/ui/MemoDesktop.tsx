import { useId } from "react";
import { retryingFailure } from "@/shared/api";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Plus, Search, SearchX, StickyNote } from "lucide-react";
import { Button } from "@/shared/ds/button";
import { Card } from "@/shared/ds/card";
import { Input } from "@/shared/ds/input";
import {
  List,
  ListButtonItem,
  ListHeader,
  ListRadioGroup,
} from "@/shared/ds/list";
import { LoadingRegion, Skeleton } from "@/shared/ds/skeleton";
import { useWideSurface } from "@/shared/ds/overlay";
import { ResultSection } from "@/shared/ds/result-section";
import { cn } from "@/shared/lib/cn";
import { getPaletteByColor } from "@/shared/lib/groo/chart-palette";
import { PageHead } from "@/shared/ui/groo/page-head";
import { useStickyFit } from "@/shared/hooks/use-sticky-fit";
import { NO_TAG_KEY } from "../lib/memo-tags";
import type { MemoScreen } from "../model/use-memo-screen";
import { MemoRow, MemoRowSkeleton } from "./MemoRow";
import { MemoTagChips } from "./MemoTagChips";
import { joinMeta } from "@/shared/ds/i18n";

const MEMO_TAGS_PATH = "/desk/settings?section=memo-tags";

/** 검색칸 — 밑줄형 large 40(폰과 같은 부품) */
/** 검색칸 — 받아 둔 메모만 거른다. 받지 못했으면(실패) 거를 것이 없어 부르는 쪽이 그리지 않는다(실패 안내 옆에 홀로 남지 않게) */
function SearchField({ screen }: { screen: MemoScreen }) {
  const { t } = useTranslation("memo");
  return (
    <Input
      variant="underline"
      size="large"
      prefixIcon={<Search />}
      clearable
      value={screen.query}
      onChange={(e) => screen.setQuery(e.target.value)}
      placeholder={t("search")}
      aria-label={t("search")}
    />
  );
}

/**
 * 목록 본문 — "고정 · N" · "모든 메모 · N" 묶음과 줄(본문은 두 줄). 불러오는 동안 줄 자리 Skeleton, 실패 · 0건 · 검색 0건은
 * 카드 안 Result Section(medium). 줄을 누르면 상세 — 줄 끝 ⋮ · 밀기는 두지 않는다(고정 · 수정 · 삭제는 상세 머리 ⋮ 와 폼이 맡는다).
 */
function MemoSections({ screen }: { screen: MemoScreen }) {
  const { t } = useTranslation("memo");
  const { t: tc } = useTranslation("common");
  const { pinned, others, filtered, loading, failed, query } = screen;
  const pinnedId = useId();
  if (failed)
    return (
      <ResultSection
        kind="failure"
        size="medium"
        // 고정한 메모가 없으면 이 카드에 제목이 없다. 주지 않으면 왼쪽 칸의 "태그" 제목을 집는다
        titleId={pinnedId}
        title={t("loadFailed")}
        description={t("loadFailedDesc")}
        primaryAction={{
          label: tc("retry"),
          onClick: () => void screen.memosQ.refetch(),
          loading: retryingFailure(screen.memosQ),
        }}
      />
    );
  // 화면 전체를 대신해 기다리는 첫 영역 — 5초 오래 걸림 글을 화면에 둔다(앱 memo 와 같다). 왼쪽 태그 줄은 부속(맨 Skeleton)
  if (loading)
    return (
      <LoadingRegion
        pending
        showSlowText
        noteClassName="px-global-gutter"
        fallback={[0, 1, 2, 3].map((i) => (
          <MemoRowSkeleton key={i} />
        ))}
      />
    );
  if (filtered.length === 0)
    return query ? (
      <ResultSection
        size="medium"
        icon={<SearchX />}
        title={t("noResults")}
        description={t("noResultsHint")}
      />
    ) : (
      // 넓은 화면엔 떠 있는 + 가 없다 — 안내는 제목 줄의 [메모 추가] 를 가리킨다. 버튼은 제목 줄에 있어 결과에 또 두지 않는다
      // (프리셋 관리 데스크톱과 같다). 폰 안내(noMemosHint)는 오른쪽 아래 + 를 가리킨다
      <ResultSection
        size="medium"
        icon={<StickyNote />}
        title={t("noMemos")}
        description={t("noMemosHintDesktop")}
      />
    );
  return (
    <>
      {pinned.length > 0 && (
        <section>
          <ListHeader as="h2" id={pinnedId}>
            {joinMeta([t("pin"), pinned.length])}
          </ListHeader>
          <List>
            {pinned.map((m) => (
              <MemoRow
                key={m.rowId}
                memo={m}
                bodyLines={2}
                onOpen={screen.setViewing}
              />
            ))}
          </List>
        </section>
      )}
      {others.length > 0 && (
        <section>
          {pinned.length > 0 && (
            <ListHeader as="h2" className="pt-x4">
              {joinMeta([t("allMemosSection"), others.length])}
            </ListHeader>
          )}
          <List>
            {others.map((m) => (
              <MemoRow
                key={m.rowId}
                memo={m}
                bodyLines={2}
                onOpen={screen.setViewing}
              />
            ))}
          </List>
        </section>
      )}
    </>
  );
}

/** 1280 이상 왼쪽 칸의 태그 줄 — 하나 고르기(`role="radio"`), 고른 줄은 강조 바탕 + 이름 700. 칩 줄과 같은 상태 하나 */
function TagRail({ screen }: { screen: MemoScreen }) {
  const { t } = useTranslation("memo");
  const { tagFilter, setTagFilter, chips, memos, tagColors } = screen;
  const rows = [
    { key: "all", label: t("all"), count: memos.length, dot: undefined },
    ...chips.map((c) => ({
      key: c.key,
      label: c.key === NO_TAG_KEY ? t("noTag") : c.key,
      count: c.count,
      dot:
        c.key === NO_TAG_KEY
          ? "var(--color-chart-gray)"
          : getPaletteByColor(tagColors.get(c.key)).color,
    })),
  ];
  return (
    <ListRadioGroup
      aria-label={t("tagFilter")}
      // 한 번의 Tab 으로 들어와 ↑ ↓ 로 옮기며 고른다(로빙 — 고른 줄만 Tab 멈춤)
      onKeyDown={(e) => {
        if (
          !["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft"].includes(e.key)
        )
          return;
        const items = Array.from(
          e.currentTarget.querySelectorAll<HTMLElement>("[role=radio]"),
        );
        const at = items.indexOf(document.activeElement as HTMLElement);
        if (at < 0) return;
        e.preventDefault();
        const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1;
        const next = items[(at + step + items.length) % items.length]!;
        next.focus();
        next.click();
      }}
    >
      {rows.map((r) => {
        const on = tagFilter === r.key;
        return (
          <ListButtonItem
            key={r.key}
            role="radio"
            aria-checked={on}
            highlighted={on}
            tabIndex={on ? 0 : -1}
            onClick={() => setTagFilter(r.key)}
            prefix={
              r.dot ? (
                <span
                  aria-hidden
                  className="block size-[8px] rounded-full"
                  style={{ background: r.dot }}
                />
              ) : undefined
            }
            title={<span className={cn(on && "font-bold")}>{r.label}</span>}
            suffix={
              <span className="tabular-nums text-t4 text-fg-neutral-subtle">
                {r.count}
              </span>
            }
          />
        );
      })}
    </ListRadioGroup>
  );
}

/**
 * 메모 넓은 화면(I-15 15 ~ 19, 2-B) — 제목 줄(h1 "메모" + 설명 + [메모 추가]) 아래 24, 좌우 여백 32, 본문 폭은 768 ~ 1279 최대 720 ·
 * 1280 이상 최대 1040 가운데. 1280 이상: 왼쪽 336 카드(검색칸 · "태그" + "관리" · 태그 줄, 스크롤해도 붙는다) + 사이 24 + 오른쪽 목록 카드.
 * 768 ~ 1279: 한 카드 안 검색칸 → 칩 줄 → 묶음 · 줄 — 폰과 같은 부품 · 같은 상태라 1280 을 넘나들어도 고른 태그 · 검색어가 남는다.
 * 목록과 상세를 나란히 두지 않는다 — 줄을 누르면 상세(1280 이상 대화상자 · 미만 시트).
 */
export function MemoDesktop({ screen }: { screen: MemoScreen }) {
  const { t } = useTranslation("memo");
  const wide = useWideSurface();
  const { ref: leftRef, sticky } = useStickyFit(wide);
  const showFilters =
    !screen.failed && !screen.loading && screen.memos.length > 0;

  return (
    <div
      data-slot="memo-desktop"
      className="px-[var(--layout-margin)] pb-screen-bottom pt-nav-to-title"
    >
      <div className="mx-auto w-full max-w-[var(--layout-max-low)] lg:max-w-[var(--layout-max-medium)]">
        <PageHead
          title={t("title")}
          description={t("subtitle")}
          actions={
            <Button
              variant="neutralOutline"
              size="small"
              onClick={() => screen.openEditor({ _new: true })}
            >
              <Plus />
              {t("newMemo")}
            </Button>
          }
          style={{ marginBottom: "var(--spacing-x6)" }}
        />
        {wide ? (
          <div className="grid grid-cols-[336px_minmax(0,1fr)] items-start gap-x-x6">
            <div
              ref={leftRef}
              data-slot="memo-left"
              className={cn("min-w-0", sticky && "sticky top-x5")}
            >
              <Card body="list">
                {!screen.failed && (
                  <div className="px-global-gutter pb-x2">
                    <SearchField screen={screen} />
                  </div>
                )}
                {/* 틀(검색칸 · "태그" 제목 · 관리)은 불러오는 동안에도 그리고 태그 줄 자리만 Skeleton — 메모 0건이어도 관리는 닿는다 */}
                <ListHeader as="div">
                  <h2>{t("tagsHeading")}</h2>
                  <Button
                    asChild
                    variant="ghost"
                    ghostColor="neutralMuted"
                    size="small"
                    // 링크(<a>)라 ds 머리의 `>button` 블리드가 안 닿는다 — 같은 값(오른쪽 −14 · 위아래 −8)을 직접 준다. 글 끝이 숫자 끝선에 선다
                    className="-my-x2 -mr-x3_5"
                  >
                    <Link to={MEMO_TAGS_PATH}>{t("tagsManage")}</Link>
                  </Button>
                </ListHeader>
                {screen.loading ? (
                  <div aria-busy="true">
                    {[0, 1, 2].map((i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between px-global-gutter py-x3"
                      >
                        <Skeleton text="t5" className="w-[96px]" />
                        <Skeleton text="t4" className="w-x4" />
                      </div>
                    ))}
                  </div>
                ) : (
                  showFilters && <TagRail screen={screen} />
                )}
              </Card>
            </div>
            <Card body="list" className="min-w-0">
              <MemoSections screen={screen} />
            </Card>
          </div>
        ) : (
          <Card body="list">
            {!screen.failed && (
              <div className="px-global-gutter pb-x1">
                <SearchField screen={screen} />
              </div>
            )}
            {showFilters && (
              <div className="mb-x1 mt-x3">
                <MemoTagChips screen={screen} />
              </div>
            )}
            <MemoSections screen={screen} />
          </Card>
        )}
      </div>
    </div>
  );
}
