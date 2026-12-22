import { loadFailed, retryingFailure } from "@/shared/api";
import { useId, useState, type ReactNode } from "react";
import { cn } from "@/shared/lib/cn";
import { useTranslation } from "react-i18next";
import {
  BarChart3,
  Bell,
  CalendarClock,
  CreditCard,
  FileBarChart,
  Mail,
  Moon,
  Target,
  Users,
  Vibrate,
  Volume2,
  Zap,
} from "lucide-react";
import {
  useCurrentUser,
  usePreferenceEditor,
  type EmailFrequency,
  type NotificationSound,
} from "@/features/user";
import {
  BottomSheet,
  BottomSheetBody,
  BottomSheetContent,
  BottomSheetFooter,
} from "@/shared/ds/bottom-sheet";
import { Button } from "@/shared/ds/button";
import { Card } from "@/shared/ds/card";
import { useInputButtonSurface } from "@/shared/ds/input-button";
import {
  List,
  ListButtonItem,
  ListHeader,
  ListItem,
  ListRadioGroup,
  ListRadioItem,
  ListSwitchItem,
} from "@/shared/ds/list";
import {
  Popover,
  PopoverBody,
  PopoverContent,
  PopoverFooter,
  PopoverTrigger,
} from "@/shared/ds/popover";
import { ResultSection } from "@/shared/ds/result-section";
import { Skeleton } from "@/shared/ds/skeleton";
import { Slider, SliderValue } from "@/shared/ds/slider";
import { useToggleFail } from "@/shared/lib/confirm-fail";
import {
  TimePicker,
  formatTimeValue,
  type TimeValue,
} from "@/shared/ds/time-picker";
import { ManagerHead } from "@/shared/ui/groo/manager-layout";
import { SliderSkeleton } from "@/shared/ui/groo/slider-skeleton";
import { SwitchSkeleton } from "@/shared/ui/groo/switch-skeleton";
import { SETTINGS_SUBPAGE_TITLE_ID } from "@/shared/ui/groo/settings-frame-context";

const ICON = { "aria-hidden": true } as const;

/** 알림 종류 일곱 — 앞 아이콘은 그림 TYPES 의 이름 그대로(I-15 49). */
const NOTIFY_ROWS: {
  field:
    | "notifyPayment"
    | "notifyBudget"
    | "notifyAutoRecord"
    | "notifyDutchPay"
    | "notifyCalendar"
    | "notifyWeeklyReport"
    | "notifyMonthlyReport";
  icon: ReactNode;
  titleKey: string;
  descKey: string;
}[] = [
  {
    field: "notifyPayment",
    icon: <CreditCard {...ICON} />,
    titleKey: "rows.payment.title",
    descKey: "rows.payment.desc",
  },
  {
    field: "notifyBudget",
    icon: <Target {...ICON} />,
    titleKey: "rows.budget.title",
    descKey: "rows.budget.desc",
  },
  {
    field: "notifyAutoRecord",
    icon: <Zap {...ICON} />,
    titleKey: "rows.autoRecord.title",
    descKey: "rows.autoRecord.desc",
  },
  {
    field: "notifyDutchPay",
    icon: <Users {...ICON} />,
    titleKey: "rows.dutchPay.title",
    descKey: "rows.dutchPay.desc",
  },
  {
    field: "notifyCalendar",
    icon: <CalendarClock {...ICON} />,
    titleKey: "rows.calendar.title",
    descKey: "rows.calendar.desc",
  },
  {
    field: "notifyWeeklyReport",
    icon: <BarChart3 {...ICON} />,
    titleKey: "rows.weeklyReport.title",
    descKey: "rows.weeklyReport.desc",
  },
  {
    field: "notifyMonthlyReport",
    icon: <FileBarChart {...ICON} />,
    titleKey: "rows.monthlyReport.title",
    descKey: "rows.monthlyReport.desc",
  },
];

const SOUND_OPTIONS: { value: NotificationSound; labelKey: string }[] = [
  { value: "CHIME", labelKey: "sound.options.CHIME" },
  { value: "DEFAULT", labelKey: "sound.options.DEFAULT" },
  { value: "NONE", labelKey: "sound.options.NONE" },
];

const EMAIL_FREQ_OPTIONS: { value: EmailFrequency; labelKey: string }[] = [
  { value: "DAILY", labelKey: "email.frequency.DAILY" },
  { value: "WEEKLY", labelKey: "email.frequency.WEEKLY" },
  { value: "MONTHLY", labelKey: "email.frequency.MONTHLY" },
];

/** 들인 줄(시작 · 종료 · 발송 주기) — 앞 아이콘 자리(22)만큼 비워 제목이 부모 제목 줄에 선다(왼쪽 58). */
// 예산 알림 기준(%) 범위 — 슬라이더와 받는 동안의 자리(양 끝 표식)가 같은 글을 쓴다
const THRESHOLD_MIN = 50;
const THRESHOLD_MAX = 100;
const pct = (v: number) => `${v}%`;

const INDENT = <span aria-hidden className="inline-block w-[22px]" />;

const toTime = (hhmm: string): TimeValue | undefined =>
  /^\d{2}:\d{2}$/.test(hhmm)
    ? { hour: Number(hhmm.slice(0, 2)), minute: Number(hhmm.slice(3, 5)) }
    : undefined;

/** 스위치 줄 — 켬 · 끔은 누르는 순간 적용(요청 중에도 막지 않는다). 불러오는 동안은 값 자리(스위치 · 값에 따라 바뀌는 설명)만 Skeleton. */
function SwitchRow({
  loading,
  icon,
  title,
  detail,
  detailLoading,
  checked,
  disabled,
  onChange,
}: {
  loading: boolean;
  icon: ReactNode;
  title: string;
  detail?: ReactNode;
  /** 설명이 값에 따라 바뀌는 줄 — 불러오는 동안은 글 대신 Skeleton(사실처럼 보이지 않게) */
  detailLoading?: boolean;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  // 불러오는 동안 — 켜짐 · 꺼짐은 서버 값이라 막힌 꺼짐 스위치(값이 오기 전의 대체값)로 그리지 않고 스위치 크기 값 조각을 둔다
  // (디자인시스템 판정 · skeleton.md "무엇으로 기다리나" 값 조각). 줄은 누를 수 없고 초점도 받지 않는 보기 줄이다. 줄 이름 · 설명은
  // 진짜 글이고, 값에 따라 바뀌는 설명만 글 자리 스켈레톤이다
  if (loading)
    return (
      <ListItem
        prefix={icon}
        title={title}
        detail={
          detailLoading ? (
            <Skeleton radius="4" text="t3" className="w-[160px]" />
          ) : (
            detail
          )
        }
        suffix={<SwitchSkeleton />}
      />
    );
  return (
    <ListSwitchItem
      prefix={icon}
      title={title}
      detail={detail}
      checked={checked}
      disabled={disabled}
      onCheckedChange={onChange}
    />
  );
}

/** 값 줄 — 누르면 고르는 면(1280 미만 시트 · 이상 팝오버)이 열린다. 값은 오른쪽 끝선 하나, 꺾쇠 없음. */
/** 고르는 묶음의 이름 — 시트 제목을 잇거나(aria-labelledby) 팝오버에서 이름을 단다(aria-label) */
type PickName = { "aria-label": string } | { "aria-labelledby": string };

function PickRow({
  indent,
  icon,
  title,
  value,
  loading,
  disabled,
  done,
  onOpen,
  children,
}: {
  indent?: boolean;
  icon?: ReactNode;
  title: string;
  value: string;
  loading: boolean;
  disabled?: boolean;
  /** 바닥 "완료" — 시각 고르기만(고르는 동안 값은 그대로, 완료에 들어간다). 목록 고르기는 누르면 바로 넣고 닫힌다 */
  done?: { label: string; onDone: () => void };
  /** 열 때 — 고르는 값(draft)을 지금 서버 값으로 다시 잡는다 */
  onOpen?: () => void;
  /**
   * 고르는 면 안 — close 로 닫는다. name 은 고르는 묶음의 이름 — 시트는 같은 글의 시트 제목을 잇고(aria-labelledby), 보이는 제목이
   * 없는 팝오버는 이름을 단다(같은 글을 두 번 두지 않는다 — list.md ARIA)
   */
  children: (close: () => void, name: PickName) => ReactNode;
}) {
  const wide = useInputButtonSurface() === "popover";
  const titleId = useId();
  const name: PickName = wide
    ? { "aria-label": title }
    : { "aria-labelledby": titleId };
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const change = (next: boolean) => {
    if (next) onOpen?.();
    setOpen(next);
  };
  const prefix = indent ? INDENT : icon;
  if (loading)
    return (
      <ListItem
        prefix={prefix}
        title={title}
        suffix={<Skeleton radius="4" text="t5" className="w-[64px]" />}
      />
    );
  const doneButton = done ? (
    <Button
      onClick={() => {
        done.onDone();
        close();
      }}
    >
      {done.label}
    </Button>
  ) : null;
  const row = (
    <ListButtonItem
      prefix={prefix}
      title={title}
      suffix={
        // 막히면 값도 막힘 색(뒤 붙이개 색을 덮지 않는다)
        <span className={disabled ? undefined : "text-fg-neutral-muted"}>
          {value}
        </span>
      }
      suffixText
      disabled={disabled}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={wide ? undefined : () => change(true)}
    />
  );
  return wide ? (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger asChild>{row}</PopoverTrigger>
      <PopoverContent aria-label={title} align="end">
        <PopoverBody>{children(close, name)}</PopoverBody>
        {doneButton && <PopoverFooter>{doneButton}</PopoverFooter>}
      </PopoverContent>
    </Popover>
  ) : (
    <>
      {row}
      {/* 시각 줄(done 이 있는 시트)은 휠이라 끌어서 안 닫는다 */}
      <BottomSheet open={open} dismissible={!done} onOpenChange={change}>
        <BottomSheetContent title={<span id={titleId}>{title}</span>}>
          <BottomSheetBody>{children(close, name)}</BottomSheetBody>
          {doneButton && <BottomSheetFooter>{doneButton}</BottomSheetFooter>}
        </BottomSheetContent>
      </BottomSheet>
    </>
  );
}

/** 시각 줄 — 12시간 · 1분 단위 Time Picker, "완료" 에 들어간다. */
function TimeRow({
  title,
  value,
  loading,
  disabled,
  doneLabel,
  onPick,
}: {
  title: string;
  value: string;
  loading: boolean;
  disabled?: boolean;
  doneLabel: string;
  onPick: (hhmm: string) => void;
}) {
  const current = toTime(value);
  const [draft, setDraft] = useState<TimeValue | undefined>(current);
  return (
    <PickRow
      indent
      title={title}
      value={formatTimeValue(current)}
      loading={loading}
      disabled={disabled}
      // 열 때마다 지금 서버 값에서 시작 — 완료 없이 닫은 값은 버린다
      onOpen={() => setDraft(current)}
      done={{
        label: doneLabel,
        onDone: () => {
          const v = draft ?? current ?? { hour: 22, minute: 0 };
          const pad = (n: number) => String(n).padStart(2, "0");
          onPick(`${pad(v.hour)}:${pad(v.minute)}`);
        },
      }}
    >
      {() => (
        <div className="flex justify-center">
          <TimePicker
            aria-label={title}
            value={draft}
            onValueChange={setDraft}
            minuteStep={1}
            autoFocus
          />
        </div>
      )}
    </PickRow>
  );
}

/** 묶음 제목 — List Header boldSolid · h2(폰) / h3(카드 안). 위 16, 첫 묶음은 8. */
function Group({
  title,
  headingAs,
  first,
  children,
}: {
  title: string;
  headingAs: "h2" | "h3";
  first?: boolean;
  children: ReactNode;
}) {
  const hid = useId();
  return (
    <section>
      <ListHeader
        as={headingAs}
        id={hid}
        variant="boldSolid"
        className={first ? "pt-x2" : "pt-x4"}
      >
        {title}
      </ListHeader>
      {children && <List aria-labelledby={hid}>{children}</List>}
    </section>
  );
}

export function NotificationsManager({ mobile }: { mobile: boolean }) {
  const { t } = useTranslation("notification");
  const { t: tc } = useTranslation("common");
  const toggleFail = useToggleFail();
  // 누르는 순간 화면이 바뀌고(낙관적) 키 하나씩 저장한다. 실패하면 서버 값으로 되돌리고 critical 스낵바 고정 글 —
  // 요청은 silent · [다시 시도] 없음(스위치를 다시 누르는 것이 재시도, I-15 덧붙임 14-1 M1). 값 줄 · 슬라이더도 같다.
  const {
    pref,
    query: preferencesQ,
    save,
  } = usePreferenceEditor((error) =>
    toggleFail(error, t("settingsSaveFailed")),
  );
  const { data: currentUser, isLoading: userLoading } = useCurrentUser();

  const isLoading = preferencesQ.isLoading;

  const pushEnabled = pref?.pushEnabled ?? true;
  const warnThreshold = pref?.budgetAlertThreshold ?? 85;
  const quietHoursEnabled = pref?.quietHoursEnabled ?? false;
  const quietHoursStart = pref?.quietHoursStart ?? "22:00";
  const quietHoursEnd = pref?.quietHoursEnd ?? "07:00";
  const notificationSound: NotificationSound =
    pref?.notificationSound ?? "DEFAULT";
  const vibrationEnabled = pref?.vibrationEnabled ?? true;
  const emailEnabled = pref?.emailEnabled ?? false;
  const emailFrequency: EmailFrequency = pref?.emailFrequency ?? "WEEKLY";

  // 예산 경고 기준을 끄는 동안의 값 — 머리 값 · 손잡이가 따라가고, 놓으면 저장한다
  const [drag, setDrag] = useState<number | null>(null);
  const thresholdLabelId = useId();
  const shownThreshold = drag ?? warnThreshold;

  const headingAs = mobile ? "h2" : "h3";
  // 맨 위 목록(푸시 알림)의 이름은 화면 제목(폰 상단 바 · 데스크톱 머리 "알림 설정") — 같은 글을 aria-label 로 두 번 두지 않는다(list.md ARIA)
  const headId = useId();
  const head = !mobile && (
    <ManagerHead
      titleId={headId}
      title={t("prefs.title")}
      description={t("prefs.description")}
    />
  );
  // 폰은 설정 화면의 남은 높이를 채운다 — 실패 · 쓸 수 없음이 남은 자리의 가운데에 선다(result-section.md "놓인 자리의 가운데")
  const wrap = (content: ReactNode) => (
    <div className={cn("flex flex-col", mobile && "flex-1")}>
      {head}
      {mobile ? (
        <div className="flex flex-1 flex-col pb-x6">{content}</div>
      ) : (
        <Card body="list">
          <div className="pb-x6">{content}</div>
        </Card>
      )}
    </div>
  );

  if (loadFailed(preferencesQ)) {
    return wrap(
      <ResultSection
        kind="failure"
        size={mobile ? "large" : "medium"}
        title={t("prefsLoadFailed.title")}
        description={t("loadFailed.desc")}
        primaryAction={{
          label: tc("retry"),
          loading: retryingFailure(preferencesQ),
          onClick: () => void preferencesQ.refetch(),
        }}
      />,
    );
  }

  const off = !pushEnabled;
  return wrap(
    <>
      {/* 푸시 알림 — 맨 위 줄(묶음 제목 없음) */}
      {/* 폰은 상단 바 바로 아래(T21 = 0), 카드 안은 위 8 */}
      <div className={mobile ? undefined : "pt-x2"}>
        <List aria-labelledby={mobile ? SETTINGS_SUBPAGE_TITLE_ID : headId}>
          <SwitchRow
            loading={isLoading}
            icon={<Bell {...ICON} />}
            title={t("push.title")}
            detail={pushEnabled ? t("push.on") : t("push.off")}
            detailLoading
            checked={pushEnabled}
            onChange={(v) => save({ pushEnabled: v })}
          />
        </List>
      </div>

      <Group title={t("types.title")} headingAs={headingAs}>
        {NOTIFY_ROWS.map((row) => (
          <SwitchRow
            key={row.field}
            loading={isLoading}
            icon={row.icon}
            title={t(row.titleKey)}
            detail={
              // 예산 알림 설명은 DB 기준값(budget_alert_threshold) 기반 — 아래 기준 줄과 같은 값
              row.field === "notifyBudget"
                ? t("rows.budget.desc", { threshold: warnThreshold })
                : t(row.descKey)
            }
            detailLoading={row.field === "notifyBudget"}
            checked={pref?.[row.field] ?? true}
            disabled={off}
            onChange={(v) => save({ [row.field]: v })}
          />
        ))}
      </Group>

      {/* 예산 알림 기준 — 눈금 없이 양 끝 표식 */}
      <Group title={t("threshold.title")} headingAs={headingAs}>
        <li className="list-none px-global-gutter pb-x4 pt-x1">
          <div className="flex items-baseline justify-between gap-x2">
            <span
              id={thresholdLabelId}
              className="font-medium text-t4 text-fg-neutral"
            >
              {t("threshold.label")}
            </span>
            {isLoading ? (
              // 머리 값 자리 — 머리 줄은 글 바닥선 맞춤이라 글 없는 조각만 두면 조각 바닥이 바닥선에 앉아 줄이 4 높아진다(받은 뒤 아래가
              // 4 올라간다). 머리 값과 같은 글 상자(폭 0 글자)에 조각을 담아 바닥선 · 높이를 받은 뒤와 같게 둔다
              <SliderValue className="inline-flex items-center">
                {"\u200b"}
                <Skeleton radius="4" text="t5" className="w-[40px]" />
              </SliderValue>
            ) : (
              <SliderValue>{pct(shownThreshold)}</SliderValue>
            )}
          </div>
          <div className="pt-x2">
            {isLoading ? (
              // 받는 동안 — 기본 자리(85%)의 막힌 슬라이더는 대체값이라 그리지 않고, 트랙 + 손잡이 전체를 값 조각 하나로(slider.md
              // "값을 받는 동안", groo-design #324). 양 끝 표식은 글 그대로, 자리(손잡이 줄 44 · 표식 줄)는 Slider 와 같아 값이 와도 안 밀린다
              <SliderSkeleton
                className="!pt-0"
                start={pct(THRESHOLD_MIN)}
                end={pct(THRESHOLD_MAX)}
              />
            ) : (
              <Slider
                aria-labelledby={thresholdLabelId}
                // 값 말풍선 자리(위 24)는 쓰지 않는다 — 머리 줄이 값을 보인다
                className="!pt-0"
                min={THRESHOLD_MIN}
                max={THRESHOLD_MAX}
                step={5}
                value={shownThreshold}
                formatValue={pct}
                onValueChange={setDrag}
                onValueCommit={(v) => {
                  setDrag(null);
                  save({ budgetAlertThreshold: v });
                }}
              />
            )}
          </div>
          <p className="m-0 mt-x2 text-t3 text-fg-neutral-subtle">
            {t("threshold.desc")}
          </p>
        </li>
      </Group>

      <Group title={t("quiet.title")} headingAs={headingAs}>
        <SwitchRow
          loading={isLoading}
          icon={<Moon {...ICON} />}
          title={t("quiet.use.title")}
          detail={t("quiet.use.desc")}
          disabled={off}
          checked={quietHoursEnabled}
          onChange={(v) => save({ quietHoursEnabled: v })}
        />
        {/* 방해 금지를 끄면(또는 푸시를 끄면) 시작 · 종료 줄은 숨기지 않고 막힘 색으로 값을 보여 준다 */}
        {
          <>
            <TimeRow
              title={t("quiet.start")}
              value={quietHoursStart}
              disabled={off || !quietHoursEnabled}
              loading={isLoading}
              doneLabel={tc("done")}
              onPick={(v) => save({ quietHoursStart: v })}
            />
            <TimeRow
              title={t("quiet.end")}
              value={quietHoursEnd}
              disabled={off || !quietHoursEnabled}
              loading={isLoading}
              doneLabel={tc("done")}
              onPick={(v) => save({ quietHoursEnd: v })}
            />
          </>
        }
      </Group>

      <Group title={t("sound.title")} headingAs={headingAs}>
        <PickRow
          icon={<Volume2 {...ICON} />}
          title={t("sound.notif.title")}
          value={t(`sound.options.${notificationSound}`)}
          disabled={off}
          loading={isLoading}
        >
          {(close, name) => (
            <ListRadioGroup
              {...name}
              value={notificationSound}
              onReselect={close}
              onValueChange={(v) => {
                save({ notificationSound: v as NotificationSound });
                close();
              }}
            >
              {SOUND_OPTIONS.map((o) => (
                <ListRadioItem
                  key={o.value}
                  value={o.value}
                  title={t(o.labelKey)}
                />
              ))}
            </ListRadioGroup>
          )}
        </PickRow>
        <SwitchRow
          loading={isLoading}
          icon={<Vibrate {...ICON} />}
          title={t("sound.vibration.title")}
          detail={t("sound.vibration.desc")}
          disabled={off}
          checked={vibrationEnabled}
          onChange={(v) => save({ vibrationEnabled: v })}
        />
      </Group>

      <Group title={t("email.title")} headingAs={headingAs}>
        <SwitchRow
          loading={isLoading}
          icon={<Mail {...ICON} />}
          title={t("email.receive.title")}
          detail={currentUser?.userEmail ?? t("email.empty")}
          detailLoading={userLoading}
          checked={emailEnabled}
          onChange={(v) => save({ emailEnabled: v })}
        />
        {emailEnabled && (
          <PickRow
            indent
            title={t("email.frequency.label")}
            value={t(`email.frequency.${emailFrequency}`)}
            loading={isLoading}
          >
            {(close, name) => (
              <ListRadioGroup
                {...name}
                value={emailFrequency}
                onReselect={close}
                onValueChange={(v) => {
                  save({ emailFrequency: v as EmailFrequency });
                  close();
                }}
              >
                {EMAIL_FREQ_OPTIONS.map((o) => (
                  <ListRadioItem
                    key={o.value}
                    value={o.value}
                    title={t(o.labelKey)}
                  />
                ))}
              </ListRadioGroup>
            )}
          </PickRow>
        )}
      </Group>
    </>,
  );
}
