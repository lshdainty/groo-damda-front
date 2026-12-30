import { loadFailed, retryingFailure, useInfiniteListEnd } from "@/shared/api";
import { useState } from "react";
import { MessagesSquare, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/shared/ds/button";
import { InfiniteListEnd } from "@/shared/ds/infinite-list";
import { List, ListButtonItem, ListItem } from "@/shared/ds/list";
import { ResultSection } from "@/shared/ds/result-section";
import { LoadingRegion, Skeleton } from "@/shared/ds/skeleton";
import { SwipeActions } from "@/shared/ds/swipe-actions";
import { useSnackbar } from "@/shared/ds/snackbar";
import { useConfirmFail } from "@/shared/lib/confirm-fail";
import {
  formatDateLong,
  formatMonthDay,
  parseServerUtc,
  todayLocalKey,
} from "@/shared/lib/date";
import { AlertConfirm } from "@/shared/ui/groo/alert-confirm";
import {
  useAssistantHistory,
  chatMark,
  useDeleteAllAssistantConversations,
  useDeleteShownAssistantConversations,
  useDeleteAssistantConversation,
  type AssistantConversationSummary,
} from "@/features/assistant";
import { joinMeta } from "@/shared/ds/i18n";

/** 마지막 시각 — 오늘이면 "오늘", 올해면 "11월 28일", 다른 해면 표준 날짜. 서버는 오프셋 없는 [UTC] */
function lastTurnText(
  iso: string,
  today: string,
  todayLabel: string,
  now = new Date(),
): string {
  const d = parseServerUtc(iso);
  if (!d) return "";
  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  if (key === today) return todayLabel;
  return d.getFullYear() === now.getFullYear()
    ? formatMonthDay(d)
    : formatDateLong(d);
}

/**
 * 대화 목록 — 최근 순. 줄은 제목 · 마지막 시각 · 턴 수 · 닫힘(보기만), 누르면 그 대화가 열린다(← · ⋮ 없음).
 * 지우기는 확인 뒤에만(되살릴 수 없다) — 768 미만은 줄을 밀어 지우기, 그 위는 대화 안의 [이 대화 지우기].
 * 맨 위 버튼 줄은 [새 대화] · [전부 지우기].
 * 다음 쪽 — 모든 폭(768 미만 시트 · 768 시트 폭 480 · 1280 옆 패널 480)에서 목록 끝(InfiniteListEnd)이 300 안으로 오면 받는다.
 * 300 기준은 그 스크롤 상자(시트 · 패널 본문)다. 줄을 덧붙이는 [더 보기] 는 두지 않는다(pagination.md#끝없이-불러오기 — groo-design#343 · #346).
 */
export function HistoryView({
  mobile,
  onOpen,
  onNewChat,
  onDeleted,
}: {
  /** 768 미만 — 줄 밀어 지우기 */
  mobile: boolean;
  onOpen: (id: string) => void;
  onNewChat: () => void;
  /** 지운 대화 — 지금 연 대화면 새 대화로 */
  onDeleted: (id: string | null) => void;
}) {
  const { t } = useTranslation("assistant");
  const { t: tDs } = useTranslation("ds");
  const snackbar = useSnackbar();
  const confirmFail = useConfirmFail();
  const history = useAssistantHistory();
  const listEnd = useInfiniteListEnd(history);
  const del = useDeleteAssistantConversation();
  const delAll = useDeleteAllAssistantConversations();
  const delShown = useDeleteShownAssistantConversations();
  const [ask, setAsk] = useState<
    | null
    | { kind: "one"; item: AssistantConversationSummary }
    // shown — 누를 때 보이던 대화. 실패한 뒤의 [다시 시도] 는 여기까지만 지운다
    | { kind: "all"; shown: AssistantConversationSummary[] }
  >(null);

  const items = history.data?.pages.flatMap((p) => p.items) ?? [];
  const today = todayLocalKey();

  const detailOf = (c: AssistantConversationSummary) =>
    joinMeta([
      lastTurnText(c.lastTurnAt, today, t("history.today")),
      t("history.turns", { count: c.turnCount }),
      c.closed ? t("history.closed") : null,
    ]);

  const body = (() => {
    // 실패가 먼저다 — 실패에서 다시 받는 동안(isPending 도 켜진다)도 실패 그대로 + 버튼 로딩
    if (loadFailed(history))
      return (
        <ResultSection
          kind="failure"
          size="medium"
          title={t("history.loadError")}
          primaryAction={{
            label: tDs("common.retry"),
            onClick: () => void history.refetch(),
            loading: retryingFailure(history),
          }}
        />
      );
    // 화면 전체를 대신해 기다리는 첫 영역 — 5초 오래 걸림 글을 화면에 둔다 — 지난 대화 보기의 몸이 이 목록 하나다
    if (history.isPending)
      return (
        <LoadingRegion
          pending
          showSlowText
          fallback={
            <List aria-hidden>
              {[0, 1, 2, 3].map((i) => (
                <ListItem
                  key={i}
                  className="[&_[data-slot=list-content]]:px-0"
                  title={
                    <Skeleton text="t5" className="w-[200px] max-w-full" />
                  }
                  detail={
                    <Skeleton text="t3" className="w-[120px] max-w-full" />
                  }
                />
              ))}
            </List>
          }
        />
      );
    if (items.length === 0)
      return (
        <ResultSection
          size="medium"
          icon={<MessagesSquare />}
          title={t("history.empty")}
        />
      );
    return (
      <>
        <List aria-label={t("chat.history")}>
          {items.map((c) => (
            <SwipeActions
              key={c.id}
              enabled={mobile}
              rowLabel={c.title}
              actions={[
                {
                  label: t("history.delete"),
                  icon: <Trash2 />,
                  kind: "destructive",
                  onSelect: () => setAsk({ kind: "one", item: c }),
                },
              ]}
            >
              <ListButtonItem
                // 줄 여백을 걷어 글 왼끝을 [새 대화] · 보관 안내 · 스켈레톤과 맞춘다 — 줄(li)에 준다. ListButtonItem 의 className 은
                // 줄 안 단추(list-body)에 붙어, list-content 를 찾는 이 규칙이 맞는 대상이 없었다(줄이 24 들어가고 받는 순간 24 밀림)
                rootProps={{ className: "[&_[data-slot=list-content]]:px-0" }}
                title={c.title}
                detail={detailOf(c)}
                onClick={() => onOpen(c.id)}
              />
            </SwipeActions>
          ))}
        </List>
        <InfiniteListEnd
          {...listEnd}
          // 한 쪽으로 끝나는 짧은 목록에는 끝 글을 두지 않는다(infinite-list end)
          className={
            !history.hasNextPage && (history.data?.pages.length ?? 0) < 2
              ? "hidden"
              : undefined
          }
        />
      </>
    );
  })();

  return (
    <div className="flex flex-col gap-x5" data-slot="assistant-history">
      <div className="flex flex-wrap gap-x2">
        <Button variant="neutralWeak" size="small" onClick={onNewChat}>
          {t("chat.newChat")}
        </Button>
        {items.length > 0 && (
          <Button
            variant="ghost"
            ghostColor="critical"
            size="small"
            onClick={() => setAsk({ kind: "all", shown: items })}
          >
            {t("history.deleteAll")}
          </Button>
        )}
      </div>
      {body}
      <p className="m-0 text-t3 text-fg-neutral-subtle">
        {t("history.retention")}
      </p>
      {ask && (
        <AlertConfirm
          title={
            ask.kind === "all"
              ? t("history.deleteAllTitle")
              : t("history.deleteTitle")
          }
          message={t("history.deleteDesc")}
          confirmLabel={t("history.delete")}
          cancelLabel={t("history.cancel")}
          onConfirm={async () => {
            if (ask.kind === "all") {
              await delAll.mutateAsync();
              onDeleted(null);
              snackbar.show({ message: t("history.deletedAll") });
            } else {
              await del.mutateAsync(ask.item.id);
              onDeleted(ask.item.id);
              snackbar.show({ message: t("history.deleted") });
            }
          }}
          onError={(error) => {
            const target = ask;
            const mark = chatMark();
            confirmFail({
              message: t("history.deleteFailed"),
              error,
              retry: async () => {
                if (target.kind === "one")
                  return del.mutateAsync(target.item.id);
                const result = await delShown.mutateAsync({
                  shown: target.shown,
                  mark,
                });
                // 띠가 뜬 뒤 전체 지우기가 이미 성공했으면 그때 알렸다
                if (result !== "already")
                  snackbar.show({
                    message: t(
                      result === "all"
                        ? "history.deletedAll"
                        : "history.deleted",
                    ),
                  });
              },
            });
          }}
          onClose={() => setAsk(null)}
        />
      )}
    </div>
  );
}
