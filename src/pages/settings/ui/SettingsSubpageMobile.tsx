import { useTranslation } from "react-i18next";
import {
  TopNavigation,
  TopNavigationActions,
  TopNavigationBackButton,
  TopNavigationTextButton,
  TopNavigationTitle,
} from "@/shared/ds/top-navigation";
import { SETTINGS_SUBPAGE_TITLE_ID } from "@/shared/ui/groo/settings-frame-context";
import { useExpenseCategories, useExpenseTemplates } from "@/features/expense";
import { useRecurringTransactions } from "@/features/recurring-transaction";
import {
  TEMP_BODY_PADDING,
  type SectionDef,
  type SectionId,
} from "../model/sections";

interface Props {
  activeSection: SectionDef | null;
  /** ← — 들어온 화면으로(History), 앞 화면이 없으면 상위로 고쳐 쓴다 */
  goBack: () => void;
  /** 머리 오른쪽 글 버튼 "추가" 를 눌렀다 */
  onHeadAction: (id: SectionId) => void;
  /** 섹션 이름 대신 쓰는 제목 — 제목이 데이터인 숨은 구역(캘린더 관리 = 캘린더 이름). 빈 글이면 제목 자리를 비운다 */
  title?: string;
  body: React.ReactNode;
}

/**
 * 머리 오른쪽 글 버튼 "추가" 를 두는 섹션(I-16 11) — 카테고리는 늘, 반복 · 프리셋은 비어 있으면 두지 않는다
 * (I-20 C 13 · D 21 — 앱 `presetsNonEmpty` 와 같은 조건). 계좌는 늘 둔다(I-17 26).
 */
const HEAD_ACTION_SECTIONS: SectionId[] = [
  "categories",
  "accounts",
  "recurring",
  "presets",
];

/** 반복 · 프리셋은 본문이 쓰는 것과 같은 조회(캐시 공유)로 "비어 있지 않은가" 를 본다 — 해당 섹션일 때만 마운트 */
function RecurringGate({ children }: { children: React.ReactNode }) {
  // 머리의 "추가" 판정용 — 실패는 본문이 실패 화면으로 알린다(서버 원문 알림을 끈다)
  const q = useRecurringTransactions(undefined, { silent: true });
  return (q.data?.length ?? 0) > 0 ? <>{children}</> : null;
}
function PresetGate({ children }: { children: React.ReactNode }) {
  // 목록(프리셋 · 카테고리)을 못 받았으면 추가하지 않는다 — 본문이 실패 화면이다(I-20 C 13)
  const q = useExpenseTemplates({ silent: true });
  const cats = useExpenseCategories({ silent: true });
  if (cats.data === undefined) return null;
  return (q.data?.length ?? 0) > 0 ? <>{children}</> : null;
}

/**
 * 폰 하위 화면 껍데기(I-16 10 ~ 13) — 흐름 안 흰 면. 머리는 ds Top Navigation standard,
 * 본문은 머리 바로 아래(틈 0)에서 화면 바닥까지 흰 면이고 여백은 본문이 갖는다.
 * 흰 면은 세로 flex 다 — 본문이 `flex-1` 로 남은 높이를 받아 화면 전체 결과(비어 있음 · 실패)를 그 가운데에
 * 세운다(groo-design result-section.md "놓인 자리의 가운데"). 흰 면 높이는 % 로 물려받지 못한다(문서가 스크롤하는
 * 폰 셸은 높이가 min-height 뿐이라 `min-h-full` 이 풀리지 않는다) — flex 의 늘림으로만 이어진다.
 */
export const SettingsSubpageMobile = ({
  activeSection,
  goBack,
  onHeadAction,
  title,
  body,
}: Props) => {
  const { t } = useTranslation("settings");
  const { t: tCommon } = useTranslation("common");
  const id = activeSection?.id;
  const button =
    id && HEAD_ACTION_SECTIONS.includes(id) ? (
      <TopNavigationActions>
        <TopNavigationTextButton onClick={() => onHeadAction(id)}>
          {tCommon("add")}
        </TopNavigationTextButton>
      </TopNavigationActions>
    ) : null;
  return (
    <>
      <TopNavigation type="standard">
        <TopNavigationBackButton
          fallbackHref="/desk/settings"
          onClick={goBack}
        />
        <TopNavigationTitle id={SETTINGS_SUBPAGE_TITLE_ID}>
          {title ?? (activeSection ? t(activeSection.labelKey) : "")}
        </TopNavigationTitle>
        {id === "recurring" ? (
          <RecurringGate>{button}</RecurringGate>
        ) : id === "presets" ? (
          <PresetGate>{button}</PresetGate>
        ) : (
          button
        )}
      </TopNavigation>
      <div
        data-slot="settings-subpage-body"
        className="flex flex-1 shrink-0 flex-col bg-bg-layer-default"
      >
        {/* 임시 24 — TEMP_BODY_PADDING 에 있는 섹션만(없으면 본문이 제 24 를 갖는다) */}
        {id && TEMP_BODY_PADDING.includes(id) ? (
          <div data-temp-body-padding className="p-x6">
            {body}
          </div>
        ) : (
          body
        )}
      </div>
    </>
  );
};
