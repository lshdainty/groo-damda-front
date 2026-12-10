import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { FloatingActionButton } from "@/shared/ds/floating-action-button";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@/shared/ds/segmented-control";
import {
  TopNavigation,
  TopNavigationBackButton,
  TopNavigationTitle,
} from "@/shared/ds/top-navigation";
import { Skeleton } from "@/shared/ds/skeleton";
import { cn } from "@/shared/lib/cn";
import { friendsOf } from "../model/dutch-model";
import { Won } from "./dutch-parts";
import { DutchTabContent, type TabKey } from "./DutchLists";
import { useDutchTabLabels, type DutchView } from "./dutch-view";

/**
 * 요약 줄 하나 — 왼쪽 이름 + "{n}명에게서" · 오른쪽 금액(t9 24/32 · 700 · 원까지 · 줄바꿈 없음, 넘치면 이름 아래 줄로).
 * 목록을 처음 받지 못했으면(`failed`) 이름만 두고 금액 · 아래 글 자리를 비운다 — 실패를 "0원" · "받을 돈 없음" 으로 보이지 않는다
 * (groo-design content-placeholder.md "숫자 자리를 '—' · '0원' 으로 채우지 않습니다". 실패는 아래 목록의 Result Section 이 말한다)
 */
function SummaryRow({
  label,
  sub,
  amount,
  loading,
  failed,
}: {
  label: string;
  sub: string;
  amount: number;
  loading: boolean;
  failed: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-x3">
      <div className="min-w-0">
        <div className="text-t4 text-fg-neutral-subtle">{label}</div>
        <div className="text-t3 text-fg-neutral-subtle">
          {loading ? (
            <Skeleton text="t3" className="w-[80px]" />
          ) : failed ? null : (
            sub
          )}
        </div>
      </div>
      <div className="ml-auto text-t9 font-bold text-fg-neutral">
        {loading ? (
          <Skeleton text="t9" className="w-[128px]" />
        ) : failed ? null : (
          <Won amount={amount} card="dutchpay.summary" />
        )}
      </div>
    </div>
  );
}

/**
 * 더치페이 폰 화면(I-15 25 ~ 31, 5-B) — 상단 바 + 띠 둘: 요약 띠(받을 돈 · 보낼 돈 두 줄) | 8 | 목록 띠(Segmented
 * "진행 중 N · 완료 N · 친구 N" + 그 탭의 줄, 화면 끝까지) + 떠 있는 [정산 만들기]. 띠 안에 카드를 두지 않는다.
 */
export function DutchMobile({ v }: { v: DutchView }) {
  const { t } = useTranslation("dutchPay");
  const tabLabels = useDutchTabLabels(v);
  // 결과 구역(실패 · 그 탭이 비어 있음)인지 — 줄 · 스켈레톤과 달리 탭 아래 남은 자리의 가운데에 선다(앱과 같다)
  const tabEmpty =
    v.tab === "friends"
      ? friendsOf(v.list).length === 0
      : (v.tab === "active" ? v.active : v.past).length === 0;
  const result = v.failed || (!v.loading && tabEmpty);
  return (
    <>
      <TopNavigation type="standard">
        <TopNavigationBackButton fallbackHref="/desk/more" />
        <TopNavigationTitle>{t("title")}</TopNavigationTitle>
      </TopNavigation>
      <div className="relative flex flex-1 flex-col gap-x2 bg-bg-layer-basement">
        <section className="flex flex-col gap-x3 bg-bg-layer-default px-global-gutter pb-x5 pt-x4">
          <SummaryRow
            label={t("receivable")}
            sub={
              v.receivable.people > 0
                ? t("receivableFrom", { count: v.receivable.people })
                : t("receivableNone")
            }
            amount={v.receivable.amount}
            loading={v.loading}
            failed={v.failed}
          />
          <SummaryRow
            label={t("payable")}
            sub={t("payableTo", { count: 0 })}
            amount={0}
            loading={v.loading}
            failed={v.failed}
          />
        </section>
        {/* 목록 띠 — 세로 flex 라 결과(실패 · 비어 있음 — ResultSection 이 grow)가 탭 아래 남은 자리의 가운데에 선다
            (groo-design result-section.md "놓인 자리의 가운데"). 아래 96 은 [+] 가 마지막 줄을 가리지 않게 하는 여백(목록 · 스켈레톤만) */}
        <section
          data-slot="dutch-list-band"
          className={cn(
            "flex flex-1 flex-col bg-bg-layer-default",
            !result && "pb-[96px]",
          )}
        >
          <div className="px-global-gutter pb-x1 pt-x3">
            <SegmentedControl
              aria-label={t("title")}
              value={v.tab}
              onValueChange={(k) => v.setTab(k as TabKey)}
            >
              <SegmentedControlItem value="active">
                {tabLabels.active}
              </SegmentedControlItem>
              <SegmentedControlItem value="past">
                {tabLabels.past}
              </SegmentedControlItem>
              <SegmentedControlItem value="friends">
                {tabLabels.friends}
              </SegmentedControlItem>
            </SegmentedControl>
          </div>
          <DutchTabContent
            tab={v.tab}
            active={v.active}
            past={v.past}
            all={v.list}
            loading={v.loading}
            failed={v.failed}
            onRetry={v.retry}
            onOpen={v.open}
          />
        </section>
        <FloatingActionButton
          icon={<Plus />}
          aria-label={t("createLabel")}
          onClick={v.create}
        />
      </div>
    </>
  );
}
