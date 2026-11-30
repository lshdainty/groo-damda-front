/**
 * 키 모양 — 백엔드 `ModelKey.SHAPE`(`sk-ant-[A-Za-z0-9_-]{9,249}`, 앞뒤 공백은 지운다)와 같다.
 * 화면이 먼저 보고 틀리면 보내지 않는다(앱도 같은 규칙).
 */
export const KEY_PREFIX = "sk-ant-";
export const KEY_MIN_LENGTH = 16;
export const KEY_MAX_LENGTH = 256;

export type KeyShapeProblem = "format" | "length";

/** 맞으면 null. 앞머리가 다르거나 허용 밖 글자면 "format", 앞머리는 맞는데 길이(16 ~ 256) 밖이면 "length" */
export function keyShapeProblem(raw: string): KeyShapeProblem | null {
  const key = raw.trim();
  if (!key.startsWith(KEY_PREFIX)) return "format";
  if (!/^[A-Za-z0-9_-]*$/.test(key.slice(KEY_PREFIX.length))) return "format";
  if (key.length < KEY_MIN_LENGTH || key.length > KEY_MAX_LENGTH)
    return "length";
  return null;
}
