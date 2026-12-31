import { useId, useState, type ReactNode } from "react";
import { cn } from "@/shared/lib/cn";
import { useTranslation } from "react-i18next";
import { ChevronRight, KeyRound, MessageCircle } from "lucide-react";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/shared/ds/alert-dialog";
import { Button } from "@/shared/ds/button";
import { Callout } from "@/shared/ds/callout";
import { Card } from "@/shared/ds/card";
import { Field } from "@/shared/ds/field";
import { Input } from "@/shared/ds/input";
import {
  List,
  ListButtonItem,
  ListItem,
  ListSwitchItem,
} from "@/shared/ds/list";
import { ResultSection } from "@/shared/ds/result-section";
import { Skeleton } from "@/shared/ds/skeleton";
import { useSnackbar } from "@/shared/ds/snackbar";
import { ManagerHead } from "@/shared/ui/groo/manager-layout";
import { SwitchSkeleton } from "@/shared/ui/groo/switch-skeleton";
import { SETTINGS_SUBPAGE_TITLE_ID } from "@/shared/ui/groo/settings-frame-context";
import { loadFailed, retryingFailure } from "@/shared/api";
import { useIsMounted } from "@/shared/lib/use-is-mounted";
import {
  AssistantConsentDialog,
  AssistantKeyDialog,
  COST_DEFAULT,
  COST_MIN,
  assistErrorCode,
  assistErrorText,
  assistRetryText,
  checkCost,
  dollars,
  formatAssistantStamp,
  useAssistantStatus,
  useDeleteAssistantKey,
  useUpdateAssistantSettings,
  type AssistAction,
  type AssistantSettingsBody,
  type AssistantStatus,
} from "@/features/assistant";

const ICON = { size: 22, strokeWidth: 2 } as const;

/**
 * 설정 > 담다 챗봇(④-a) — 스위치(기본 꺼짐) · 키 줄(등록 여부와 시각만) · 하루 요금 상한 칸.
 *
 * 쓸 수 없는 사람(`available=false`)에게는 설정 목록에서 이 구획을 숨긴다(`useVisibleMenuGroups`). 주소로 들어오면 "쓸 수 없어요" 한 장.
 * 처음 켤 때 · 동의의 판이 낮을 때(`consentRequired`)는 알림 한 장(`AssistantConsentDialog`)을 거쳐야 켜진다.
 * 폰은 흰 면 하나, 768 이상은 제목 줄(`ManagerHead`) + 카드 하나(알림 설정과 같은 갈래).
 */
export function AssistantSection({ mobile }: { mobile: boolean }) {
  const { t } = useTranslation("assistant");
  const { t: tSettings } = useTranslation("settings");
  const { t: tDs } = useTranslation("ds");
  const { t: tc } = useTranslation("common");
  const statusQ = useAssistantStatus();
  const status = statusQ.data;
  // 설정 목록의 이름은 화면 제목(폰 상단 바 "담다 챗봇" · 데스크톱 머리) — 같은 글을 aria-label 로 두 번 두지 않는다(list.md ARIA)
  const headId = useId();
  const nameId = mobile ? SETTINGS_SUBPAGE_TITLE_ID : headId;

  const head = !mobile && (
    <ManagerHead
      titleId={headId}
      title={t("settings.section")}
      description={tSettings("sections.assistant.desc")}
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

  if (loadFailed(statusQ)) {
    return wrap(
      <ResultSection
        kind="failure"
        size={mobile ? "large" : "medium"}
        title={t("settings.loadError")}
        description={tc("loadFailedDesc")}
        primaryAction={{
          label: tDs("common.retry"),
          loading: retryingFailure(statusQ),
          onClick: () => void statusQ.refetch(),
        }}
      />,
    );
  }

  if (!status) return wrap(<LoadingRows nameId={nameId} />);

  if (!status.available) {
    return wrap(
      <ResultSection
        size={mobile ? "large" : "medium"}
        icon={<MessageCircle />}
        title={t("error.ASSIST_001")}
      />,
    );
  }

  return wrap(<Body status={status} mobile={mobile} nameId={nameId} />);
}

/**
 * 불러오는 동안 — 줄 이름은 진짜 글, 값 자리(켜짐 · 꺼짐 · 값에 따라 바뀌는 설명)만 값 조각 스켈레톤(알림 설정과 같다).
 * 켜짐 · 꺼짐은 서버 값이라 막힌 꺼짐 스위치로 대신하지 않는다 — 스위치 크기 스켈레톤을 둔 보기 줄(누를 수 없고 초점 없음)
 */
function LoadingRows({ nameId }: { nameId: string }) {
  const { t } = useTranslation("assistant");
  const skel = <Skeleton radius="4" text="t3" className="w-[160px]" />;
  return (
    <List aria-labelledby={nameId}>
      <ListItem
        prefix={<MessageCircle {...ICON} />}
        title={t("settings.switch")}
        detail={skel}
        suffix={<SwitchSkeleton />}
      />
      <ListItem
        prefix={<KeyRound {...ICON} />}
        title={t("key.label")}
        detail={skel}
      />
    </List>
  );
}

type Consent = null | { mode: "turnOn" | "again" };

function Body({
  status,
  mobile,
  nameId,
}: {
  status: AssistantStatus;
  mobile: boolean;
  /** 설정 목록의 이름이 되는 화면 제목 id */
  nameId: string;
}) {
  const { t } = useTranslation("assistant");
  const { t: tc } = useTranslation("common");
  const snackbar = useSnackbar();
  const update = useUpdateAssistantSettings();
  const deleteKey = useDeleteAssistantKey();
  const isMounted = useIsMounted();

  const [consent, setConsent] = useState<Consent>(null);
  const [keyOpen, setKeyOpen] = useState(false);
  const [deleteAsk, setDeleteAsk] = useState(false);

  const fail = (error: unknown, action: AssistAction) =>
    snackbar.show({
      message: assistErrorText(t, assistErrorCode(error), {
        max: status.dailyCostMax,
        action,
        left: !isMounted(),
      }),
      tone: "critical",
    });

  const send = (
    action: AssistAction,
    body: AssistantSettingsBody,
    done: string,
    after?: () => void,
  ) =>
    update.mutateAsync(body).then(
      () => {
        after?.();
        snackbar.show({ message: done, tone: "positive" });
      },
      (error: unknown) => {
        // 켜려면 동의가 같이 와야 한다 — 알림을 띄운다(판이 바뀐 사이에도 이 길로 온다)
        if (assistErrorCode(error) === "ASSIST_004" && isMounted()) {
          setConsent({ mode: "turnOn" });
          return;
        }
        // 켜기 · 끄기는 화면에 있으면 [다시 시도] 를 둔다 — 동의 알림은 닫고 띠에서 다시 한다
        const message =
          isMounted() && (action === "turnOn" || action === "turnOff")
            ? assistRetryText(t, assistErrorCode(error), {
                max: status.dailyCostMax,
                action,
              })
            : null;
        if (action === "turnOn") setConsent(null);
        if (message == null) {
          fail(error, action);
          return;
        }
        // 다시 시도도 이 길로 온다 — 그사이 화면을 떠났으면 [다시 시도] 없이 말하고, 동의의 판이 바뀌었으면 알림을 띄운다
        snackbar.show({
          message,
          tone: "critical",
          action: {
            label: tc("retry"),
            onClick: () => void send(action, body, done, after),
          },
        });
      },
    );

  const toggle = (next: boolean) => {
    if (update.isPending) return;
    if (!next) {
      send("turnOff", { enabled: false }, t("settings.turnedOff"));
      return;
    }
    // 동의가 없거나 낮은 판이면 알림 한 장 → 동의해야 켜진다
    if (status.consentAt == null || status.consentRequired) {
      setConsent({ mode: "turnOn" });
      return;
    }
    send("turnOn", { enabled: true }, t("settings.turnedOn"));
  };

  const agree = () => {
    if (!consent) return;
    if (consent.mode === "again") {
      send("consent", { consent: true }, t("settings.turnedOn"), () =>
        setConsent(null),
      );
    } else {
      send(
        "turnOn",
        { enabled: true, consent: true },
        t("settings.turnedOn"),
        () => setConsent(null),
      );
    }
  };

  const consentStamp = formatAssistantStamp(status.consentAt);
  const switchDetail = status.enabled
    ? consentStamp
      ? t("settings.consentAt", { time: consentStamp })
      : undefined
    : status.consentAt != null || status.keyRegistered
      ? t("settings.offNote")
      : t("settings.switchOff");

  const keyStamp = formatAssistantStamp(status.keyRegisteredAt);
  const keyDetail = status.keyRegistered
    ? keyStamp
      ? t("key.registered", { time: keyStamp })
      : t("key.registeredNoTime")
    : t("key.none");

  const gutter = mobile ? "px-global-gutter" : "px-x6";

  return (
    <>
      <List aria-labelledby={nameId}>
        <ListSwitchItem
          prefix={<MessageCircle {...ICON} />}
          title={t("settings.switch")}
          detail={switchDetail}
          checked={status.enabled}
          disabled={update.isPending}
          onCheckedChange={toggle}
        />
        {status.keyRegistered ? (
          // 키가 있으면 줄 전체가 수정 화면을 연다 — 바꾸기 · 지우기는 들어간 화면에(list.md "줄의 동작은 들어간 화면에").
          // 줄 끝에 [바꾸기][지우기] 둘을 두면 큰 글자 · 좁은 화면에서 본문이 한 글자 폭으로 눌린다(QA 5차 8 판정 B)
          <ListButtonItem
            prefix={<KeyRound {...ICON} />}
            title={t("key.label")}
            detail={keyDetail}
            suffix={<ChevronRight aria-hidden />}
            onClick={() => setKeyOpen(true)}
          />
        ) : (
          // 키가 없으면 동작이 [키 넣기] 하나 — 줄 끝 글 단추 그대로
          <ListItem
            prefix={<KeyRound {...ICON} />}
            title={t("key.label")}
            detail={keyDetail}
            suffix={
              <Button
                variant="neutralWeak"
                size="small"
                onClick={() => setKeyOpen(true)}
              >
                {t("key.add")}
              </Button>
            }
          />
        )}
      </List>

      <div className={`flex flex-col gap-x4 pt-x4 ${gutter}`}>
        {status.enabled && status.consentRequired && (
          <Callout
            tone="warning"
            link={{
              label: t("consent.review"),
              onClick: () => setConsent({ mode: "again" }),
            }}
          >
            {t("consent.again")}
          </Callout>
        )}
        <CostLimitField
          // 서버 값이 바뀌면(기본으로 · 다른 기기) 칸을 새로 시작한다
          key={status.dailyCostLimit}
          status={status}
          pending={update.isPending}
          onSave={(value) =>
            send("limit", { dailyCostLimit: value }, t("limit.saved"))
          }
          onReset={() =>
            send("limit", { resetDailyCostLimit: true }, t("limit.saved"))
          }
        />
        <p className="m-0 font-sans text-t3 text-fg-neutral-subtle break-keep [overflow-wrap:break-word]">
          {t("settings.maskNote")}
        </p>
      </div>

      <AssistantConsentDialog
        open={consent != null}
        onOpenChange={(open) => {
          if (!open) setConsent(null);
        }}
        dailyCostLimit={status.dailyCostLimit}
        again={consent?.mode === "again"}
        pending={update.isPending}
        onAgree={agree}
      />

      <AssistantKeyDialog
        open={keyOpen}
        onOpenChange={setKeyOpen}
        replacing={status.keyRegistered}
        dailyCostMax={status.dailyCostMax}
        onDelete={status.keyRegistered ? () => setDeleteAsk(true) : undefined}
      />

      <AlertDialog open={deleteAsk} onOpenChange={setDeleteAsk}>
        <AlertDialogContent>
          <AlertDialogTitle>{t("key.deleteTitle")}</AlertDialogTitle>
          <AlertDialogDescription>{t("key.deleteDesc")}</AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>{tc("cancel")}</AlertDialogCancel>
            <Button
              variant="criticalSolid"
              loading={deleteKey.isPending}
              onClick={() =>
                deleteKey.mutateAsync(undefined).then(
                  () => {
                    setDeleteAsk(false);
                    // 지웠으면 수정 화면도 닫는다 — 지운 키의 수정 화면이 남지 않게
                    setKeyOpen(false);
                    snackbar.show({
                      message: t("key.deleted"),
                      tone: "neutral",
                    });
                  },
                  (error: unknown) => {
                    setDeleteAsk(false);
                    fail(error, "keyDelete");
                  },
                )
              }
            >
              {t("key.delete")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/**
 * 하루 요금 상한 — Field + Input(앞 "$" · 소수 키패드). 값은 글자로만 다룬다(비교는 센트 정수 — `checkCost`).
 * [저장] 은 값이 바뀌고 맞을 때만, [기본으로] 는 직접 정한 값일 때만(앱과 같다). 범위 밖 · 모양 틀림은 칸 아래 오류 글.
 */
function CostLimitField({
  status,
  pending,
  onSave,
  onReset,
}: {
  status: AssistantStatus;
  pending: boolean;
  onSave: (value: string) => void;
  onReset: () => void;
}) {
  const { t } = useTranslation("assistant");
  const current = status.dailyCostLimit;
  const [text, setText] = useState(current);
  const [touched, setTouched] = useState(false);

  const min = dollars(COST_MIN);
  const max = dollars(status.dailyCostMax);
  const checked = checkCost(text, status.dailyCostMax);
  const problem = "problem" in checked ? checked.problem : null;
  const value = "value" in checked ? checked.value : null;
  const changed = value != null && value !== checkCostValue(current, status);
  const showError = touched && problem != null;

  const save = () => {
    setTouched(true);
    if (value == null || !changed || pending) return;
    onSave(value);
  };

  return (
    <Field
      label={t("limit.label")}
      headerAction={
        status.dailyCostCustom ? (
          <Button
            variant="ghost"
            size="xsmall"
            disabled={pending}
            onClick={onReset}
          >
            {t("limit.reset")}
          </Button>
        ) : undefined
      }
      description={t("limit.help", {
        min,
        max,
        default: dollars(COST_DEFAULT),
      })}
      invalid={showError}
      errorMessage={
        showError
          ? problem === "range"
            ? t("limit.outOfRange", { min, max })
            : t("limit.badFormat")
          : undefined
      }
    >
      <div className="flex items-start gap-x2">
        <Input
          rootClassName="min-w-0 flex-1"
          prefix="$"
          inputMode="decimal"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setTouched(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              save();
            }
          }}
        />
        <Button
          variant="neutralWeak"
          size="medium"
          disabled={!changed || pending}
          onClick={save}
        >
          {t("limit.save")}
        </Button>
      </div>
    </Field>
  );
}

/** 서버 값도 같은 모양으로 맞춰 견준다("0.3" · "0.30") */
function checkCostValue(text: string, status: AssistantStatus): string {
  const c = checkCost(text, status.dailyCostMax);
  return "value" in c ? c.value : text;
}
