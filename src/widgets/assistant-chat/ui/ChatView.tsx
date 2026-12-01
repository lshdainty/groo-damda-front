import { Fragment, useEffect, useRef } from "react";
import { ArrowUp, Copy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/shared/ds/button";
import { Callout, type CalloutAction } from "@/shared/ds/callout";
import { Chip } from "@/shared/ds/chip";
import { Divider } from "@/shared/ds/divider";
import { Field } from "@/shared/ds/field";
import { ProgressCircle } from "@/shared/ds/progress-circle";
import { Textarea } from "@/shared/ds/textarea";
import { useSnackbar } from "@/shared/ds/snackbar";
import {
  closedKey,
  failureView,
  resetTimeText,
  type AssistantChatState,
  type FailureAction,
} from "@/features/assistant";
import { AnswerSources, AnswerText } from "./AnswerText";

/** 질문 한 번의 상한(챗봇 bad_question 과 같다) — 칸이 여기서 멈춘다 */
export const QUESTION_MAX = 500;

/*
 * 대화 — 말풍선 없이 질문(t4 · 500)과 답이 흐름대로 쌓인다. 턴 사이 Divider. 입력은 대화 끝에 흐름대로(바닥 고정이 아니다).
 * 새 답 · 진행이 생기면 입력까지 보이게 내린다.
 */
export function ChatView({
  state,
  input,
  onInput,
  onSend,
  busy,
  maskNote,
  dailyLimit,
  onAction,
  onContinueInNew,
  onNewChat,
}: {
  state: AssistantChatState;
  input: string;
  onInput: (text: string) => void;
  onSend: () => void;
  busy: boolean;
  /** 금액 가리기가 하나라도 켜져 있다 — 답은 금액을 가리지 않는다는 안내 */
  maskNote: boolean;
  dailyLimit: string;
  onAction: (action: FailureAction) => void;
  onContinueInNew: () => void;
  onNewChat: () => void;
}) {
  const { t, i18n } = useTranslation("assistant");
  const snackbar = useSnackbar();
  const endRef = useRef<HTMLDivElement>(null);
  const { turns, pending, failure, closed } = state;

  // 새 답 · 진행 · 실패가 생기면 입력까지 보이게 본문을 끝으로 내린다
  const marker = `${turns.length}:${pending ? (pending.step ?? "start") : ""}:${failure ? failure.code : ""}`;
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [marker]);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      snackbar.show({ message: t("chat.copied"), tone: "positive" });
    } catch {
      snackbar.show({ message: t("chat.copyFailed"), tone: "critical" });
    }
  };

  const empty = turns.length === 0 && !pending && !failure;
  const examples = [t("chat.example1"), t("chat.example2"), t("chat.example3")];

  const failureBlock = (() => {
    if (!failure) return null;
    const view = failureView(failure.code, {
      dailyLimit,
      resetTime: resetTimeText(i18n.resolvedLanguage ?? i18n.language),
    });
    const label: Record<FailureAction, string | null> = {
      none: null,
      retry: t("chat.retry"),
      reKey: t("chat.reKey"),
      settings: t("chat.goSettings"),
      newChat: t("chat.newChat"),
    };
    const text = label[view.action];
    const actions: CalloutAction[] =
      text != null
        ? [
            {
              label: text,
              onClick: () => onAction(view.action),
              disabled: busy,
            },
          ]
        : [];
    // 닫힌 대화(ASSIST_013)는 아래 닫힘 안내가 말한다 — Callout 을 겹쳐 두지 않는다
    if (closed && view.action === "none" && view.tone === "informative")
      return null;
    return (
      <Callout
        tone={view.tone}
        role="alert"
        actions={actions.length > 0 ? actions : undefined}
      >
        {t(view.key, view.values)}
      </Callout>
    );
  })();

  return (
    <div className="flex flex-col gap-x5" data-slot="assistant-chat">
      {maskNote && (
        <Callout tone="informative">{t("settings.maskNote")}</Callout>
      )}

      {empty && (
        <div className="flex flex-col gap-x2 pt-x2">
          <h3 className="m-0 text-t6 font-bold text-fg-neutral">
            {t("chat.emptyTitle")}
          </h3>
          <p className="m-0 text-t4 text-fg-neutral-muted">
            {t("chat.emptyDesc")}
          </p>
          {!closed && (
            <div className="mt-x3 flex flex-wrap gap-x2">
              {examples.map((e) => (
                // 칸만 채운다 — 보내지 않는다(요금이 드는 일은 사람이 보내기를 누른다)
                <Chip key={e} variant="solid" onClick={() => onInput(e)}>
                  {e}
                </Chip>
              ))}
            </div>
          )}
        </div>
      )}

      {turns.map((turn, i) => {
        const muted = turn.outcome === "blocked" || turn.outcome === "refused";
        const last = i === turns.length - 1 && !pending && !failure;
        return (
          <Fragment key={i}>
            {i > 0 && <Divider />}
            <div className="flex flex-col gap-x3" data-slot="assistant-turn">
              <p className="m-0 text-t4 font-medium whitespace-pre-wrap text-fg-neutral [overflow-wrap:anywhere]">
                {turn.question}
              </p>
              <AnswerText text={turn.answer} muted={muted} />
              <AnswerSources sources={turn.sources} />
              <div className="flex flex-wrap gap-x2">
                <Button
                  variant="ghost"
                  size="small"
                  onClick={() => void copy(turn.answer)}
                >
                  <Copy aria-hidden />
                  {t("chat.copy")}
                </Button>
                {muted && last && !closed && (
                  <Button
                    variant="neutralWeak"
                    size="small"
                    onClick={onNewChat}
                  >
                    {t("chat.newChat")}
                  </Button>
                )}
              </div>
            </div>
          </Fragment>
        );
      })}

      {(pending || failure) && (
        <>
          {turns.length > 0 && <Divider />}
          <div className="flex flex-col gap-x3" data-slot="assistant-turn">
            <p className="m-0 text-t4 font-medium whitespace-pre-wrap text-fg-neutral [overflow-wrap:anywhere]">
              {pending ? pending.question : failure?.question}
            </p>
            {pending && (
              <div
                className="flex items-center gap-x2 text-t3 text-fg-neutral-muted"
                role="status"
              >
                <ProgressCircle
                  size="24"
                  aria-label={t(`progress.${pending.step ?? "think"}`)}
                />
                <span>{t(`progress.${pending.step ?? "think"}`)}</span>
              </div>
            )}
            {failureBlock}
          </div>
        </>
      )}

      <div ref={endRef}>
        {closed ? (
          <div className="flex flex-col items-start gap-x3">
            <p className="m-0 text-t4 text-fg-neutral-muted">
              {t(closedKey(turns.length))}
            </p>
            <Button
              variant="neutralWeak"
              size="medium"
              onClick={onContinueInNew}
              disabled={busy}
            >
              {t("chat.continueNew")}
            </Button>
          </div>
        ) : (
          <div className="flex items-start gap-x2">
            <Field
              className="min-w-0 flex-1"
              label={t("chat.inputLabel")}
              labelHidden
              maxGraphemeCount={QUESTION_MAX}
            >
              <Textarea
                value={input}
                placeholder={t("chat.placeholder")}
                enterKeyHint="send"
                onChange={(e) => onInput(e.target.value)}
                onKeyDown={(e) => {
                  // Enter 는 보낸다 · Shift+Enter 는 줄바꿈. 한글을 조합하는 동안의 Enter 는 조합의 것이다
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing &&
                    e.keyCode !== 229
                  ) {
                    e.preventDefault();
                    onSend();
                  }
                }}
              />
            </Field>
            <Button
              variant="neutralSolid"
              size="medium"
              layout="iconOnly"
              aria-label={t("chat.send")}
              disabled={busy || input.trim() === ""}
              onClick={onSend}
            >
              <ArrowUp aria-hidden />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
