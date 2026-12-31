import { isWriteUnconfirmed, networkFailure } from "@/shared/api";

/** 설정 · 키 문에서 날 수 있는 코드(약속 §6) — 화면 글은 `assistant:error.<code>` */
export const ASSIST_CODES = [
  "ASSIST_001",
  "ASSIST_002",
  "ASSIST_003",
  "ASSIST_004",
  "ASSIST_005",
  "ASSIST_006",
  "ASSIST_007",
  "ASSIST_008",
  "ASSIST_012",
] as const;
export type AssistCode = (typeof ASSIST_CODES)[number];

/**
 * 실패를 글 고르기용 낱말로만 줄인다 — 오류 객체(요청 설정에 본문 · 키가 실려 있다)를 상태에 들지 않게.
 * 응답을 못 받았거나 게이트웨이가 답을 잃었으면(502 · 504 — 서버는 처리했을 수 있다) "unconfirmed", 망 오류면 기기가 오프라인일 때 "offline" · 온라인인데 연결만 못 했을 때 "network",
 * 그 밖은 "unknown".
 */
export function assistErrorCode(
  error: unknown,
): AssistCode | "unconfirmed" | "offline" | "network" | "unknown" {
  if (isWriteUnconfirmed(error)) return "unconfirmed";
  const e = error as {
    response?: { status?: number; data?: { code?: unknown } };
  } | null;
  const code = e?.response?.data?.code;
  if (
    typeof code === "string" &&
    (ASSIST_CODES as readonly string[]).includes(code)
  )
    return code as AssistCode;
  const status = e?.response?.status;
  if (status === 502 || status === 504) return "unconfirmed";
  const net = networkFailure(error);
  if (net != null) return net === "offline" ? "offline" : "network";
  return "unknown";
}
