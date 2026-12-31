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
