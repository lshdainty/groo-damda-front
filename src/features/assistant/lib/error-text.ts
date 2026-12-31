import type { TFunction } from "i18next";
import type { assistErrorCode } from "./error-code";
import { COST_MIN, dollars } from "./cost-limit";

/** 설정에서 한 일 — 실패하면 무엇이 안 됐는지 말한다(`assistant:fail.<action>`) */
export type AssistAction =
  | "turnOn"
  | "turnOff"
  | "consent"
  | "limit"
  | "keyAdd"
  | "keyReplace"
  | "keyDelete";

/**
 * 코드 → 화면 글(`assistant` 묶음). 서버 글은 쓰지 않는다(약속 §0).
 *
 * 까닭을 알면 까닭을, 모르면 무엇이 안 됐는지(`action`)를 말한다. 화면을 떠난 뒤(`left`)에는 까닭만으로 무엇인지 알 수 없어
 * 늘 무엇이 안 됐는지 말한다. 됐는지 모르면 실패로 말하지 않는다.
 */
export function assistErrorText(
  t: TFunction<"assistant">,
  code: ReturnType<typeof assistErrorCode>,
  {
    max,
    action,
    left = false,
  }: { max: string; action: AssistAction; left?: boolean },
): string {
  if (code === "unconfirmed") return t("error.unconfirmed");
  if (left || code === "unknown") return t(`fail.${action}`);
  if (code === "ASSIST_008")
    return t("error.ASSIST_008", { min: dollars(COST_MIN), max: dollars(max) });
  return t(`error.${code}`);
}

/**
 * 켜고 끄는 단추가 화면에 있을 때 실패한 글 — [다시 시도] 가 붙는 띠라 한 문장이다(snackbar.md 글). 까닭을 알면 까닭을,
 * 모르면 무엇이 안 됐는지 말한다. 됐는지 모르면 null — [다시 시도] 를 두지 않는다.
 */
export function assistRetryText(
  t: TFunction<"assistant">,
  code: ReturnType<typeof assistErrorCode>,
  { max, action }: { max: string; action: "turnOn" | "turnOff" },
): string | null {
  if (code === "unconfirmed") return null;
  if (code === "offline" || code === "network" || code === "unknown")
    return t(`failRetry.${code === "unknown" ? action : code}`);
  return assistErrorText(t, code, { max, action });
}
