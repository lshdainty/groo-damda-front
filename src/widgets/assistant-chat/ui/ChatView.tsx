import { Fragment, useEffect, useRef, type ReactNode } from "react";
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
 * 대화 — 말풍선 없이 질문(t4 · 500)과 답이 흐름대로 쌓인다. 턴 사이 Divider.
 * 입력 줄(닫힌 대화는 안내 + [이 주제로 새 대화])은 패널 · 시트 바닥에 고정한다 — 2026-12-01 사용자 결정으로 바닥 고정
 * (구성안 판 3 의 "입력은 대화 끝에 흐름대로" 를 뒤집었다. 앱도 같다). 위 영역(top 버튼 줄 · 빈 대화 안내 · 턴 · 진행 · 실패)만
 * 스크롤되고 입력 줄은 그 형제다 — 입력 칸이 여러 줄로 자라면 스크롤 영역만 줄어든다.
 * 새 질문 · 진행 · 답 · 실패가 생기면(지난 대화를 열 때도) 스크롤 영역을 맨 아래로 내린다.
 */
export function ChatView({
  top,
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
  /** 스크롤 영역 맨 위에 둘 것(버튼 줄) — 대화와 함께 스크롤된다 */
  top?: ReactNode;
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
  const scrollRef = useRef<HTMLDivElement>(null);
  const { turns, pending, failure, closed } = state;

  // 새 질문 · 진행 · 답 · 실패가 생기면 스크롤 영역을 맨 아래로 — 지난 대화를 열면 턴이 들어오며 가장 최근 턴에서 시작한다
  const marker = `${turns.length}:${pending ? `${pending.question}:${pending.step ?? "start"}` : ""}:${failure ? failure.code : ""}`;
  useEffect(() => {
    const el = scrollRef.current;
    el?.scrollTo({ top: el.scrollHeight });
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
    <div
      className="flex min-h-0 flex-1 flex-col gap-x4"
      data-slot="assistant-chat"
    >
      {/* 스크롤 영역
          DESIGN.md › 터치 영역 › "스크롤 칸 가장자리"(groo-design#275) — 칸 안쪽에 여백을 두고 칸 바깥 간격에서 같은 만큼 뺀다.
          - 좌우 4(px-x1): 맨 왼쪽 버튼 · 칩의 초점 고리(바깥 2 + 굵기 2)가 잘리지 않게 둔 자리. 바깥 간격인 본문 좌우 여백에서
            4 를 뺀다(AssistantChatSurface) — 글 위치는 그대로(여백 24).
          - 아래 4(pb-x1): 맨 아래 칩 · 버튼(보이는 높이 36)의 누르는 영역 ::before(min-h 44, 가운데 정렬)가 아래로 4 삐져나와
            스크롤 넘침이 되던 자리다 — 그 4 가 없으면 시트처럼 높이가 내용에 맞춰지는 곳에서 내용이 다 들어가도
            scrollHeight = clientHeight + 4 라 스크롤바가 서고, 맨 아래로 내리면 위 버튼 줄이 4 잘렸다.
            그 4 만큼 입력 줄과의 사이를 gap-x5(20) → gap-x4(16)로 줄여, 보이는 간격은 20 그대로다.
          - 위 4 는 아직 두지 않았다 — 칸 바깥 간격(머리 아래 16)이 패널 · 시트 머리 안(부품 내부)에 있어, 부르는 쪽에서 뺄
            공개된 길(className · prop)이 없다. 위쪽으로 나간 누르는 영역은 스크롤 넘침을 만들지 않는다(초점 고리 윗변만 잘린다) */}
      <div
        ref={scrollRef}
        className="flex min-h-0 flex-1 flex-col gap-x5 overflow-y-auto overscroll-contain px-x1 pb-x1"
        data-slot="assistant-chat-scroll"
      >
        {top}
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
          const muted =
            turn.outcome === "blocked" || turn.outcome === "refused";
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
      </div>

      {/* 입력 줄 — 본문 좌우 여백이 4 줄었으니 같은 4 를 두어 왼쪽 선이 스크롤 칸 안의 글과 같다 */}
      <div className="shrink-0 px-x1" data-slot="assistant-composer">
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
