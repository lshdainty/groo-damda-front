import {
  Bell,
  Bookmark,
  CalendarCog,
  Download,
  Eye,
  Monitor,
  Palette,
  PiggyBank,
  Repeat,
  ShieldCheck,
  BookOpen,
  Tag,
  Tags,
  User,
  CreditCard,
  FilePen,
  NotebookTabs,
  Sparkles,
  MessageCircle,
} from "lucide-react";
import { config } from "@/shared/config";

export type SectionId =
  | "categories"
  | "accounts"
  | "budget"
  | "goals"
  | "recurring"
  | "presets"
  | "calendar-share"
  | "calendar-manage"
  | "calendar-labels"
  | "todo-tags"
  | "memo-tags"
  | "appearance"
  | "notifications"
  | "data"
  | "account"
  | "privacy"
  | "guide"
  | "hide-amounts"
  | "devices"
  | "subscription"
  | "assistant";

export interface SectionDef {
  id: SectionId;
  labelKey: string;
  icon: React.ComponentType<{
    size?: number;
    strokeWidth?: number;
    color?: string;
  }>;
  /** 목록 · 제목 줄 설명 — 목록에 안 나오고 제목 줄도 제 구역이 그리는 숨은 구역은 없다 */
  descKey?: string;
  /**
   * 값이 있으면 내부 섹션을 여는 대신 이 주소를 새 탭으로 연다.
   * 처리방침은 계정 단위 문서라 SSO 에 한 벌만 두고 여기서는 가리키기만 한다.
   */
  externalUrl?: string;
  /**
   * 목록(데스크톱 nav · 모바일 메뉴)에 내보내지 않는 섹션 — 다른 화면에서만 들어온다.
   * 금액 가리기는 계정 > 보안 아래 있어 설정 목록에 두 번 나오면 안 된다.
   */
  hidden?: boolean;
  /**
   * 되돌아갈 자리 — 목록이 아니라 다른 섹션에서 들어오는 화면용.
   * 없으면 메뉴로 나간다. 계정 > 보안에서 들어온 화면이 메뉴로 튀면 한 단계를 건너뛴다.
   */
  parent?: SectionId;
}

export const SECTIONS: SectionDef[] = [
  {
    id: "categories",
    labelKey: "sections.categories.label",
    icon: Tag,
    descKey: "sections.categories.desc",
  },
  {
    id: "accounts",
    labelKey: "sections.accounts.label",
    icon: CreditCard,
    descKey: "sections.accounts.desc",
  },
  {
    id: "budget",
    labelKey: "sections.budget.label",
    icon: FilePen,
    descKey: "sections.budget.desc",
  },
  {
    id: "goals",
    labelKey: "sections.goals.label",
    icon: PiggyBank,
    descKey: "sections.goals.desc",
  },
  {
    id: "recurring",
    labelKey: "sections.recurring.label",
    icon: Repeat,
    descKey: "sections.recurring.desc",
  },
  {
    id: "presets",
    labelKey: "sections.presets.label",
    icon: Bookmark,
    descKey: "sections.presets.desc",
  },
  {
    id: "calendar-share",
    labelKey: "sections.calendarShare.label",
    icon: CalendarCog,
    descKey: "sections.calendarShare.desc",
  },
  {
    id: "calendar-labels",
    labelKey: "sections.calendarLabels.label",
    icon: Tag,
    descKey: "sections.calendarLabels.desc",
  },
  {
    id: "todo-tags",
    labelKey: "sections.todoTags.label",
    icon: Tags,
    descKey: "sections.todoTags.desc",
  },
  {
    id: "memo-tags",
    labelKey: "sections.memoTags.label",
    icon: NotebookTabs,
    descKey: "sections.memoTags.desc",
  },
  {
    id: "appearance",
    labelKey: "sections.appearance.label",
    icon: Palette,
    descKey: "sections.appearance.desc",
  },
  {
    id: "notifications",
    labelKey: "sections.notifications.label",
    icon: Bell,
    descKey: "sections.notifications.desc",
  },
  // 담다 챗봇 — 쓸 수 없는 사람(`available=false`)에게는 목록에서 숨긴다(`useVisibleMenuGroups`)
  {
    id: "assistant",
    labelKey: "sections.assistant.label",
    icon: MessageCircle,
    descKey: "sections.assistant.desc",
  },
  {
    id: "data",
    labelKey: "sections.data.label",
    icon: Download,
    descKey: "sections.data.desc",
  },
  {
    id: "account",
    labelKey: "sections.account.label",
    icon: User,
    descKey: "sections.account.desc",
  },
  // 설명서(porest-desk-guide)는 desk 와 같은 호스트의 /guide/ 에 떠 있다 — 상대 경로라 dev·prod 모두 맞다.
  {
    id: "guide",
    labelKey: "sections.guide.label",
    icon: BookOpen,
    descKey: "sections.guide.desc",
    externalUrl: "/guide/",
  },
  {
    id: "privacy",
    labelKey: "sections.privacy.label",
    icon: ShieldCheck,
    descKey: "sections.privacy.desc",
    externalUrl: `${config.ssoUrl}/privacy`,
  },
  // 계정 > 보안에서 들어오는 화면(화면의 눈 버튼도 여기로 온다). 목록에는 안 나온다.
  {
    id: "hide-amounts",
    labelKey: "hideAmounts.label",
    icon: Eye,
    hidden: true,
    // 데스크톱 목록의 "계정" 이 켜지고 "‹ 계정" 이 이 화면의 돌아가는 길이다(I-16 26 · S6)
    parent: "account",
  },
  // 계정 > 보안에서 들어온다. 목록에는 안 나온다.
  {
    id: "devices",
    labelKey: "sections.devices.label",
    icon: Monitor,
    descKey: "sections.devices.desc",
    hidden: true,
    parent: "account",
  },
  // 캘린더 관리·공유 목록의 줄에서 들어온다(`?section=calendar-manage&calendar={id}`, I-09b 21). 목록에는 안 나온다.
  // 제목은 섹션 이름이 아니라 그 캘린더의 이름이다 — 폰 상단 바 · 문서 제목은 SettingsPage 가, 데스크톱 · 태블릿 h1 은 본문이 넘긴다.
  // labelKey 는 이름을 아직 못 받았을 때(불러오는 중)의 문서 제목이다
  {
    id: "calendar-manage",
    labelKey: "calendar:shareSection.title",
    icon: CalendarCog,
    hidden: true,
    parent: "calendar-share",
  },
  // 계정 > 구독·결제에서 들어온다. 목록에는 안 나온다. 제목 줄(ManagerHead)은 구독 구역이 그린다(NEEDS_DESKTOP_HEAD 에 없다)
  {
    id: "subscription",
    // 라벨은 화면 제목과 같은 키 하나(`subscription:title` — 다른 네임스페이스) — 문서 제목과 화면 제목이 갈리지 않는다
    labelKey: "subscription:title",
    icon: Sparkles,
    hidden: true,
    parent: "account",
  },
];

/**
 * 제목 줄을 틀이 직접 그리는 섹션(I-16 27).
 *
 * 나머지 섹션은 위젯이 `ManagerHead` 를 그리고(틀이 둔 제목 줄 자리로 간다 — 구독 · 금액 가리기도 그렇다), 이 목록은 위젯에 머리가 없어서 틀이
 * 섹션 이름 · 설명으로 같은 제목 줄을 그린다 — 어느 섹션이든 본문 칸 맨 위가 같은 제목 줄로 시작한다.
 */
export const NEEDS_DESKTOP_HEAD: SectionId[] = [
  "appearance",
  "data",
  "account",
  "devices",
];

/**
 * 폰 껍데기는 여백이 0 이고 본문이 제 좌우 24 를 갖는다(I-16 13 · S2). 아직 본문을 옮기지 않은 섹션은
 * 옛 껍데기의 사방 24 에 기대어 그려져 있어, 그 값 그대로를 여기서 임시로 둔다(설정 틀 I-16 — 본문 배치 전까지).
 * 본문 지시서(I-08 · I-09 · I-10 · I-12 · I-14 · I-15 · I-17 · I-20)가 자기 섹션을 옮기며 이 목록에서 그 id 를 걷는다.
 * data 는 걷지 않는다(I-05 05-2 본문이 바깥 24 를 전제로 쓴다 — 아래 목록 주석).
 * 금액 가리기는 제 껍데기를 직접 그려 여기 없다.
 *
 * **본문 PR 은 자기 섹션을 옮길 때 이 목록에서 자기 id 를 걷는다**(본문이 제 좌우 24 · 위아래를 갖게 한 뒤).
 * 걷지 않으면 껍데기 24 + 본문 24 가 겹쳐 48 이 된다. 목록에 있는 id 만 24 가 된다는 것은
 * `SettingsSubpageMobile.test.tsx` 가 잠근다. 남은 id 와 걷을 지시서는 I-16-1-web-result.md 표.
 */
export const TEMP_BODY_PADDING: SectionId[] = [
  // data 는 걷지 않는다 — I-05 05-2 의 데이터 본문이 바깥 24 를 전제로 목록 · 바닥 바를 음수 여백으로 되돌려 쓴다.
  // 걷으면 그 줄이 화면 밖으로 24 씩 나간다(디자인시스템 검수 10-23).
  "data",
];

// 외부 링크 항목은 열 내부 화면이 없으므로 URL 로 직접 접근 가능한 섹션에서 제외한다.
// hidden 섹션은 목록에만 안 보일 뿐 화면이 있어 ?section= 딥링크로 들어올 수 있다.
export const SECTION_IDS: SectionId[] = SECTIONS.filter(
  (s) => !s.externalUrl,
).map((s) => s.id);

// ─── 모바일 메뉴 그룹 정의 ─────────────────────────────────────
export interface GroupDef {
  labelKey: string;
  sectionIds: SectionId[];
}

export const MENU_GROUPS: GroupDef[] = [
  {
    labelKey: "groups.dataManage",
    sectionIds: [
      "categories",
      "accounts",
      "budget",
      "goals",
      "recurring",
      "presets",
    ],
  },
  {
    labelKey: "groups.tagsLabels",
    sectionIds: ["todo-tags", "memo-tags", "calendar-labels"],
  },
  {
    labelKey: "groups.share",
    sectionIds: ["calendar-share"],
  },
  {
    labelKey: "groups.appEnv",
    sectionIds: ["appearance", "notifications", "assistant"],
  },
  {
    labelKey: "groups.data",
    sectionIds: ["data"],
  },
  {
    labelKey: "groups.account",
    sectionIds: ["account", "privacy"],
  },
  {
    labelKey: "groups.help",
    sectionIds: ["guide"],
  },
];

/** 쓸 수 있을 때만 목록에 보이는 구역 — 담다 챗봇(상태의 `available`). 거르는 것은 `useVisibleMenuGroups` */
export const GATED_SECTIONS: SectionId[] = ["assistant"];

/** 묶음에서 `hidden` 구역을 빼고, 비는 묶음은 뺀다 */
export function menuGroupsWithout(hidden: readonly SectionId[]): GroupDef[] {
  return MENU_GROUPS.map((g) => ({
    ...g,
    sectionIds: g.sectionIds.filter((id) => !hidden.includes(id)),
  })).filter((g) => g.sectionIds.length > 0);
}

/** 틀이 묶음을 받지 못했을 때(틀 단독 시험) · 상태를 받기 전 — 조건부 구역은 숨긴다 */
export const DEFAULT_MENU_GROUPS = menuGroupsWithout(GATED_SECTIONS);
