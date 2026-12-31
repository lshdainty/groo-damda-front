import { apiClient, silentConfig, type SilentOpts } from "@/shared/api";
import type { ApiResponse } from "@/shared/types";
import type {
  UserCalendar,
  UserCalendarFormValues,
  CalendarMember,
  CalendarRole,
} from "@/entities/user-calendar";
import { restoreRow, whileDeletingRow } from "@/shared/lib/deleted-rows";
import { runningById } from "@/shared/lib/running-by-id";

/**
 * 백엔드 API 응답의 UserCalendar를 프론트엔드 타입으로 변환
 * - isDefault / isVisible: "Y"/"N" 또는 boolean → boolean
 * - 공유 필드(isShared/isOwner/myRole/inviteCode/memberCount/ownerRowId/ownerName)는 그대로 전달
 */
function fromApiCalendar(cal: Record<string, unknown>): UserCalendar {
  return {
    ...cal,
    isDefault: cal.isDefault === "Y" || cal.isDefault === true,
    isVisible: cal.isVisible === "Y" || cal.isVisible === true,
  } as UserCalendar;
}

/** 캘린더마다 도는 초대 코드 쓰기(만들기 · 끄기) */
const codeWrites = runningById();
/** 그 캘린더의 도는 초대 코드 쓰기가 끝날 때까지 기다린다 */
export const inviteCodeSettled = codeWrites.settled;

export const userCalendarApi = {
  getCalendars: async (opts?: SilentOpts): Promise<UserCalendar[]> => {
    const resp: ApiResponse<{ calendars: UserCalendar[] }> =
      await apiClient.get("/v1/calendar/calendars", silentConfig(opts));
    return (resp.data.calendars as unknown as Record<string, unknown>[]).map(
      fromApiCalendar,
    );
  },

  createCalendar: async (
    data: UserCalendarFormValues,
    opts?: SilentOpts,
  ): Promise<UserCalendar> => {
    const resp: ApiResponse<UserCalendar> = await apiClient.post(
      "/v1/calendar/calendars",
      data,
      silentConfig(opts),
    );
    return fromApiCalendar(resp.data as unknown as Record<string, unknown>);
  },

  // 서버는 보낸 칸만 바꾼다(UpdateRequest) — 이름만 · 색만 보내도 된다
  updateCalendar: async (
    id: number,
    data: Partial<UserCalendarFormValues>,
    opts?: SilentOpts,
  ): Promise<UserCalendar> => {
    const resp: ApiResponse<UserCalendar> = await apiClient.put(
      `/v1/calendar/calendars/${id}`,
      data,
      silentConfig(opts),
    );
    return fromApiCalendar(resp.data as unknown as Record<string, unknown>);
  },

  toggleVisibility: async (id: number, opts?: SilentOpts): Promise<void> => {
    const resp: ApiResponse<void> = await apiClient.patch(
      `/v1/calendar/calendars/${id}/visibility`,
      undefined,
      silentConfig(opts),
    );
    return resp.data;
  },

  deleteCalendar: (id: number, opts?: SilentOpts): Promise<void> =>
    whileDeletingRow(["calendar", id], async () => {
      const resp: ApiResponse<void> = await apiClient.delete(
        `/v1/calendar/calendars/${id}`,
        silentConfig(opts),
      );
      return resp.data;
    }),

  // ── 공유 ──
  getMembers: async (
    id: number,
    opts?: SilentOpts,
  ): Promise<CalendarMember[]> => {
    const resp: ApiResponse<{ members: CalendarMember[] }> =
      await apiClient.get(
        `/v1/calendar/calendars/${id}/members`,
        silentConfig(opts),
      );
    return resp.data.members;
  },

  regenerateInviteCode: (id: number, opts?: SilentOpts): Promise<string> =>
    codeWrites.run([id], async () => {
      const resp: ApiResponse<{ inviteCode: string }> = await apiClient.patch(
        `/v1/calendar/calendars/${id}/regenerate-invite-code`,
        undefined,
        silentConfig(opts),
      );
      return resp.data.inviteCode;
    }),

  /** 공유 끄기 — 초대 코드를 지워 새로 참여할 수 없게 한다. 이미 참여한 멤버는 그대로다. */
  stopSharing: (id: number, opts?: SilentOpts): Promise<void> =>
    codeWrites.run([id], async () => {
      const resp: ApiResponse<void> = await apiClient.delete(
        `/v1/calendar/calendars/${id}/invite-code`,
        silentConfig(opts),
      );
      return resp.data;
    }),

  joinByCode: async (inviteCode: string): Promise<UserCalendar> => {
    // 실패는 호출부가 "초대 코드를 확인해 주세요" 로 안내한다 — 전역 토스트까지 겹치면
    // 친절한 문구 옆에 서버 문구가 나란히 뜬다(QA #127 이 그 화면이었다). silent 로 끈다.
    const resp: ApiResponse<UserCalendar> = await apiClient.post(
      "/v1/calendar/calendars/join",
      { inviteCode },
      { silent: true } as import("axios").AxiosRequestConfig & {
        silent?: boolean;
      },
    );
    // 나갔던 캘린더면 다시 쓸 수 있다
    restoreRow(["calendar", resp.data.rowId]);
    return fromApiCalendar(resp.data as unknown as Record<string, unknown>);
  },

  removeMember: (
    id: number,
    memberId: number,
    opts?: SilentOpts,
  ): Promise<void> =>
    whileDeletingRow(["calendar-member", memberId], async () => {
      const resp: ApiResponse<void> = await apiClient.delete(
        `/v1/calendar/calendars/${id}/member/${memberId}`,
        silentConfig(opts),
      );
      return resp.data;
    }),

  /**
   * 소유자 넘기기 — 받는 사람은 멤버 행 id(`CalendarMember.rowId`, 내보내기 · 권한 변경과 같은 id).
   * 넘기면 바로 넘어가고(수락 없음) 나는 이 캘린더에서 빠진다 — 내게는 지운 것과 같다. 받을 수 없는 멤버면 `CAL_020`.
   */
  transferOwnership: (
    id: number,
    memberId: number,
    opts?: SilentOpts,
  ): Promise<void> =>
    whileDeletingRow(["calendar", id], async () => {
      const resp: ApiResponse<void> = await apiClient.post(
        `/v1/calendar/calendars/${id}/transfer-ownership`,
        { memberId },
        silentConfig(opts),
      );
      return resp.data;
    }),

  /** 공유받은 캘린더에서 스스로 나가기 — 소유자는 `CAL_013`(넘기기로 나간다) */
  leaveCalendar: (id: number, opts?: SilentOpts): Promise<void> =>
    whileDeletingRow(["calendar", id], async () => {
      const resp: ApiResponse<void> = await apiClient.post(
        `/v1/calendar/calendars/${id}/leave`,
        undefined,
        silentConfig(opts),
      );
      return resp.data;
    }),

  changeMemberRole: async (
    id: number,
    memberId: number,
    permission: CalendarRole,
    opts?: SilentOpts,
  ): Promise<void> => {
    const resp: ApiResponse<void> = await apiClient.patch(
      `/v1/calendar/calendars/${id}/member/${memberId}/role`,
      { permission },
      silentConfig(opts),
    );
    return resp.data;
  },
};
