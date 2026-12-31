import { useId, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronRight, Flag } from "lucide-react";

import { useCalendar } from "@/widgets/calendar/model/calendar-context";
import { Badge } from "@/shared/ds/badge";
import {
  BottomSheet,
  BottomSheetBody,
  BottomSheetContent,
} from "@/shared/ds/bottom-sheet";
import { Chip } from "@/shared/ds/chip";
import {
  List,
  ListButtonItem,
  ListCheckGroup,
  ListCheckItem,
  ListHeader,
  ListItem,
} from "@/shared/ds/list";
import { useWideSurface } from "@/shared/ds/overlay";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ds/popover";
import { ProgressCircle } from "@/shared/ds/progress-circle";
import { Skeleton } from "@/shared/ds/skeleton";
import { getPaletteByColor } from "@/shared/lib/groo/chart-palette";
import { loadFailed } from "@/shared/api";
import { PickFailure } from "@/shared/ui/groo/pick-load";

import { isCalendarShown, type UserCalendar } from "@/entities/user-calendar";
import type { IBuiltinSource } from "@/widgets/calendar/model/types";

/*
 * 캘린더 고르기 (I-09 6 · 7) — 머리의 여는 칩(Chip · aria-haspopup="dialog")과 그것이 여는 표면.
 * 1280 이상은 머리 없는 Popover, 미만은 Bottom Sheet 고르기(제목 "캘린더"). 안은 List — 내 캘린더(체크 줄) · 기타 소스(공휴일) ·
 * "캘린더 관리 · 공유 설정"(화면을 옮기는 줄, 꺾쇠). 이름은 줄을 바꿔 다 보인다(말줄임 없음).
 *
 * 캘린더 목록을 값 없이 못 받았으면 칩은 남긴다 — 여는 표면에 공휴일 · 캘린더 관리가 있어 "그 내용에만 딸린 버튼"
 * (content-placeholder.md 115)이 아니다. 칩은 개수 없이(공휴일 하나만 세어 "1개" 로 두지 않는다), 표면의 "내 캘린더" 자리에만
 * 실패 안내 + [다시 시도](빈 목록으로 보이지 않는다 — result-section.md). 일정을 못 받았을 때 칩을 걷는 것은 머리(showSources)가
 * 맡는다(디자인시스템 판정 2026-12-30 8번).
 */

/** 캘린더 이름 왼쪽의 색 점 — 줄마다 같은 자리에 같은 크기(10)로 둔다. */
const CalendarDot = ({ color }: { color: string }) => (
  <span
    aria-hidden
    className="size-[10px] shrink-0 rounded-full"
    style={{ backgroundColor: color }}
  />
);

/**
 * 기본 캘린더 행 — **끌 수 없는 켬(`locked`)이다.**
 *
 * 기본 캘린더는 서버가 자동으로 대입하는 자리라 숨기면 방금 만든 일정이 곧바로 안 보인다.
 * 서버도 이 캘린더의 표시 토글을 400 으로 막으므로 켜고 끄는 칸을 살려 두면 누르는 순간 에러만 난다.
 * 그래서 칸만 막힌 켬(체크 + 막힘 — 포커스에서 빠지고 줄은 누르지 못한다)으로 두고, 제목 · 색 점 · `기본` 배지는
 * 보통 색 그대로 둔다 — 줄 전체를 회색으로 막으면 "꺼진 것" 으로 읽히고 색 점이 사라진다. 끌 수 없는 까닭은 `기본` 배지가 말한다
 * (list.md "끌 수 없는 켬 — 칸만 막는다", 2026-10-29 사용자 결정 B). 낭독은 "{이름}, 기본, 체크됨, 사용할 수 없음".
 */
const DefaultCalendarItem = ({ calendar }: { calendar: UserCalendar }) => {
  const { t } = useTranslation("calendar");
  const color = getPaletteByColor(calendar.color).color;

  return (
    <ListCheckItem
      locked
      prefix={<CalendarDot color={color} />}
      title={
        <>
          {calendar.calendarName}{" "}
          <Badge title={t("cannotHideDefault")} className="align-[2px]">
            {t("default")}
          </Badge>
        </>
      }
    />
  );
};

const UserCalendarItem = ({ calendar }: { calendar: UserCalendar }) => {
  const { toggleCalendarVisibility, pendingCalendarIds } = useCalendar();
  const pending = pendingCalendarIds.has(calendar.rowId);
  const color = getPaletteByColor(calendar.color).color;

  // 켜는 중 — 체크 자리에 ds 스피너, 줄은 잠근다(누르는 줄이 아니다)
  if (pending) {
    return (
      <ListItem
        aria-busy
        prefix={
          <span className="flex items-center gap-x3">
            <ProgressCircle size="24" aria-hidden className="shrink-0" />
            <CalendarDot color={color} />
          </span>
        }
        title={calendar.calendarName}
      />
    );
  }

  return (
    <ListCheckItem
      checked={calendar.isVisible}
      onCheckedChange={() => toggleCalendarVisibility(calendar.rowId)}
      prefix={<CalendarDot color={color} />}
      title={calendar.calendarName}
    />
  );
};

const BuiltinSourceItem = ({ source }: { source: IBuiltinSource }) => {
  const { t } = useTranslation("calendar");
  const { toggleBuiltinSource } = useCalendar();

  return (
    <ListCheckItem
      checked={source.enabled}
      onCheckedChange={() => toggleBuiltinSource(source.id)}
      prefix={
        <Flag
          aria-hidden
          className="size-[16px] shrink-0"
          style={{
            color: source.enabled
              ? getPaletteByColor(source.color).color
              : undefined,
          }}
        />
      }
      title={t(`source.${source.id}`)}
    />
  );
};

/** 캘린더 고르기 내용 — Popover · Bottom Sheet 양쪽에서 재사용 */
const CalendarSourceContent = ({ onManage }: { onManage: () => void }) => {
  const { t } = useTranslation("calendar");
  const { builtinSources, userCalendars, userCalendarsQuery } = useCalendar();
  const mineId = useId();
  const otherId = useId();

  return (
    <>
      <ListHeader as="h3" id={mineId}>
        {t("shareSection.myCalendars")}
      </ListHeader>
      {loadFailed(userCalendarsQuery) ? (
        <PickFailure
          title={t("shareSection.loadFailed")}
          query={userCalendarsQuery}
        />
      ) : (
        <ListCheckGroup aria-labelledby={mineId}>
          {userCalendars.map((calendar) =>
            calendar.isDefault ? (
              <DefaultCalendarItem key={calendar.rowId} calendar={calendar} />
            ) : (
              <UserCalendarItem key={calendar.rowId} calendar={calendar} />
            ),
          )}
        </ListCheckGroup>
      )}

      {/* 기타 소스 — 공휴일만 (가계부/할일 제거).
          공휴일은 백엔드가 매일 동기화하므로 표시 토글만 두고 관리 진입점은 없다. */}
      <ListHeader as="h3" id={otherId}>
        {t("otherSources")}
      </ListHeader>
      <ListCheckGroup aria-labelledby={otherId}>
        {builtinSources
          .filter((source) => source.id === "holiday")
          .map((source) => (
            <BuiltinSourceItem key={source.id} source={source} />
          ))}
      </ListCheckGroup>

      {/* 캘린더 관리 · 공유 설정 링크 — 화면을 옮기는 줄이라 꺾쇠(18) */}
      <List className="pb-x2">
        <ListButtonItem
          title={t("manageShare")}
          suffix={
            <ChevronRight
              aria-hidden
              className="size-[18px] text-fg-neutral-subtle"
            />
          }
          onClick={onManage}
        />
      </List>
    </>
  );
};

const CalendarSourceToggle = () => {
  const { t } = useTranslation("calendar");
  const { builtinSources, userCalendars, userCalendarsQuery } = useCalendar();
  const calendarsFailed = loadFailed(userCalendarsQuery);
  // 목록을 아직 받지 않았다(실패도 아니다) — 개수를 모른다
  const calendarsLoading =
    userCalendarsQuery.data === undefined && !calendarsFailed;
  const wide = useWideSurface();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  // 관리·공유는 설정의 "캘린더 관리·공유" 탭으로 이동 (별도 dialog 폐지)
  const goManageShare = () => {
    setOpen(false);
    navigate("/desk/settings?section=calendar-share");
  };

  // 칩 앞 점 — 보이는 캘린더 최대 3개 + builtin 소스 색상.
  // 드롭다운 항목(getPaletteByColor)과 동일하게 dark-aware 변환 — raw hex 직접 주입 시
  // 다크모드 light 변형 swap 이 안 돼 앱과 색이 어긋나던 버그 fix (앱 solidSwatchColor 정합).
  // 목록을 못 받았으면 점을 두지 않는다 — 공휴일 점만 남기면 공휴일만 켠 것으로 읽힌다(디자인시스템 판정 19번, 앱과 같다)
  const dotColors = calendarsFailed
    ? []
    : [
        ...userCalendars
          .filter((c) => isCalendarShown(c))
          .map((c) => getPaletteByColor(c.color).color),
        ...builtinSources
          .filter((s) => s.enabled)
          .map((s) => getPaletteByColor(s.color).color),
      ].slice(0, 3);

  const totalCount =
    userCalendars.filter((c) => isCalendarShown(c)).length +
    builtinSources.filter((s) => s.enabled).length;

  const chip = (
    <Chip
      variant="outlineWeak"
      size={wide ? "small" : "medium"}
      suffixIcon={<ChevronDown />}
      aria-haspopup="dialog"
      aria-label={
        calendarsFailed
          ? t("title")
          : t("sourceChipLabel", { count: totalCount })
      }
      onClick={wide ? undefined : () => setOpen(true)}
    >
      {/* 점이 없으면(목록 실패 · 다 끈 "0개") 점 자리도 두지 않는다 — 빈 묶음이 칩 안 사이 6 을 글 앞에 더한다(앱 leading: null) */}
      {dotColors.length > 0 && (
        <span aria-hidden className="flex items-center">
          {dotColors.map((color, i) => (
            <span
              key={i}
              className={`size-[8px] shrink-0 rounded-full ${i > 0 ? "-ml-0.5" : ""}`}
              style={{ backgroundColor: color }}
            />
          ))}
        </span>
      )}
      {/* 캘린더 목록을 못 받았으면 개수를 모른다 — 수 대신 "캘린더"(칩이 여는 표면의 제목, 앱과 같은 글 — 판정 17 · 19번) */}
      <span aria-hidden>
        {calendarsFailed ? t("title") : t("sourceCount", { count: totalCount })}
      </span>
    </Chip>
  );

  // 받는 중 — 칩 자리에 칩 모양 스켈레톤(알약, 폭 72 — 점 셋 + "{n}개" + 꺾쇠의 보통 폭). 높이는 칩처럼 글 줄 높이 + (칩 높이 − 19):
  // small 32 · medium 36 이고 글자 크기를 따라 는다(chip-variants 와 같은 셈). 0 ~ 1초는 자리만(스켈레톤 시간표). 공휴일 하나만 세어
  // "1개" 로 두지 않는다(content-placeholder.md "숫자 자리를 … 채우지 않습니다", 앱 #802 · 디자인시스템 판정 19번)
  if (calendarsLoading) {
    return (
      <Skeleton
        radius="full"
        className={
          wide
            ? // 1280 이상은 회색 바닥 위 — 면(bg-neutral-weak)이 바닥과 같은 색이라 칩과 같은 안쪽 1px 테두리(skeleton.md 84줄)
              "h-[calc(var(--text-t4--line-height)+13px)] w-[72px] shrink-0 shadow-[inset_0_0_0_1px_var(--color-stroke-neutral-weak)]"
            : // 768 ~ 1279 도 회색 바닥 위 — 같은 테두리. 768 미만은 흰 면 위라 두지 않는다
              "h-[calc(var(--text-t4--line-height)+17px)] w-[72px] shrink-0 md:shadow-[inset_0_0_0_1px_var(--color-stroke-neutral-weak)]"
        }
      />
    );
  }

  if (wide) {
    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>{chip}</PopoverTrigger>
        <PopoverContent
          align="end"
          aria-label={t("title")}
          className="w-[320px]"
        >
          <div className="max-h-[inherit] overflow-y-auto overscroll-contain">
            <CalendarSourceContent onManage={goManageShare} />
          </div>
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <>
      {chip}
      <BottomSheet open={open} onOpenChange={setOpen}>
        <BottomSheetContent title={t("title")} aria-describedby={undefined}>
          <BottomSheetBody scrollFog>
            <div className="-mx-x6">
              <CalendarSourceContent onManage={goManageShare} />
            </div>
          </BottomSheetBody>
        </BottomSheetContent>
      </BottomSheet>
    </>
  );
};

export { CalendarSourceToggle };
