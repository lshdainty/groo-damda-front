import type { RetryableQuery } from "@/shared/api";
import { useTranslation } from "react-i18next";
import type { DutchPay } from "@/entities/dutch-pay";
import { friendsOf } from "../model/dutch-model";
import type { TabKey } from "./DutchLists";

/** 폰 · 데스크톱 갈래가 같이 읽는 화면 값 — 페이지가 한 번 셈하고 넘긴다 */
export interface DutchView {
  list: DutchPay[];
  active: DutchPay[];
  past: DutchPay[];
  tab: TabKey;
  setTab: (tab: TabKey) => void;
  receivable: { amount: number; people: number };
  month: { count: number; totalAmount: number; avg: number };
  loading: boolean;
  failed: boolean;
  /** 목록 질의 — 실패 자리의 [다시 시도] · 다시 받는 동안 버튼 로딩 */
  query: RetryableQuery;
  open: (d: DutchPay) => void;
  create: () => void;
}

/**
 * 탭(Segmented Control) 세 칸의 글 — 받는 중 · 실패에는 건수를 빼고 이름만 둔다("진행 중 · 완료 · 친구"). 받으면 건수를 붙이고,
 * 진짜 0 이면 0 을 보인다(groo-design content-placeholder.md "받는 중 · 실패에는 건수를 빼고 이름만", #293).
 * 탭은 받는 중 · 실패에도 누를 수 있다 — 글만 바뀌고 칸 폭은 Segmented Control 이 정한다(칸은 고르게 나눈다)
 */
export function useDutchTabLabels(v: DutchView): Record<TabKey, string> {
  const { t } = useTranslation("dutchPay");
  if (v.loading || v.failed)
    return {
      active: t("tab.activeName"),
      past: t("tab.pastName"),
      friends: t("tab.friendsName"),
    };
  return {
    active: t("tab.active", { count: v.active.length }),
    past: t("tab.past", { count: v.past.length }),
    friends: t("tab.friends", { count: friendsOf(v.list).length }),
  };
}
