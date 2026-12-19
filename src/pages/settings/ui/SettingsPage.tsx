import { useLeaveGuard } from "@/shared/ui/groo/leave-guard-context";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useDeviceSize } from "@/shared/lib/groo/responsive";
import {
  useNavigationType,
  useOutletContext,
  useSearchParams,
} from "react-router-dom";
import { focusScreenTitle, useScreenTitle } from "@/shared/ds/top-navigation";
import { BudgetManager } from "@/widgets/budget-manage";
import { CategoryManager } from "@/widgets/category-manage";
import { PresetManager } from "@/widgets/preset-manage";
import { RecurringManager } from "@/widgets/recurring-manage";
import {
  CalendarLabelsSection,
  CalendarManagePage,
  CalendarShareSection,
  TodoTagManager,
} from "@/widgets/calendar-manage";
import { useUserCalendars } from "@/features/user-calendar";
import { MemoTagManager } from "@/widgets/memo-manage";
import { NotificationsManager } from "@/widgets/notification-manage";
import {
  DataExportSection,
  type DataTransferMode,
} from "@/widgets/data-transfer";
import {
  AccountSection,
  AppearanceSection,
  DevicesSection,
  HideAmountsSection,
  SubscriptionSection,
} from "@/widgets/account-settings";
import { AccountManager, SavingGoalManager } from "@/widgets/asset-full";
import { AssistantSection } from "@/widgets/assistant-settings";
import { Card, CardContent } from "@/shared/ui/card";
import { oauthKeys } from "@/shared/config";
import { useQueryClient } from "@tanstack/react-query";
import { useSnackbar } from "@/shared/ds/snackbar";
import {
  SECTION_IDS,
  SECTIONS,
  type SectionDef,
  type SectionId,
} from "../model/sections";
import { linkedProviderName } from "../model/oauth-return";
import { useSettingsBack } from "../model/use-settings-back";
import { useVisibleMenuGroups } from "../model/use-visible-menu-groups";
import { SettingsDesktopFrame } from "./SettingsDesktopFrame";
import { SettingsMobileMenu } from "./SettingsMobileMenu";
import { SettingsTabletFrame } from "./SettingsTabletFrame";
import { SettingsSubpageMobile } from "./SettingsSubpageMobile";
import { SettingsBodySlot } from "./SettingsBodySlot";
import {
  createSettingsBodyHost,
  SettingsHeadSlotReportContext,
} from "../model/settings-body-host";
import { SettingsFrameContext } from "@/shared/ui/groo/settings-frame-context";

type OutletCtx = { onAddTx: () => void; mobile: boolean };

export const SettingsPage = () => {
  const { t } = useTranslation("settings");
  const { mobile } = useOutletContext<OutletCtx>();
  // 폰 머리 오른쪽 "추가" 를 누른 횟수 — 카테고리 본문이 이 값이 바뀔 때 추가 폼을 연다.
  const [addRequests, setAddRequests] = useState<
    Partial<Record<SectionId, number>>
  >({});
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const querySection = (() => {
    const q = searchParams.get("section");
    return q && (SECTION_IDS as string[]).includes(q) ? (q as SectionId) : null;
  })();
  // 섹션은 주소에서만 읽는다 — 기록을 남기므로(changeSection) 뒤로 · 앞으로 가기가 주소만 바꾸고,
  // 상태를 따로 들면 화면과 주소가 어긋난다.
  // 섹션 없는 주소: 폰 · 태블릿(768 ~ 1279)은 설정 메뉴, 1280 이상 두 칸은 카테고리(Q3-B · I-16 30 ~ 31)
  const twoColumn = useDeviceSize() === "desktop";
  const section: SectionId | "menu" =
    querySection ?? (mobile || !twoColumn ? "menu" : "categories");

  const foundSection =
    section === "menu"
      ? null
      : (SECTIONS.find((s) => s.id === section) ?? null);
  // 데이터 화면의 탭 — 머리 제목(폰 상단 바 · 넓은 화면 제목 줄) · 문서 제목이 탭을 따라간다. 가져오기 탭이면 "데이터 가져오기"
  // (QA 5차 관찰 — 가져오기 탭에서도 "데이터 내보내기" 였다). 다른 구역으로 가면 내보내기로 돌아간다(본문이 새로 붙을 때와 같다)
  const [dataMode, setDataMode] = useState<DataTransferMode>("export");
  if (section !== "data" && dataMode !== "export") setDataMode("export");
  const activeSection =
    foundSection?.id === "data" && dataMode === "import"
      ? {
          ...foundSection,
          labelKey: "sections.data.importLabel",
          descKey: "sections.data.importDesc",
        }
      : foundSection;

  const goBack = useSettingsBack(activeSection);
  // 목록 묶음 — 쓸 수 있을 때만 보이는 구역(담다 챗봇)을 거른 것을 세 틀이 같이 쓴다
  const menuGroups = useVisibleMenuGroups();

  // 캘린더 관리(I-09b 21)는 제목이 섹션 이름이 아니라 그 캘린더의 이름이다 — 주소의 `calendar` 로 목록에서 찾는다
  const manageCalendarId = (() => {
    const n = Number(searchParams.get("calendar"));
    return Number.isInteger(n) && n > 0 ? n : null;
  })();
  const manageName = useCalendarManageName(
    section === "calendar-manage",
    manageCalendarId,
  );

  // 문서 제목 "{섹션 이름} - 그루 담다"(메뉴는 "설정") — 셸 ScreenEffects 는 경로만 봐서 ?section= 은 여기서 쓴다.
  // 캘린더 관리는 "{캘린더 이름} - 그루 담다"(이름을 받기 전에는 섹션 이름)
  useScreenTitle(
    activeSection
      ? section === "calendar-manage" && manageName
        ? manageName
        : t(activeSection.labelKey)
      : t("page.title"),
  );
  // 섹션이 바뀌면 본문 맨 위 · 새 제목에 초점 — 처음 열 때는 훔치지 않는다. 뒤로 오기(POP)는 건너뛴다: 같은 주소 안의 섹션 이동은
  // 셸(AppLayout ScreenEffects)이 그 칸의 스크롤 · 누른 요소를 돌려주므로, 여기서 맨 위 + 제목으로 덮으면 타이밍에 따라 둘이 다툰다
  const navType = useNavigationType();
  const lastFocused = useRef(section);
  useEffect(() => {
    if (lastFocused.current === section) return;
    lastFocused.current = section;
    if (navType === "POP") return;
    const frame = requestAnimationFrame(() => focusScreenTitle());
    return () => cancelAnimationFrame(frame);
  }, [section, navType]);

  // 소셜 연동 복귀 처리 — SSO→Google 연동 후 ?linked=<provider>(성공) / ?linkError=<msg>(실패) 를
  // 달고 이 페이지로 돌아온다. 알림 노출 + provider 상태 재조회 + 쿼리 제거.
  //
  // 딱 한 번만 돈다. 예전엔 의존성을 `[]` 로 비워 그걸 표현했는데, 몸통이 실제로 읽는
  // 값들과 어긋나 규칙을 꺼야 했다 — 의존성은 정직하게 적고 "한 번" 은 플래그로 적는다.
  const snackbar = useSnackbar();
  const oauthReturnHandled = useRef(false);
  useEffect(() => {
    if (oauthReturnHandled.current) return;
    const linked = searchParams.get("linked");
    const linkError = searchParams.get("linkError");
    if (!linked && !linkError) return;
    oauthReturnHandled.current = true;

    if (linked) {
      // 표에 있는 값(지금 연결할 수 있는 소셜 = Google)만 알린다 — 주소에 실린 임의 글 · 프로토타입 키(constructor)로는 알림이 없다(앱과 같다)
      const name = linkedProviderName(linked);
      if (name)
        snackbar.show({
          message: t("account.toast.linked", { name }),
          tone: "neutral",
        });
      queryClient.invalidateQueries({ queryKey: oauthKeys.all });
    } else if (linkError) {
      // 그루 계정이 쓴 글(linkError)은 화면에 내지 않는다 — 고정 글만(I-14 10)
      // [다시 시도] 가 없는 띠 — 뒤 문장으로 다시 하라고 말한다(액션 있는 AccountSection 의 linkError 는 한 문장)
      snackbar.show({
        message: t("account.toast.linkReturnError"),
        tone: "critical",
      });
    }

    // 새로고침·뒤로가기 시 알림이 재노출되지 않도록 쿼리스트링 제거 (section 등 나머지는 보존).
    const url = new URL(window.location.href);
    url.searchParams.delete("linked");
    url.searchParams.delete("linkError");
    window.history.replaceState(window.history.state, "", url.toString());
  }, [searchParams, queryClient, t, snackbar]);

  // 섹션 바꾸기 = 기록을 남긴다(push) — 브라우저 뒤로 가기가 설정 안을 거슬러 간다.
  // 같은 섹션을 다시 누르면 아무것도 하지 않는다.
  // 바꾼 채 떠나면 버려지는 화면(금액 가리기)이 맡긴 가드를 먼저 부른다 — 목록 · 태블릿 목록에서 다른 구역을 눌러도 묻는다(단계 5)
  const leaveGuard = useLeaveGuard();
  const changeSection = (next: SectionId | "menu") => {
    if (next === section) return;
    leaveGuard(() => {
      const p = new URLSearchParams(searchParams);
      if (next === "menu") p.delete("section");
      else p.set("section", next);
      // 캘린더 관리의 주소 값은 그 구역 것이다 — 다른 구역으로 가면 남기지 않는다
      p.delete("calendar");
      setSearchParams(p);
    });
  };

  /**
   * 메뉴 항목 클릭.
   * 외부 링크 항목(처리방침 등)은 열 내부 화면이 없으므로 새 탭으로 띄운다.
   */
  const openSection = (s: SectionDef) => {
    if (s.externalUrl) {
      window.open(s.externalUrl, "_blank", "noopener,noreferrer");
      return;
    }
    changeSection(s.id);
  };

  const renderBody = (m: boolean) => {
    if (!activeSection) return null;
    switch (activeSection.id) {
      case "categories":
        return (
          <CategoryManager mobile={m} addRequest={addRequests.categories} />
        );
      case "accounts":
        return <AccountManager mobile={m} addRequest={addRequests.accounts} />;
      case "budget":
        return <BudgetManager mobile={m} />;
      case "goals":
        return <SavingGoalManager mobile={m} />;
      case "recurring":
        return (
          <RecurringManager mobile={m} addRequest={addRequests.recurring} />
        );
      case "presets":
        return <PresetManager mobile={m} addRequest={addRequests.presets} />;
      case "calendar-share":
        return <CalendarShareSection mobile={m} />;
      case "calendar-manage":
        return <CalendarManagePage mobile={m} calendarId={manageCalendarId} />;
      case "calendar-labels":
        return <CalendarLabelsSection mobile={m} />;
      case "todo-tags":
        return <TodoTagManager mobile={m} />;
      case "memo-tags":
        return <MemoTagManager mobile={m} />;
      case "appearance":
        return <AppearanceSection mobile={m} />;
      case "notifications":
        return <NotificationsManager mobile={m} />;
      case "assistant":
        return <AssistantSection mobile={m} />;
      case "data":
        return (
          <DataExportSection
            mobile={m}
            mode={dataMode}
            onModeChange={setDataMode}
          />
        );
      case "account":
        return (
          <AccountSection
            mobile={m}
            onOpenHideAmounts={() => changeSection("hide-amounts")}
            onOpenDevices={() => changeSection("devices")}
            onOpenSubscription={() => changeSection("subscription")}
            onOpenCalendars={() => changeSection("calendar-share")}
          />
        );
      case "hide-amounts":
        // 폰은 자기 셸(← 는 들어온 화면으로), 넓은 화면은 틀 안 패널(‹ 계정) — 같은 부품 · 같은 자리라 폭이 바뀌어도 고르던 값이 남는다
        return m ? (
          <HideAmountsSection mobile onBack={goBack} />
        ) : (
          <HideAmountsSection
            mobile={false}
            onBack={() => changeSection("account")}
            onBrowserBack={goBack}
          />
        );
      case "devices":
        return <DevicesSection mobile={m} />;
      case "subscription":
        // 폰은 바닥 고정 버튼이 있는 자기 셸(I-14 27)
        return m ? (
          <SubscriptionSection mobile onBack={goBack} />
        ) : (
          <SubscriptionSection mobile={false} />
        );
      default:
        return <PlaceholderSection section={activeSection} />;
    }
  };

  // ── 본문은 틀 밖에서 한 번만 그린다(I-wrap-b1 ε 9) ──
  // 틀(폰 하위 화면 · 태블릿 · 두 칸)은 서로 다른 부품이라, 본문을 틀 안에서 그리면 폭이 768 · 1280 을 넘나들 때
  // 본문이 다시 붙으며 열린 시트 · 쓰던 값이 사라진다. 본문은 떨어진 상자에 포털로 그리고, 지금 틀의 자리가 상자를 끼운다.
  const [bodyHost] = useState(createSettingsBodyHost);
  const [headSlot, setHeadSlot] = useState<HTMLElement | null>(null);
  // 폰은 제목 줄 자리가 없다(위젯 머리를 제자리에 그린다) — 넓은 화면은 틀이 둔 자리로 보낸다
  const frame = mobile ? null : { headSlot };
  const slot = <SettingsBodySlot host={bodyHost} />;
  const body = createPortal(
    <SettingsFrameContext.Provider value={frame}>
      {renderBody(mobile)}
    </SettingsFrameContext.Provider>,
    bodyHost,
  );

  return (
    <SettingsHeadSlotReportContext.Provider value={setHeadSlot}>
      {renderFrame()}
      {body}
    </SettingsHeadSlotReportContext.Provider>
  );

  function renderFrame() {
    if (mobile) {
      if (section === "menu") {
        return (
          <SettingsMobileMenu
            changeSection={changeSection}
            openSection={openSection}
            goBack={goBack}
            menuGroups={menuGroups}
          />
        );
      }

      // 금액 가리기는 아래 고정 [저장] 띠가 있어 공용 서브페이지 셸을
      // 쓰지 않는다 — 앱 화면처럼 자기 셸을 직접 그린다.
      if (section === "hide-amounts") return slot;

      // 구독 관리도 바닥 고정 버튼이 있어 제 껍데기(Top Navigation + 흰 면 스크롤 + 바닥 띠)를 그린다(I-14 27)
      if (section === "subscription") return slot;

      return (
        <SettingsSubpageMobile
          activeSection={activeSection}
          goBack={goBack}
          onHeadAction={(id) =>
            setAddRequests((r) => ({ ...r, [id]: (r[id] ?? 0) + 1 }))
          }
          title={section === "calendar-manage" ? manageName : undefined}
          body={slot}
        />
      );
    }

    if (!twoColumn) {
      return (
        <SettingsTabletFrame
          activeSection={activeSection}
          onSelect={changeSection}
          renderBody={() => slot}
          menuGroups={menuGroups}
        />
      );
    }

    return (
      <SettingsDesktopFrame
        section={section}
        activeSection={activeSection}
        onSelect={changeSection}
        renderBody={() => slot}
        menuGroups={menuGroups}
      />
    );
  }
};

/** 캘린더 관리의 제목 = 그 캘린더의 이름. 이름을 받기 전(불러오는 중 · 못 찾음)은 빈 글 — 그 구역일 때만 목록을 받는다 */
function useCalendarManageName(active: boolean, id: number | null): string {
  const q = useUserCalendars({ reference: true, enabled: active });
  if (!active || id == null) return "";
  return q.data?.find((c) => c.rowId === id)?.calendarName ?? "";
}

// ─── PlaceholderSection ────────────────────────────────────────
function PlaceholderSection({ section }: { section: SectionDef }) {
  const { t } = useTranslation("settings");
  const IconComp = section.icon;
  return (
    <Card
      style={{
        background: "var(--bg-surface)",
        border: "1px solid var(--border-subtle)",
        borderRadius: "var(--radius-card)",
      }}
    >
      <CardContent style={{ padding: 40, paddingTop: 40, textAlign: "center" }}>
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: "var(--radius-r3)",
            background: "var(--bg-brand-subtle)",
            color: "var(--fg-brand-strong)",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 12,
          }}
        >
          <IconComp size={22} strokeWidth={1.9} />
        </div>
        <div
          style={{
            fontSize: "var(--text-t5)",
            fontWeight: "700",
            marginBottom: 4,
          }}
        >
          {t(section.labelKey)}
        </div>
        <div
          style={{
            fontSize: "var(--text-t3)",
            color: "var(--fg-tertiary)",
          }}
        >
          {section.descKey ? t(section.descKey) : null}
        </div>
        <div
          style={{
            fontSize: "var(--text-t1)",
            color: "var(--fg-tertiary)",
            marginTop: 14,
            letterSpacing: "0.04em",
            textTransform: "uppercase",
          }}
        >
          {t("account.comingSoon")}
        </div>
      </CardContent>
    </Card>
  );
}
