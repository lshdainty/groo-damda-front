import { useSyncExternalStore, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { isTabAccountChanged, onTabAccountChanged } from "@/shared/api";
import { Callout } from "@/shared/ds/callout";

/**
 * 폼 맨 위 저장 실패 Callout. 다른 탭에서 다른 계정으로 로그인한 탭이면 그 폼의 실패 글 대신 저장할 수 없는 까닭을 말한다 —
 * 이 탭의 저장은 모두 막히므로(tab-account.ts) "잠시 뒤 다시 시도해주세요" 는 맞지 않는다(디자인시스템 판정 2026-12-31)
 */
export function SaveFailCallout({
  children,
  className,
}: {
  /** 이 폼의 실패 글 */
  children: ReactNode;
  className?: string;
}) {
  const { t } = useTranslation("common");
  const accountChanged = useSyncExternalStore(
    onTabAccountChanged,
    isTabAccountChanged,
  );
  return (
    <Callout
      tone="critical"
      role="alert"
      className={className}
      title={accountChanged ? t("accountChanged.title") : undefined}
    >
      {accountChanged ? t("accountChanged.description") : children}
    </Callout>
  );
}
