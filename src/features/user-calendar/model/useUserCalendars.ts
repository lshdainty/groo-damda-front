import {
  referenceMeta,
  referenceSilent,
  type ReferenceOpts,
} from "@/shared/api";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { usePendingIds } from "@/shared/lib/groo/use-pending-ids";
import { invalidateFor, userCalendarKeys } from "@/shared/config";
import { inviteCodeSettled, userCalendarApi } from "../api/userCalendarApi";
import type {
  UserCalendarFormValues,
  CalendarRole,
} from "@/entities/user-calendar";

export const useUserCalendars = (
  opts?: ReferenceOpts & {
    /** false 면 요청하지 않는다 — 쓰는 구역이 아닐 때 목록을 받지 않게 */
    enabled?: boolean;
  },
) => {
  return useQuery({
    queryKey: userCalendarKeys.list(),
    queryFn: () => userCalendarApi.getCalendars(referenceSilent(opts)),
    enabled: opts?.enabled,
    ...referenceMeta(opts),
  });
};

/**
 * 그 캘린더의 초대 코드가 사용자가 본 그대로인가 — 나중에 눌린 [다시 시도] 가 그 뒤 새로 만든 코드를 무효로 만들지 않게
 * 먼저 묻는다. 도는 만들기 · 끄기가 끝난 뒤의 서버 목록으로 보고 화면도 그 값으로 맞춘다. 받지 못하면 던진다
 */
export const useInviteCodeUnchanged = () => {
  const queryClient = useQueryClient();
  return async (id: number, shown: string | null) => {
    await inviteCodeSettled(id);
    const calendars = await userCalendarApi.getCalendars({ silent: true });
    queryClient.setQueryData(userCalendarKeys.list(), calendars);
    const now = calendars.find((c) => c.rowId === id);
    // 코드가 없는 것(null · 빈 글)도 하나의 상태다
    return now !== undefined && (now.inviteCode || null) === (shown || null);
  };
};

/** `silent` — 실패를 폼 맨 위 Callout 이 고정 글로 말한다(서버 원문 알림을 끈다) */
export const useCreateUserCalendar = (opts?: { silent?: boolean }) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: UserCalendarFormValues) =>
      userCalendarApi.createCalendar(data, opts),
    onSuccess: () => invalidateFor(queryClient, "user-calendar"),
  });
};

/** 보낸 칸만 바뀐다(이름만 · 색만). `silent` — 이름 폼처럼 실패를 폼 안 Callout 이 말하는 자리 */
export const useUpdateUserCalendar = (opts?: { silent?: boolean }) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: number;
      data: Partial<UserCalendarFormValues>;
    }) => userCalendarApi.updateCalendar(id, data, opts),
    onSuccess: () => invalidateFor(queryClient, "user-calendar"),
  });
};

export const useToggleCalendarVisibility = () => {
  const queryClient = useQueryClient();
  const { pendingIds, begin, end } = usePendingIds();

  const mutation = useMutation({
    // silent — 실패는 호출처(캘린더 필터)가 고정 한 문장 스낵바로 말한다. 화면 값은 서버 목록에서 읽으므로 실패하면 그대로(되돌림)
    mutationFn: (id: number) =>
      userCalendarApi.toggleVisibility(id, { silent: true }),
    onMutate: (id: number) => begin(id),
    onSettled: (_data, _error, id) => end(id),
    // 표시 여부는 화면이 거르는 값이라 일정 캐시는 그대로 둔다.
    onSuccess: () => invalidateFor(queryClient, "user-calendar"),
  });
  /** 진행 중인 항목 id — 그 항목만 스피너·잠금. */
  return { ...mutation, pendingIds };
};

export const useDeleteUserCalendar = () => {
  const queryClient = useQueryClient();

  return useMutation({
    // silent — 실패는 호출처가 확인창 뒤 스낵바(useConfirmFail)로 말한다
    mutationFn: (id: number) =>
      userCalendarApi.deleteCalendar(id, { silent: true }),
    // 서버가 이 캘린더의 일정을 기본 캘린더로 옮긴다 — 일정 캐시도 늙는다.
    // 멤버가 남은 캘린더는 지우지 않는다(`CAL_019`) — 호출처가 넘기고 나가기로 안내한다
    onSuccess: () => invalidateFor(queryClient, "user-calendar-scope"),
  });
};

// ── 공유 ──

export const useCalendarMembers = (
  id: number | null,
  opts?: { silent?: boolean },
) => {
  return useQuery({
    queryKey: [...userCalendarKeys.all, "members", id],
    queryFn: () => userCalendarApi.getMembers(id as number, opts),
    enabled: id != null,
  });
};

/** `silent` — 실패를 호출처가 고정 한 문장 스낵바로 말한다 */
export const useRegenerateCalendarInviteCode = (opts?: {
  silent?: boolean;
}) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => userCalendarApi.regenerateInviteCode(id, opts),
    onSuccess: () => invalidateFor(queryClient, "user-calendar"),
  });
};

/** `silent` — 실패를 호출처가 고정 한 문장 스낵바로 말한다 */
export const useStopCalendarSharing = (opts?: { silent?: boolean }) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => userCalendarApi.stopSharing(id, opts),
    onSuccess: () => invalidateFor(queryClient, "user-calendar"),
  });
};

export const useJoinCalendar = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (inviteCode: string) => userCalendarApi.joinByCode(inviteCode),
    // 남의 캘린더가 들어온다 — 그 캘린더의 일정도 이제 내 조회 결과에 들어간다.
    onSuccess: () => invalidateFor(queryClient, "user-calendar-scope"),
  });
};

export const useRemoveCalendarMember = () => {
  const queryClient = useQueryClient();
  return useMutation({
    // silent — 실패는 호출처가 확인창 뒤 스낵바(useConfirmFail)로 말한다
    mutationFn: ({ id, memberId }: { id: number; memberId: number }) =>
      userCalendarApi.removeMember(id, memberId, { silent: true }),
    onSuccess: () => invalidateFor(queryClient, "user-calendar"),
  });
};

export const useChangeCalendarMemberRole = (opts?: { silent?: boolean }) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      memberId,
      permission,
    }: {
      id: number;
      memberId: number;
      permission: CalendarRole;
    }) => userCalendarApi.changeMemberRole(id, memberId, permission, opts),
    onSuccess: () => invalidateFor(queryClient, "user-calendar"),
  });
};

/** 소유자 넘기고 나가기 — 나는 이 캘린더에서 빠지므로 그 일정도 내 조회에서 사라진다(일정 캐시까지) */
export const useTransferCalendarOwnership = () => {
  const queryClient = useQueryClient();
  return useMutation({
    // silent — 실패는 호출처가 확인창 뒤 스낵바(useConfirmFail)로 말한다
    mutationFn: ({ id, memberId }: { id: number; memberId: number }) =>
      userCalendarApi.transferOwnership(id, memberId, { silent: true }),
    onSuccess: () => invalidateFor(queryClient, "user-calendar-scope"),
  });
};

/** 공유받은 캘린더에서 나가기 — 그 캘린더의 일정이 내 조회에서 빠진다(일정 캐시까지) */
export const useLeaveCalendar = () => {
  const queryClient = useQueryClient();
  return useMutation({
    // silent — 실패는 호출처가 확인창 뒤 스낵바(useConfirmFail)로 말한다
    mutationFn: (id: number) =>
      userCalendarApi.leaveCalendar(id, { silent: true }),
    onSuccess: () => invalidateFor(queryClient, "user-calendar-scope"),
  });
};
