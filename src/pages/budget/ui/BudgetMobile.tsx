import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ScreenBands } from "@/shared/ui/groo/screen-bands";
import { Button } from "@/shared/ds/button";
import { MonthBar } from "@/shared/ui/groo/month-bar";
import { BandFailure } from "@/shared/ui/groo/band-parts";
import { useBudgetModel, type BudgetMonth } from "./budget-model";
import {
  CategorySection,
  ComplianceSection,
  EmptyMonth,
  PaceSection,
  StatusSection,
  TOTAL_NAME_ID,
  TotalSection,
} from "./budget-parts";

/**
 * 폰 예산 — 띠 셋(I-08 5): ① 이번 달 전체(달 줄 + 총 예산 + 지출 페이스) ② 카테고리(예산 현황 + 카테고리별 예산) ③ 지난 달들(최근 6개월 이행률).
 * 띠 사이 8 둘, 머리 아래 · 마지막 띠 아래 틈 0. 띠 안 구역 사이는 구역이 갖는 24 + 24 = 48(선 · 틈 없음), 달 줄 ↔ 총 예산은 12.
 * 이번 달 예산이 하나도 없으면 띠 ① 은 달 줄 + Result Section empty 이고 띠 ② 는 없다(Q3-B). 앱 `budget_screen.dart` 와 같은 구조 · 같은 값이다(짝 1).
 */
export function BudgetMobile({ month }: { month?: BudgetMonth } = {}) {
  const { t } = useTranslation("budget");
  const navigate = useNavigate();
  const m = useBudgetModel(month);
  const goToSettings = () => navigate("/desk/settings?section=budget");
  const monthBar = (
    <MonthBar
      monthKey={m.monthKey}
      onChange={m.setMonthKey}
      right={
        <Button
          type="button"
          variant="ghost"
          ghostColor="neutralMuted"
          size="small"
          // 끝 블리드 14 와 같은 만큼 최대 폭도 넓힌다 — 달 줄 오른쪽 자리는 글 폭으로 줄어드는 상자라 max-w-full 만이면 단추가 14 줄어
          // "설" 로 잘린다(QA 12-25 W1 F3)
          // var 를 calc 첫 항에 둔다 — Tailwind 4.2 는 var 가 첫 항이 아니면 변수 이름의 _ 를 빈칸으로 바꿔(x3_5 → "x3 5") 값이 버려진다
          className="-mr-x3_5 max-w-[calc(var(--spacing-x3_5)+100%)]"
          onClick={goToSettings}
        >
          {t("settings")}
        </Button>
      }
    />
  );
  return (
    // 폰 구역 화면 — 띠 사이 8 만 틈이다(I-05 74)
    <ScreenBands>
      <div data-band="flush" data-section="month">
        {monthBar}
        {m.coreFailed ? (
          // 질의 하나 = 실패 상자 하나(폰) — 총 예산 · 페이스 · 현황 · 목록이 같은 질의를 먹으므로 띠 ① 에 한 상자, 띠 ② 는 없다
          <div className="pb-x6 pt-x3">
            <BandFailure
              band
              title={t("manager.loadFailed")}
              query={m.coreQs}
              titleId={TOTAL_NAME_ID}
            />
          </div>
        ) : m.noBudgets ? (
          <div className="pb-x6 pt-x3">
            <EmptyMonth m={m} onSettings={goToSettings} />
          </div>
        ) : (
          <>
            <section className="pt-x3" data-section="total">
              <TotalSection m={m} place="band" />
            </section>
            <section data-section="pace">
              <PaceSection m={m} place="band" />
            </section>
          </>
        )}
      </div>
      {!m.noBudgets && !m.coreFailed && (
        <div data-band="flush" data-section="categories">
          <section data-section="status">
            <StatusSection m={m} place="band" />
          </section>
          <section data-section="list">
            <CategorySection m={m} place="band" onSettings={goToSettings} />
          </section>
        </div>
      )}
      {(!m.noBudgets || m.complianceHasData) && (
        <div data-band="flush" data-section="compliance">
          <ComplianceSection m={m} place="band" />
        </div>
      )}
    </ScreenBands>
  );
}
