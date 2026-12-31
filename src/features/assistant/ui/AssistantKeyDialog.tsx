import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ClipboardPaste, Eye, EyeOff } from "lucide-react";
import { Button } from "@/shared/ds/button";
import { Callout } from "@/shared/ds/callout";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
} from "@/shared/ds/dialog";
import { Field } from "@/shared/ds/field";
import { Input } from "@/shared/ds/input";
import { useSnackbar } from "@/shared/ds/snackbar";
import { Toggle } from "@/shared/ds/toggle";
import { FormFooter } from "@/shared/ui/groo/form-footer";
import { keyShapeProblem } from "../lib/key-shape";
import { assistErrorText } from "../lib/error-text";
import { useRegisterAssistantKey } from "../model/useAssistant";
import { useIsMounted } from "@/shared/lib/use-is-mounted";

/** 키를 만드는 곳 — Anthropic Console 의 API Keys */
export const ANTHROPIC_CONSOLE_KEYS_URL =
  "https://console.anthropic.com/settings/keys";

/**
 * Anthropic 키 넣기 · 바꾸기 — 1280 이상 Dialog · 미만 Bottom Sheet. Field "API 키" + Input(가림 · 끝 눈 단추) —
 * 증권사 키 칸(`SecretField`)과 같은 조합이다.
 *
 * **키는 이 부품의 입력 상태에만 잠깐 있다.** 보내는 순간 칸을 비우고(거절돼도 다시 붙여 넣는다), 닫을 때도 비운다.
 * 요청은 뮤테이션 캐시를 거치지 않고(`useRegisterAssistantKey`), 실패는 코드 낱말로만 받는다. 로그 · 분석 · 저장소에 쓰지 않는다.
 * 모양(`sk-ant-` · 길이)은 백엔드와 같은 규칙으로 먼저 보고, 틀리면 보내지 않는다(그때는 친 값을 남긴다).
 */
export function AssistantKeyDialog({
  open,
  onOpenChange,
  replacing,
  dailyCostMax,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 이미 등록돼 있다 — 제목이 "바꾸기" */
  replacing: boolean;
  dailyCostMax: string;
  /**
   * 있으면 등록된 키의 수정 화면 — 바닥 왼쪽 [지우기](ghost + critical, 확인창은 부르는 쪽이 띄운다) + 오른쪽 [등록].
   * 설정의 키 줄을 눌러 들어온 자리만 준다(list.md "줄의 동작은 들어간 화면에" — 줄 끝에 동작 둘을 두지 않는다, QA 5차 8 판정 B)
   */
  onDelete?: () => void;
}) {
  const { t } = useTranslation("assistant");
  const { t: tc } = useTranslation("common");
  const snackbar = useSnackbar();
  const isMounted = useIsMounted();
  const { submit, pending } = useRegisterAssistantKey();
  const [value, setValue] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 부르는 쪽이 닫아도(지운 뒤) 쓰던 값을 남기지 않는다 — 닫히는 순간 비운다(렌더 중 상태 맞추기)
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) {
      setValue("");
      setRevealed(false);
      setError(null);
    }
  }

  const close = () => {
    setValue("");
    setRevealed(false);
    setError(null);
    onOpenChange(false);
  };

  const change = (v: string) => {
    setValue(v);
    setError(null);
  };

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      change(text.trim());
    } catch {
      setError(t("key.pasteFailed"));
    }
  };

  const register = async () => {
    const problem = keyShapeProblem(value);
    if (problem) {
      setError(
        problem === "format" ? t("key.invalidFormat") : t("key.invalidLength"),
      );
      return;
    }
    const key = value;
    // 보낸 뒤에는 입력 상태에 남기지 않는다
    setValue("");
    setRevealed(false);
    const result = await submit(key);
    if (result.ok) {
      snackbar.show({
        message: replacing ? t("key.replaced") : t("key.added"),
        tone: "positive",
      });
      close();
      return;
    }
    const left = !isMounted();
    const message = assistErrorText(t, result.code, {
      max: dailyCostMax,
      action: replacing ? "keyReplace" : "keyAdd",
      left,
    });
    if (left) snackbar.show({ message, tone: "critical" });
    else setError(message);
  };

  return (
    <ResponsiveDialog
      open={open}
      form
      // 쓰던 키를 지킨다며 "사라져요" 를 묻지 않는다 — 키는 붙여 넣으면 되고, 닫는 순간 바로 비우는 쪽이 낫다
      dirty={false}
      busy={pending}
      onOpenChange={(next) => {
        if (!next) close();
      }}
    >
      <ResponsiveDialogContent
        title={replacing ? t("key.replaceTitle") : t("key.dialogTitle")}
      >
        <ResponsiveDialogBody scrollFog>
          <div className="flex flex-col gap-x5">
            <Field
              label={t("key.fieldLabel")}
              headerAction={
                <Button
                  variant="neutralWeak"
                  size="xsmall"
                  disabled={pending}
                  onClick={() => void paste()}
                >
                  <ClipboardPaste aria-hidden />
                  {t("key.paste")}
                </Button>
              }
              description={pending ? t("key.checking") : t("key.help")}
              invalid={error != null}
              errorMessage={error ?? undefined}
            >
              <Input
                type={revealed ? "text" : "password"}
                value={value}
                onChange={(e) => change(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && value !== "" && !pending) {
                    e.preventDefault();
                    void register();
                  }
                }}
                placeholder={t("key.placeholder")}
                disabled={pending}
                // 브라우저 · 확장에 자격증명이 남지 않게 — 붙여넣기는 그대로 둔다
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                data-1p-ignore
                data-lpignore="true"
                suffixAction={
                  <Toggle
                    aria-label={revealed ? t("key.hide") : t("key.show")}
                    pressed={revealed}
                    onPressedChange={setRevealed}
                    icon={<EyeOff aria-hidden />}
                    pressedIcon={<Eye aria-hidden />}
                  />
                }
              />
            </Field>
            <Callout
              tone="neutral"
              link={{
                label: t("key.consoleLink"),
                onClick: () =>
                  window.open(
                    ANTHROPIC_CONSOLE_KEYS_URL,
                    "_blank",
                    "noopener,noreferrer",
                  ),
              }}
            >
              {t("key.where")}
            </Callout>
          </div>
        </ResponsiveDialogBody>
        <FormFooter
          cancelLabel={tc("cancel")}
          // 제목과 같은 동사 — 넣기 / 바꾸기(button.md 206 "라벨은 사용자가 할 행동")
          submitLabel={replacing ? t("key.submitReplace") : t("key.submitAdd")}
          loading={pending}
          submitDisabled={value.trim() === ""}
          onSubmit={() => void register()}
          deleteLabel={onDelete ? t("key.delete") : undefined}
          onDelete={onDelete && !pending ? onDelete : undefined}
        />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
