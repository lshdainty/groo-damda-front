import { useGuardedNavigate } from "../lib/use-guarded-navigate";
import { useState } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { MessageCircle, Plus, Search, Settings } from "lucide-react";
import { Input } from "@/shared/ds/input";
import { useWideSurface } from "@/shared/ds/overlay";
import {
  SearchableList,
  SearchableListAnchor,
  SearchableListItem,
  SearchableListPopover,
  SearchableListResults,
} from "@/shared/ds/searchable-list";
import {
  TopNavigation,
  TopNavigationActions,
  TopNavigationIconButton,
  TopNavigationPrimaryButton,
  TopNavigationSearch,
} from "@/shared/ds/top-navigation";
import { SearchField, useSearchCondition } from "@/widgets/transaction-search";
import { NotificationsMenu } from "@/widgets/notification-manage";
import { useAssistantChatLauncher } from "@/widgets/assistant-chat/model/launcher";

/**
 * 데스크톱(768 이상) 머리 — 왼쪽은 거래 검색칸 360(제목은 본문 맨 위 ScreenTitle, 사이드바 접기는 사이드바 머리로 갔다)
 * 오른쪽에 "내역 추가" 주 버튼 + 알림 · 설정. 검색칸은 Enter 로 거래 검색 화면에 가고, 그 화면에서는 칸이 지금 검색어다(17-3a C).
 * 테마 토글 · 금액 가리기 눈은 걷었다(17-3c — 폰 카드의 눈은 그대로).
 * 알림은 1280 이상 Popover · 미만 Bottom Sheet(NotificationsMenu). `<header>` 는 `<main>` 밖이다(banner).
 *
 * 담다 챗봇(13-④-b) — 1280 이상에서 챗봇을 쓸 수 있으면(상태 available) 칸은 Searchable List 바깥 칸(anchored)이다. 치면 칸 아래
 * Popover 에 두 줄 — "'{글}' 거래 찾기"(Enter · 첫 줄이 짚여 있다) · "담다 챗봇에 묻기". 챗봇 줄은 패널을 열고 친 글을 입력 칸에
 * 채울 뿐 보내지 않는다(요금이 드는 묻기는 사람이 보내기를 누른다). 거래 검색 화면에서는 칸이 지금 검색어라 Popover 를 띄우지 않는다
 * (그 화면 맨 위 줄이 챗봇으로 간다). 1279 이하 · 쓸 수 없으면 칸은 지금 동작 그대로다.
 */
export function DesktopHeader({ onOpenAdd }: { onOpenAdd: () => void }) {
  const { t } = useTranslation("layout");
  const { t: tc } = useTranslation("common");
  const { t: ta } = useTranslation("assistant");
  const navigate = useGuardedNavigate();
  const { pathname } = useLocation();
  const onSearch = pathname === "/desk/search";
  const { condition, update } = useSearchCondition();
  const [draft, setDraft] = useState("");
  const wide = useWideSurface();
  const launcher = useAssistantChatLauncher();
  const chatOn = wide && !onSearch && launcher?.available === true;

  const goSearch = () => {
    const q = draft.trim();
    navigate(q ? `/desk/search?q=${encodeURIComponent(q)}` : "/desk/search");
    setDraft("");
  };

  return (
    <TopNavigation type="desktop">
      <TopNavigationSearch>
        {chatOn ? (
          <SearchableList
            placement="anchored"
            selectionMark="off"
            query={draft}
            onQueryChange={setDraft}
            onValueChange={(action) => {
              if (action === "chatbot") {
                launcher?.open(draft);
                setDraft("");
              } else goSearch();
            }}
          >
            <SearchableListAnchor className="w-full">
              {(field) => (
                <Input
                  {...field}
                  size="medium"
                  enterKeyHint="search"
                  prefixIcon={<Search />}
                  clearable
                  aria-label={tc("searchField")}
                  placeholder={tc("searchField")}
                />
              )}
            </SearchableListAnchor>
            <SearchableListPopover aria-label={tc("searchField")}>
              <SearchableListResults aria-label={tc("searchField")}>
                <SearchableListItem
                  value="transactions"
                  prefix={<Search />}
                  title={ta("entry.searchTx", { q: draft.trim() })}
                  detail={ta("entry.searchTxHint")}
                />
                <SearchableListItem
                  value="chatbot"
                  prefix={<MessageCircle />}
                  title={ta("entry.ask")}
                />
              </SearchableListResults>
            </SearchableListPopover>
          </SearchableList>
        ) : (
          <SearchField
            value={onSearch ? condition.q : draft}
            onValueChange={(v) => (onSearch ? update({ q: v }) : setDraft(v))}
            onEnter={() => {
              if (onSearch) return;
              goSearch();
            }}
          />
        )}
      </TopNavigationSearch>
      <TopNavigationActions>
        <TopNavigationPrimaryButton onClick={onOpenAdd}>
          <Plus />
          {t("addRecord")}
        </TopNavigationPrimaryButton>
        <NotificationsMenu
          onGoSettings={() => navigate("/desk/settings?section=notifications")}
        />
        <TopNavigationIconButton
          aria-label={t("settings")}
          onClick={() => navigate("/desk/settings")}
        >
          <Settings />
        </TopNavigationIconButton>
      </TopNavigationActions>
    </TopNavigation>
  );
}
