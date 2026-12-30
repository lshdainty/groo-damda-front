import { useTranslation } from "react-i18next";

import { loadFailure, type RetryableQuery } from "@/shared/api";
import { ResultSection } from "@/shared/ds/result-section";
import type { ExpenseCategory } from "@/entities/expense";
import { CategoryPickList } from "@/features/expense/ui/CategoryPickList";

/** 카테고리 고르기 — 거래와 같은 종류. 본문은 거래 추가 · 반복 · 프리셋과 같은 `CategoryPickList`(최상위마다 제 묶음) (F 35a) */
export function LeafCategoryPick({
  categories,
  type,
  value,
  categoriesQuery,
  onPick,
}: {
  categories: ExpenseCategory[];
  type: string;
  value: number | null;
  /** 카테고리 질의 — 값 없이 실패하면 실패 + [다시 시도](다시 받는 동안 실패 그대로 + 버튼 로딩) */
  categoriesQuery: RetryableQuery;
  onPick: (id: number) => void;
}) {
  const { t } = useTranslation("expense");
  const { t: tc } = useTranslation("common");
  const { failed, retry, retrying } = loadFailure(categoriesQuery);
  if (failed)
    return (
      <ResultSection
        kind="failure"
        size="medium"
        title={t("addTx.categoryLoadFailed")}
        description={tc("loadFailedDesc")}
        primaryAction={{
          label: tc("retry"),
          onClick: retry,
          loading: retrying,
        }}
      />
    );
  return (
    <CategoryPickList
      categories={categories}
      kind={type}
      selectedRowId={value}
      onPick={onPick}
    />
  );
}
