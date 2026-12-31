import { loadFailed } from "@/shared/api";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Trans, useTranslation } from "react-i18next";
import { ReceiptText } from "lucide-react";
import { Button } from "@/shared/ds/button";
import { Callout } from "@/shared/ds/callout";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogCancel,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
} from "@/shared/ds/dialog";
import { ListCheckGroup, ListCheckItem } from "@/shared/ds/list";
import { cn } from "@/shared/lib/cn";
import { useLeaveConfirm } from "@/shared/ds/alert-dialog";
import { useWideSurface } from "@/shared/ds/overlay";
import { ResultSection } from "@/shared/ds/result-section";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@/shared/ds/segmented-control";
import { LoadingRegion, Skeleton } from "@/shared/ds/skeleton";
import {
  TopNavigation,
  TopNavigationBackButton,
  TopNavigationTitle,
  useScreenTitle,
} from "@/shared/ds/top-navigation";
import { BandFailure } from "@/shared/ui/groo/band-parts";
import { ParentLink } from "@/shared/ui/groo/parent-link";
import { PageFooter } from "@/shared/ui/groo/page-footer";
import { PageHead } from "@/shared/ui/groo/page-head";
import { useRegisterLeaveGuard } from "@/shared/ui/groo/leave-guard-context";
import { won, useMasked } from "@/shared/lib/groo/money-text";
import { formatDateRangeParts } from "@/shared/lib/date";
import { DateRangeText, META_SEPARATOR } from "@/shared/ds/i18n";
import { useSaveFailureText } from "@/shared/lib/save-failure-text";
import type { ExpenseType } from "@/entities/expense";
import { groupCheck, toggleGroup } from "../lib/fixed-groups";
import { useFixedBulk, type FixedBulkTarget } from "../model/useFixedBulk";
import { useScrollToError } from "../model/useScrollToError";
import { withJoiners } from "@/shared/ds/i18n";

/**
 * 거래를 고정으로 정리하는 화면 — 주소 `/desk/stats/fixed`(I-wrap-b1 δ 1).
 * 1280 미만(폰 + 768 ~ 1279)은 주소가 있는 페이지, 1280 이상은 통계 위에 뜨는 Dialog 다(bottom-sheet.md:99 · 215 "처음부터 긴 내용은
 * 페이지로", dialog.md:3 1280 이상 대화상자). 같은 거래 묶음을 한 줄로 묶어 한 번에 고르고, 돈 · 잔액은 안 움직이고 통계의 분류만 바뀐다.
 *
 * 고른 것(종류 · 방향 · 체크)은 이 컴포넌트 하나가 든다 — 폭이 768 · 1280 을 넘나들어 페이지 ↔ 대화상자가 바뀌어도 읽기만 한다.
 * 입력 폼이다(dialog.md:84 · 111) — 처음과 다르게 골랐으면 닫기 전에 "작성한 내용이 사라져요" 를 묻는다(대화상자의 모든 닫는 길 ·
 * 페이지의 ← · "‹ 통계"). 적용 중(busy)에는 어느 닫는 길(← · 취소 · Esc · 바깥 · 사이드바 · 탭 바)도 받지 않고 본문도 입력을
 * 받지 않는다(B2b) — 기기 뒤로 가기는 막을 수 없어, 떠난 뒤에 응답이 오면 스낵바 한 문장으로 알린다(성공 · 실패 · 확인 못 함, useFixedBulk).
 */
export function FixedBulk({
  mobile,
  startDate,
  endDate,
  onClose,
}: {
  /** 폰 셸(768 미만) — 페이지의 머리가 상단 바냐 제목 줄이냐를 가른다 */
  mobile: boolean;
  /** "YYYY-MM-DD" — 통계 화면에서 고른 기간 */
  startDate: string;
  endDate: string;
  onClose: () => void;
}) {
  const wide = useWideSurface();
  const { t } = useTranslation("stats");
  const { t: tc } = useTranslation("common");
  const bulk = useFixedBulk({ startDate, endDate, onClose });
  const { mut, picked, apply, dirty } = bulk;
  const busy = mut.isPending;
  // 사이드바 · 탭 바로 떠나는 길도 받지 않는다 — 가드가 아무것도 하지 않는다(맡겨 두기만 해도 새로 고침 · 탭 닫기에 확인창이 뜬다)
  useRegisterLeaveGuard(busy ? () => {} : null);
  const sft = useSaveFailureText();
  const errorRef = useScrollToError<HTMLDivElement>(mut.isError, mut.error);
  const descId = useId();
  // 목록 이름은 표면의 제목(대화상자 · 상단 바 · 화면 머리) — 같은 글을 목록에 aria-label 로 두 번 두지 않는다(list.md ARIA)
  const titleId = useId();
  // 1280 이상: 닫으면 초점은 연 단추로(dialog.md:179). 열림이 주소라 대화상자가 통째로 내려가 Radix 의 되돌리기가 닿지 않는다 —
  // 열릴 때 초점이 있던 곳을 기억했다가 내려갈 때 돌려놓는다. 주소로 바로 들어왔으면 기억할 곳이 없다
  const [opener] = useState(() => {
    const a = document.activeElement;
    return a instanceof HTMLElement && a !== document.body ? a : null;
  });
  const wideNow = useRef(wide);
  useEffect(() => {
    wideNow.current = wide;
  });
  useEffect(
    () => () => {
      if (!wideNow.current || !opener) return;
      requestAnimationFrame(() => {
        if (opener.isConnected) opener.focus({ preventScroll: true });
      });
    },
    [opener],
  );
  // 페이지의 ← · "‹ 통계" 도 대화상자와 같은 질문을 한다 — 처음과 다르게 골랐으면 "작성한 내용이 사라져요"(저장 중에는 묻지도 닫지도 않는다)
  const pageRef = useRef<HTMLDivElement>(null);
  const leaving = useLeaveConfirm({
    dirty,
    leave: onClose,
    contentRef: pageRef,
    busy,
  });
  const leave = () => {
    leaving.request();
  };
  const applyLabel = mut.isError
    ? tc("retry")
    : t("fixed.bulk.apply", { count: picked.size });

  const content = (
    <FixedBulkBody
      bulk={bulk}
      startDate={startDate}
      endDate={endDate}
      errorText={sft(mut.error, t("fixed.bulk.failed"))}
      errorRef={errorRef}
      padded={!wide && mobile}
      descId={descId}
      titleId={titleId}
    />
  );

  if (wide) {
    // 입력 폼이다(dialog.md:84 · 111) — 바닥 [취소] [N건 적용], 머리 X 없음, 바깥 누르기는 무시, Esc = 취소.
    // 처음과 다르게 골랐으면 어느 길이든 닫기 전에 묻고, 적용 중에는 어느 길도 받지 않는다(Dialog 가 맡는다)
    return (
      <ResponsiveDialog
        open
        form
        dirty={dirty}
        busy={busy}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
      >
        <ResponsiveDialogContent
          title={<span id={titleId}>{t("fixed.bulk.title")}</span>}
          aria-describedby={descId}
        >
          <ResponsiveDialogBody scrollFog>{content}</ResponsiveDialogBody>
          <ResponsiveDialogFooter>
            <ResponsiveDialogCancel>{tc("cancel")}</ResponsiveDialogCancel>
            <Button loading={busy} disabled={picked.size === 0} onClick={apply}>
              {applyLabel}
            </Button>
          </ResponsiveDialogFooter>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    );
  }

  const footer = (
    <PageFooter
      className={cn(
        "sticky bottom-0 mt-auto pb-[max(var(--spacing-x4),env(safe-area-inset-bottom))]",
        // 폰은 흰 면 위, 768 ~ 1279 는 바닥(basement) 위다 — 머리 · 본문과 같은 가장자리
        mobile ? "bg-bg-layer-default" : "bg-bg-layer-basement px-0",
      )}
    >
      <Button
        type="button"
        size="large"
        className="w-full"
        loading={busy}
        disabled={picked.size === 0}
        onClick={apply}
      >
        {applyLabel}
      </Button>
    </PageFooter>
  );

  // 적용 중에는 본문이 입력을 받지 않는다(대화상자의 busy 와 같게) — 고른 것이 응답 중에 바뀌어 다시 시도가 다른 묶음을 보내는 일이 없다
  const body = (
    <div inert={busy || undefined} className="flex flex-col">
      {content}
    </div>
  );

  if (mobile) {
    return (
      <>
        <PageTitle />
        <TopNavigation type="standard">
          <TopNavigationBackButton fallbackHref="/desk/stats" onClick={leave} />
          <TopNavigationTitle id={titleId}>
            {t("fixed.bulk.title")}
          </TopNavigationTitle>
        </TopNavigation>
        <div
          ref={pageRef}
          tabIndex={-1}
          data-slot="fixed-bulk-page"
          className="flex flex-1 flex-col bg-bg-layer-default outline-none"
        >
          {body}
          {footer}
        </div>
        {leaving.node}
      </>
    );
  }
  // 768 ~ 1279 — 한 칸 720 가운데, "‹ 통계" → 제목 줄 → 본문 (자산 상세와 같은 틀)
  return (
    <div
      ref={pageRef}
      tabIndex={-1}
      data-slot="fixed-bulk-page"
      className="px-[var(--layout-margin)] pb-screen-bottom pt-nav-to-title outline-none"
    >
      <PageTitle />
      <div className="mx-auto flex w-full max-w-[var(--layout-max-low)] flex-col">
        <div className="mb-x1">
          <ParentLink
            to="/desk/stats"
            label={t("fixed.bulk.parent")}
            onClick={(e) => {
              // Ctrl · ⌘ · Shift · Alt · 가운데 누르기는 브라우저에 맡긴다(새 탭으로 열 수 있게)
              if (
                e.metaKey ||
                e.ctrlKey ||
                e.shiftKey ||
                e.altKey ||
                e.button !== 0
              )
                return;
              e.preventDefault();
              leave();
            }}
          />
        </div>
        <PageHead
          style={{ marginBottom: "var(--spacing-x4)" }}
          title={t("fixed.bulk.title")}
          titleId={titleId}
        />
        {body}
        {footer}
      </div>
      {leaving.node}
    </div>
  );
}

/** 페이지일 때만 문서 제목을 이 화면 이름으로 — 대화상자는 통계 위라 통계 제목이 그대로다 */
function PageTitle() {
  const { t } = useTranslation("stats");
  useScreenTitle(t("fixed.bulk.title"));
  return null;
}

function FixedBulkBody({
  bulk,
  startDate,
  endDate,
  errorText,
  errorRef,
  padded,
  descId,
  titleId,
}: {
  bulk: ReturnType<typeof useFixedBulk>;
  startDate: string;
  endDate: string;
  errorText: string;
  errorRef: React.RefObject<HTMLDivElement | null>;
  /** 페이지는 좌우 24 를 본문이 준다(대화상자 본문은 스스로 가진다) */
  padded: boolean;
  /** 설명 문단 id — 대화상자의 aria-describedby */
  descId: string;
  /** 표면 제목 id — 거래 묶음 목록의 이름(aria-labelledby) */
  titleId: string;
}) {
  const { t } = useTranslation("stats");
  const {
    kind,
    setKind,
    target,
    setTarget,
    picked,
    setPicked,
    q,
    mut,
    groups,
  } = bulk;
  // 묶음 합계는 고른 종류의 거래 금액이다 — 그 종류 가리기도 따른다(사용자 결정 12-30, 금액마다 제 종류를 따르는 한 규칙)
  const mask = useMasked(
    "stats.fixed",
    kind === "INCOME" ? "income" : "expense",
  );
  const px = padded ? "px-x6" : "";
  // 거래를 받지 못했다 — 지출 · 수입 / 고정 · 변동 고르기는 이 목록만 바꾸므로 함께 걷는다(실패 한 벌 + [다시 시도] 만)
  const failed = loadFailed(q);
  let list: ReactNode;
  // 실패가 먼저다 — 실패 자리에서 다시 받는 동안(isLoading)도 실패 그대로 + 버튼 로딩
  if (failed) {
    // 실패는 빈 목록이 아니다 — 불러오지 못했다고 말하고 그 자리 [다시 시도]. 서버 글은 그리지 않는다
    list = (
      <div className={px}>
        <BandFailure title={t("fixed.bulk.loadFailed")} query={q} />
      </div>
    );
  } else if (q.isLoading) {
    // 실제 줄과 같은 체크 줄(같은 최소 높이 · 여백) 안에 글 자리만 스켈레톤 — 100% 에서는 실제 줄과 높이가 같고 큰 글자에서는
    // 함께 커진다. 체크는 틀이라 막힌 칸으로 그린다(skeleton.md "틀은 먼저, 데이터 자리만 스켈레톤").
    // 화면 전체를 대신해 기다리는 첫 영역 — 5초 오래 걸림 글을 화면에 둔다(앱 fixed_bulk 와 같다)
    list = (
      <LoadingRegion
        pending
        showSlowText
        noteClassName="px-x6"
        fallback={
          <ListCheckGroup aria-labelledby={titleId}>
            {[0, 1, 2, 3].map((i) => (
              <ListCheckItem
                key={i}
                disabled
                title={<Skeleton text="t5" className="w-[160px] max-w-full" />}
                detail={<Skeleton text="t3" className="w-[200px] max-w-full" />}
              />
            ))}
          </ListCheckGroup>
        }
      />
    );
  } else if (groups.length === 0) {
    list = (
      <ResultSection
        kind="empty"
        size="medium"
        icon={<ReceiptText />}
        title={t("fixed.bulk.empty")}
      />
    );
  } else {
    list = (
      <ListCheckGroup aria-labelledby={titleId}>
        {groups.map((g) => {
          const allFixed = g.fixedCount === g.count;
          const someFixed = g.fixedCount > 0 && !allFixed;
          const badge = allFixed
            ? t("fixed.bulk.badgeAll")
            : someFixed
              ? t("fixed.bulk.badgeSome", {
                  fixed: g.fixedCount,
                  count: g.count,
                })
              : null;
          return (
            <ListCheckItem
              key={g.key}
              title={g.name}
              detail={
                <>
                  {t("fixed.bulk.groupSub", { count: g.count })}
                  {META_SEPARATOR}
                  {withJoiners(mask(won(g.total)))}
                  {badge && (
                    <span className="font-bold text-fg-brand">
                      {META_SEPARATOR}
                      {badge}
                    </span>
                  )}
                </>
              }
              checked={groupCheck(g, picked)}
              onCheckedChange={(c) =>
                setPicked(toggleGroup(g, picked, c === true))
              }
            />
          );
        })}
      </ListCheckGroup>
    );
  }
  return (
    <div className="flex flex-col">
      {mut.isError && (
        // 적용이 실패했다 — 폼 맨 위 critical Callout(고정 문구), 폼은 열린 채 · 고른 것 그대로. 본문이 스크롤되므로 맨 위로 올린다
        <div ref={errorRef} className={`${px} pt-x2 pb-x2`}>
          <Callout tone="critical" role="alert">
            {errorText}
          </Callout>
        </div>
      )}
      <p
        id={descId}
        className={`m-0 ${px} pt-x2 text-t3 text-fg-neutral-muted`}
      >
        {/* 기간은 날짜 구간 — 구간 기호 뒤에서 먼저 줄을 바꾼다(ds DateRangeText — DESIGN.md 2859) */}
        <Trans
          t={t}
          i18nKey="fixed.bulk.desc"
          components={{ range: <BulkRange from={startDate} to={endDate} /> }}
        />
      </p>
      {!failed && (
        <div className={`flex flex-col gap-x2_5 ${px} pt-x4`}>
          <SegmentedControl
            aria-label={t("fixed.trend.kindAria")}
            value={kind}
            onValueChange={(v) => setKind(v as ExpenseType)}
          >
            <SegmentedControlItem value="EXPENSE">
              {t("fixed.kind.expense")}
            </SegmentedControlItem>
            <SegmentedControlItem value="INCOME">
              {t("fixed.kind.income")}
            </SegmentedControlItem>
          </SegmentedControl>
          <SegmentedControl
            aria-label={t("fixed.bulk.targetAria")}
            value={target}
            onValueChange={(v) => setTarget(v as FixedBulkTarget)}
          >
            <SegmentedControlItem value="fixed">
              {t("fixed.bulk.toFixed")}
            </SegmentedControlItem>
            <SegmentedControlItem value="variable">
              {t("fixed.bulk.toVariable")}
            </SegmentedControlItem>
          </SegmentedControl>
        </div>
      )}
      <div className={failed ? "pt-x4 pb-x4" : "pt-x3 pb-x4"}>{list}</div>
    </div>
  );
}

/** 설명 문장 속 기간 — ds 날짜 구간(앞 날짜+기호 · 끊을 자리 · 뒤 날짜). 문장(Trans)의 `<range/>` 자리에 들어간다 */
function BulkRange({ from, to }: { from: string; to: string }) {
  const parts = formatDateRangeParts(from, to);
  return parts ? <DateRangeText start={parts.start} end={parts.end} /> : null;
}
