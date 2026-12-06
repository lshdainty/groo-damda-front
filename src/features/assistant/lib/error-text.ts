import type { TFunction } from "i18next";
import type { assistErrorCode } from "./error-code";
import { COST_MIN, dollars } from "./cost-limit";

/** 코드 → 화면 글(`assistant` 묶음). 서버 글은 쓰지 않는다(약속 §0) */
export function assistErrorText(
  t: TFunction<"assistant">,
  tc: TFunction<"common">,
  code: ReturnType<typeof assistErrorCode>,
  max: string,
): string {
  switch (code) {
    case "unconfirmed":
      return tc("query.unconfirmedAction");
    case "offline":
      return t("error.offline");
    case "network":
      return t("error.network");
    case "unknown":
      return t("error.unknown");
    case "ASSIST_008":
      return t("error.ASSIST_008", {
        min: dollars(COST_MIN),
        max: dollars(max),
      });
    default:
      return t(`error.${code}`);
  }
}
