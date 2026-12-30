// 내보내기 미리보기의 767 이하 — 표 대신 List 줄(table.md "768 미만은 List 줄로"). 줄 구성은 앱 내보내기 미리보기와 같다:
// 제목 = 첫 칸, 설명 = 나머지 칸(Tag Group t3 · 줄바꿈), 뒤 = 핵심 숫자 칸(값 글 그대로).
import type { TFunction } from "i18next";
import type { ReactNode } from "react";
import { FileText } from "lucide-react";

import { asOneChunk } from "@/shared/ds/i18n";
import { List, ListItem } from "@/shared/ds/list";
import { ResultSection } from "@/shared/ds/result-section";
import { Skeleton } from "@/shared/ds/skeleton";
import { TagGroup, TagGroupItem } from "@/shared/ds/tag-group";
import type { ExportPreviewTable } from "@/features/export/api/exportApi";
import { exportCellText } from "./export-cell";
import { PREVIEW_DETAIL_SIZE } from "./preview-table";
import { PREVIEW_ROW_SECTION, type PreviewRowFrame } from "./use-preview-frame";

/** 표마다 핵심 숫자 하나 — 거래의 금액 · 자산의 잔액 · 예산의 예산액(이체의 수수료 · 받는 금액은 곁 숫자라 설명에 둔다) */
const VALUE_COLUMNS: ReadonlySet<string> = new Set([
  "amount",
  "balance",
  "budgetAmount",
]);

/** 줄 오른쪽 값이 되는 열(table.md "768 미만은 List 줄로"). 없으면 -1, 첫 열이면 제목이라 뒤에 두지 않는다 */
const valueColumn = (tbl: ExportPreviewTable) =>
  tbl.columns.findIndex((c) => VALUE_COLUMNS.has(c.key));

/** 열 이름이 없으면 뜻을 알 수 없는 값(숫자 · 날짜)의 열 — 예 · 아니오 열은 셀 종류(boolean)로 가른다 */
const NAMED_COLUMNS: ReadonlySet<string> = new Set([
  "sortOrder",
  "createdAt",
  "start",
  "end",
  "dueDate",
  "completedAt",
]);

/** 예산 표 — 첫 두 열이 연도 · 월이면 줄 제목은 둘을 합친 "2026-12"(768 이상 표와 내보낸 파일의 열은 그대로) */
const hasYearMonth = (tbl: ExportPreviewTable) =>
  tbl.columns[0]?.key === "year" && tbl.columns[1]?.key === "month";

/** 설명 항목 — 이름을 붙인 값은 이름과 값을 한 덩어리로 묶는다(줄은 구분 뒤에서만 바뀐다). 나머지는 글 그대로 */
function tagContent(
  t: TFunction,
  key: string,
  kind: string,
  value: string,
): ReactNode {
  // 이체 줄의 수수료 · 받는 금액은 이체 화면과 같은 이름을 붙인다(앱과 같다)
  if (key === "fee")
    return asOneChunk(`${t("transferFeePrefix", { ns: "expense" })} ${value}`);
  if (key === "receivedAmount")
    return asOneChunk(
      t("transferReceivedTag", { ns: "expense", amount: value }),
    );
  const text = exportCellText(t, kind, value);
  // 이름은 768 이상 표의 열 이름 그대로("환불 아니오")
  return kind === "boolean" || NAMED_COLUMNS.has(key)
    ? asOneChunk(`${t(`section.column.${key}`)} ${text}`)
    : text;
}

export function ExportPreviewList({
  t,
  table,
  cleared,
  quiet,
  rowFrames,
}: {
  t: TFunction;
  table: ExportPreviewTable;
  /** 가리기를 바꿔 다시 받는 중 — 옛 값은 지웠고 줄 수만 남았다 */
  cleared: boolean;
  /** 기다린 지 0 ~ 1초 — 줄 자리는 그리되 보이지 않게(높이는 지킨다) */
  quiet: boolean;
  /** 지운 순간 잰 줄 — 높이가 없으면(재지 못했거나 폭 · 글자 크기가 바뀌었다) 스켈레톤 줄 제 높이, 설명이 없던 줄은 설명 자리도 없다 */
  rowFrames?: PreviewRowFrame[];
}) {
  const valueAt = valueColumn(table);
  const yearMonth = hasYearMonth(table);
  if (table.rows.length === 0)
    return (
      <ResultSection
        size="medium"
        icon={<FileText />}
        title={t("section.previewEmptyTitle")}
        description={t("section.noData")}
      />
    );
  return (
    <div className="-mx-global-gutter">
      {cleared ? (
        // 지금 줄 수 그대로 — 줄 껍데기는 미리보기 줄과 같은 자리: 제목(t5) · 아래 설명(t3) · 핵심 숫자 열이 있으면 뒤 값(t5)
        <div aria-hidden className={quiet ? "invisible" : undefined}>
          {table.rows.map((_, i) => {
            const frame = rowFrames?.[i];
            return (
              <div
                key={i}
                data-section="export-preview-skeleton-row"
                className="flex items-center gap-x2 px-global-gutter py-x3"
                style={frame?.height ? { height: frame.height } : undefined}
              >
                <div className="flex min-w-0 flex-1 flex-col gap-x0_5">
                  <Skeleton text="t5" className="w-1/2" />
                  {frame?.detail !== false && (
                    <Skeleton text="t3" className="w-2/3" />
                  )}
                </div>
                {valueAt > 0 && (
                  <Skeleton text="t5" className="w-x14 shrink-0" />
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <List>
          {table.rows.map((row, ri) => {
            const tags = row.flatMap((cell, ci) => {
              const col = table.columns[ci];
              if (ci === 0 || ci === valueAt || !cell || !col) return [];
              if (yearMonth && ci === 1) return []; // 제목에 합쳤다
              return [
                <TagGroupItem key={ci}>
                  {tagContent(t, col.key, col.kind, cell)}
                </TagGroupItem>,
              ];
            });
            const value = valueAt > 0 ? row[valueAt] : undefined;
            return (
              <ListItem
                key={ri}
                data-section={PREVIEW_ROW_SECTION}
                title={
                  row.length === 0
                    ? ""
                    : yearMonth
                      ? `${row[0]}-${(row[1] ?? "").padStart(2, "0")}`
                      : exportCellText(
                          t,
                          table.columns[0]?.kind ?? "text",
                          row[0]!,
                        )
                }
                detail={
                  tags.length > 0 ? (
                    <TagGroup size={PREVIEW_DETAIL_SIZE}>{tags}</TagGroup>
                  ) : undefined
                }
                suffix={value || undefined}
              />
            );
          })}
        </List>
      )}
    </div>
  );
}
