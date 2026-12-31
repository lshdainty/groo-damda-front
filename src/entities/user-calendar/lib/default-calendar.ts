import type { CalendarRole, UserCalendar } from "../model/types";

/** 이 권한으로 그 캘린더에 일정을 넣고 고칠 수 있는가 — 서버 규칙 그대로 OWNER · EDIT. 모르면 아니다. */
export const canWriteCalendar = (role: CalendarRole | undefined): boolean =>
  role === "OWNER" || role === "EDIT";

/**
 * 새 일정이 처음 고르는 캘린더 — 내가 주인인 기본 캘린더 → 내가 주인인 캘린더 → 쓸 수 있는 공유 캘린더.
 *
 * 공유받은 상대의 기본 캘린더도 `isDefault` 로 오고, 목록은 순서 값 · 번호 차례라 먼저 만든 사람의 것이
 * 앞에 온다. `isDefault` 만 보면 내 일정이 남의 캘린더에 들어간다. 읽기 전용은 서버가 저장을 거절하므로
 * 처음부터 골라 두지 않는다. 고를 것이 없으면 `undefined` — 안 실어 보내면 서버가 내 기본 캘린더에 넣는다.
 *
 * 일정 폼과 빠른 추가가 함께 쓴다. `options` 는 고를 수 있는(숨긴 것을 뺀) 목록이어야 한다.
 */
export const pickDefaultCalendar = (
  options: UserCalendar[],
): UserCalendar | undefined =>
  options.find((c) => c.isOwner && c.isDefault) ??
  options.find((c) => c.isOwner) ??
  options.find((c) => canWriteCalendar(c.myRole));
