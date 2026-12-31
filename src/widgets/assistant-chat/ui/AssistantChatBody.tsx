import { loadFailed, retryingFailure } from "@/shared/api";
import { useState } from "react";
import { KeyRound, MessageCircleOff } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/shared/ds/button";
import { ProgressCircle } from "@/shared/ds/progress-circle";
import { ResultSection } from "@/shared/ds/result-section";
import { useSnackbar } from "@/shared/ds/snackbar";
import { useConfirmFail } from "@/shared/lib/confirm-fail";
import { invalidateFor } from "@/shared/config/invalidation";
import { useHiddenCards } from "@/shared/lib/groo/hide-amounts-core";
import { AlertConfirm } from "@/shared/ui/groo/alert-confirm";
import {
  AssistantConsentDialog,
  AssistantKeyDialog,
  assistErrorCode,
  assistErrorText,
  useAssistantChat,
  useAssistantStatus,
  useDeleteAssistantConversation,
  useUpdateAssistantSettings,
  type FailureAction,
} from "@/features/assistant";
import { ChatView, QUESTION_MAX, type ChatFrame } from "./ChatView";
import { HistoryView } from "./HistoryView";
import { useIsMounted } from "@/shared/lib/use-is-mounted";

/*
 * 패널 · 시트 본문 — 상태(켜짐 · 키)로 문을 나누고, 그 안에서 대화 ↔ 대화 목록을 줄 누르기로 오간다(← 없음).
 * 맨 위 버튼 줄: 대화는 [대화 목록] [새 대화] [이 대화 지우기], 목록은 [새 대화] [전부 지우기].
 * 앱 `assistant_chat_sheet.dart` 와 같은 동작이다 — 묻기 전에 동의가 낮으면 알림 한 장, 모델을 부르기 전 거절(ASSIST_003 · ASSIST_012 ·
 * key_missing)은 질문을 입력 칸으로 되돌린다(다시 보내는 것은 사람이 누를 때만).
 */
export function AssistantChatBody({
  prefill,
  mobile,
  onClose,
  frame,
}: {
  /** 열 때 입력 칸에 채울 글 — 보내지 않는다 */
  prefill: string;
  /** 768 미만 — 목록 줄 밀어 지우기 */
  mobile: boolean;
  onClose: () => void;
  /** 패널 · 시트 틀(Body · Footer) — 대화 화면만 바닥 칸에 입력 줄을 둔다(AssistantChatSurface 머리 주석) */
  frame: ChatFrame;
}) {
  const { t } = useTranslation("assistant");
  const { t: tDs } = useTranslation("ds");
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const snackbar = useSnackbar();
  const confirmFail = useConfirmFail();
  const status = useAssistantStatus();
  const update = useUpdateAssistantSettings();
  const del = useDeleteAssistantConversation();
  const hidden = useHiddenCards();
  const [input, setInput] = useState(() => prefill.slice(0, QUESTION_MAX));
  const [view, setView] = useState<"chat" | "history">("chat");
  const [consent, setConsent] = useState<null | {
    again: boolean;
    /** 동의한 뒤 보낼 질문 — 없으면 켜기만 */
    then?: string;
  }>(null);
  const [keyOpen, setKeyOpen] = useState(false);
  const [askDelete, setAskDelete] = useState<string | null>(null);

  const isMounted = useIsMounted();
  const chat = useAssistantChat({
    onRequeue: (question, code) => {
      // 모델을 부르기 전 거절 — 요금이 들지 않았다. 질문을 칸으로 되돌리고 알맞은 길로
      setInput(question);
      invalidateFor(queryClient, "assistant");
      if (code === "ASSIST_012") setConsent({ again: true });
    },
  });

  const s = status.data;

  const agree = () => {
    if (!consent || !s) return;
    const then = consent.then;
    update
      .mutateAsync(
        consent.again ? { consent: true } : { enabled: true, consent: true },
      )
      .then(
        () => {
          setConsent(null);
          // 그 사이 챗봇을 닫았으면 묻지 않는다 — 답을 볼 자리가 없는데 요금만 든다
          if (then && isMounted()) {
            setInput("");
            void chat.ask(then);
          }
        },
        (e: unknown) =>
          snackbar.show({
            message: assistErrorText(t, assistErrorCode(e), {
              max: s.dailyCostMax,
              action: consent.again ? "consent" : "turnOn",
              left: !isMounted(),
            }),
            tone: "critical",
          }),
      );
  };

  const send = () => {
    const q = input.trim();
    if (q === "" || chat.busy || !s) return;
    // 동의가 없거나 낮은 판이면 묻기 전에 알림 한 장(약속 §2) — 동의하면 그 질문을 보낸다
    if (s.consentRequired) {
      setConsent({ again: s.enabled, then: q });
      return;
    }
    setInput("");
    void chat.ask(q);
  };

  const goSettings = () => {
    onClose();
    navigate("/desk/settings?section=assistant");
  };

  const onAction = (action: FailureAction) => {
    if (action === "retry") chat.retry();
    else if (action === "reKey") {
      invalidateFor(queryClient, "assistant");
      setKeyOpen(true);
    } else if (action === "settings") goSettings();
    else if (action === "newChat") chat.newChat();
  };

  const gate = (() => {
    // 실패가 먼저다 — 실패에서 다시 받는 동안(isPending 도 켜진다)도 실패 그대로 + 버튼 로딩
    if (loadFailed(status))
      return (
        <ResultSection
          kind="failure"
          size="medium"
          title={t("settings.loadError")}
          primaryAction={{
            label: tDs("common.retry"),
            onClick: () => void status.refetch(),
            loading: retryingFailure(status),
          }}
        />
      );
    if (!s)
      return (
        <div className="flex justify-center py-x6">
          <ProgressCircle size="24" aria-label={t("chat.loading")} />
        </div>
      );
    if (!s.available)
      return (
        <ResultSection
          kind="failure"
          size="medium"
          title={t("error.ASSIST_001")}
        />
      );
    if (!s.enabled)
      return (
        <ResultSection
          size="medium"
          icon={<MessageCircleOff />}
          title={t("chat.off.title")}
          description={t("chat.off.desc")}
          primaryAction={{
            label: t("chat.off.action"),
            onClick: () => setConsent({ again: false }),
          }}
        />
      );
    if (!s.keyRegistered)
      return (
        <ResultSection
          size="medium"
          icon={<KeyRound />}
          title={t("chat.noKey.title")}
          description={t("chat.noKey.desc")}
          primaryAction={{
            label: t("key.add"),
            onClick: () => setKeyOpen(true),
          }}
        />
      );
    return null;
  })();

  const conversation = chat.state.conversation;
  // 맨 위 버튼 줄 — 대화가 보이면 본문(스크롤 칸) 맨 위에 들어가 대화와 함께 스크롤된다
  const topBar = (
    <div className="flex flex-wrap gap-x2">
      <Button
        variant="neutralWeak"
        size="small"
        onClick={() => setView("history")}
      >
        {t("chat.history")}
      </Button>
      <Button
        variant="neutralWeak"
        size="small"
        onClick={() => {
          chat.newChat();
          setInput("");
        }}
      >
        {t("chat.newChat")}
      </Button>
      {conversation && (
        <Button
          variant="ghost"
          ghostColor="critical"
          size="small"
          onClick={() => setAskDelete(conversation)}
        >
          {t("chat.deleteThis")}
        </Button>
      )}
    </div>
  );
  // 문 · 목록 · 대화 불러오는 중 · 불러오기 실패에는 입력 줄이 없다 — 본문만(바닥 칸 없음). 대화는 ChatView 가 본문 · 바닥 칸을 짠다
  const surface =
    gate != null ? (
      frame(gate)
    ) : view === "history" ? (
      frame(
        <HistoryView
          mobile={mobile}
          onOpen={(id) => {
            setView("chat");
            setInput("");
            void chat.open(id);
          }}
          onNewChat={() => {
            chat.newChat();
            setView("chat");
          }}
          onDeleted={(id) => {
            if (id == null || id === conversation) chat.newChat();
          }}
        />,
      )
    ) : chat.state.loading ? (
      frame(
        <div className="flex flex-col gap-x5">
          {topBar}
          <div className="flex justify-center py-x6">
            <ProgressCircle size="24" aria-label={t("chat.loading")} />
          </div>
        </div>,
      )
    ) : chat.state.loadError ? (
      frame(
        <div className="flex flex-col gap-x5">
          {topBar}
          <ResultSection
            kind="failure"
            size="medium"
            title={t("chat.loadError")}
            primaryAction={{
              label: t("chat.retryLoad"),
              onClick: () => void chat.open(chat.state.loadError ?? ""),
              // 다시 받는 동안 실패 그대로 + 버튼 로딩(useAssistantChat reloading)
              loading: chat.state.reloading,
            }}
          />
        </div>,
      )
    ) : (
      // 대화 — 버튼 줄은 본문(스크롤 칸) 맨 위로 들어가고 입력 줄은 바닥 칸에 고정된다(2026-12-01 사용자 결정으로 바닥 고정)
      <ChatView
        top={topBar}
        state={chat.state}
        input={input}
        onInput={(v) => setInput(v.slice(0, QUESTION_MAX))}
        onSend={send}
        busy={chat.busy}
        maskNote={hidden.size > 0}
        dailyLimit={s?.dailyCostLimit ?? "0.30"}
        onAction={onAction}
        onContinueInNew={chat.continueInNew}
        onNewChat={() => {
          chat.newChat();
          setInput("");
        }}
        frame={frame}
      />
    );

  return (
    <>
      {surface}
      {s && (
        <AssistantConsentDialog
          open={consent != null}
          onOpenChange={(open) => {
            if (!open) setConsent(null);
          }}
          dailyCostLimit={s.dailyCostLimit}
          again={consent?.again ?? false}
          pending={update.isPending}
          onAgree={agree}
        />
      )}
      {s && (
        <AssistantKeyDialog
          open={keyOpen}
          onOpenChange={setKeyOpen}
          replacing={s.keyRegistered}
          dailyCostMax={s.dailyCostMax}
        />
      )}
      {askDelete && (
        <AlertConfirm
          title={t("history.deleteTitle")}
          message={t("history.deleteDesc")}
          confirmLabel={t("history.delete")}
          cancelLabel={t("history.cancel")}
          onConfirm={async () => {
            await del.mutateAsync(askDelete);
            chat.newChat();
            setInput("");
            snackbar.show({ message: t("history.deleted") });
          }}
          onError={(error) => {
            const id = askDelete;
            confirmFail({
              message: t("history.deleteFailed"),
              error,
              retry: () => del.mutateAsync(id),
            });
          }}
          onClose={() => setAskDelete(null)}
        />
      )}
    </>
  );
}
