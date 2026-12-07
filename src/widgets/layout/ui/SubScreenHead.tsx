import { useTranslation } from "react-i18next";

import {
  TopNavigation,
  TopNavigationBackButton,
  TopNavigationTitle,
} from "@/shared/ds/top-navigation";

import type { SubScreenHead as Head } from "../model/sub-screen-head";

/**
 * 폰 하위 화면의 머리(← + 제목)를 셸이 대신 그린다 — 화면 코드 조각이 실패해 화면이 제 머리를 그리지 못할 때(본문 자리의 실패
 * 위). 평소 그 화면의 머리와 같은 부품 · 같은 뒤로 규칙이다(앞 화면이 있으면 직전 화면, 없으면 상위 주소). 표에 없으면 ← 만.
 */
export function SubScreenHead({ head }: { head: Head }) {
  const { t } = useTranslation(head.title?.ns ?? "layout");
  return (
    <TopNavigation type="standard" data-sub-screen-head="">
      <TopNavigationBackButton fallbackHref={head.back} />
      {head.title && (
        <TopNavigationTitle>{t(head.title.key)}</TopNavigationTitle>
      )}
    </TopNavigation>
  );
}
