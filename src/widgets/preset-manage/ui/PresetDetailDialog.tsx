import { useId } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/shared/ds/button";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
} from "@/shared/ds/dialog";
import { dsMoney, joinMeta, withCommaBreaks } from "@/shared/ds/i18n";
import { List, ListItem } from "@/shared/ds/list";
import { useWideSurface } from "@/shared/ds/overlay";
import { cn } from "@/shared/lib/cn";
import { formatMonthDay } from "@/shared/lib/date";
import { PresetTile } from "@/features/expense/ui/preset-row";
import {
  presetAmountColor,
  presetAmountText,
} from "@/features/expense/ui/preset-view";
import type { ExpenseCategory } from "@/entities/expense";
import type { ExpenseTemplate } from "@/entities/expense-template";

const PAYMENT_KEYS: Record<string, string> = {
  CASH: "form.paymentMethod.CASH",
  CARD: "form.paymentMethod.CARD",
  TRANSFER: "paymentTransferFull",
  OTHER: "form.paymentMethod.OTHER",
};

/**
 * 프리셋 상세(I-20 C 18) — 조회 표면(바깥 누름 · 끌어내림으로 닫힌다). 머리(타일 48 + 이름) → 금액 → 설명 한 줄 → 키-값 줄.
 * 값이 없는 줄은 그리지 않는다. 바닥: 시트는 [삭제] large 왼쪽 + [수정] 나머지, 대화상자는 [삭제] small 왼쪽 · [수정] small 오른쪽.
 * 지우기 확인은 부르는 쪽이 한 번만 묻는다.
 */
export function PresetDetailDialog({
  preset,
  categories,
  onClose,
  onEdit,
  onDelete,
}: {
  preset: ExpenseTemplate;
  categories: ExpenseCategory[];
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation("expense");
  const { t: tc } = useTranslation("common");
  // 값 줄 목록의 이름은 대화상자 제목 — 같은 글을 aria-label 로 두 번 두지 않는다(list.md ARIA)
  const titleId = useId();
  const wide = useWideSurface();

  const isTransfer = preset.expenseType === "TRANSFER";
  const isIncome = preset.expenseType === "INCOME";
  const category =
    preset.categoryRowId != null
      ? categories.find((c) => c.rowId === preset.categoryRowId)
      : undefined;
  const amountText = presetAmountText(preset);
  const uses = preset.useCount ?? 0;

  // 설명 한 줄 — "고정 금액 · 3번 썼어요 · 마지막 10월 3일" (0번이면 "아직 쓰지 않았어요", 마지막 쓴 날이 없으면 그 조각을 뺀다)
  const last = preset.lastUsedAt ? new Date(preset.lastUsedAt) : null;
  const noteParts = [
    amountText != null ? t("preset.noteFixed") : t("preset.amountEmpty"),
    uses > 0 ? t("preset.noteUses", { count: uses }) : t("preset.noteUnused"),
  ];
  if (uses > 0 && last && !Number.isNaN(last.getTime())) {
    noteParts.push(
      t("preset.noteLast", {
        month: last.getMonth() + 1,
        day: last.getDate(),
        monthDay: formatMonthDay(last),
      }),
    );
  }

  const rows: { key: string; name: string; value: string }[] = [];
  const add = (key: string, name: string, value?: string | null) => {
    if (value != null && value !== "") rows.push({ key, name, value });
  };
  add(
    "type",
    t("preset.typeLabel"),
    isTransfer ? t("addTx.transfer") : isIncome ? t("income") : t("expense"),
  );
  if (isTransfer) {
    add("from", t("preset.fromAccount"), preset.assetName);
    add("to", t("preset.toAccount"), preset.toAssetName);
    add(
      "fee",
      t("preset.feeLabel"),
      preset.fee != null && preset.fee > 0 ? dsMoney(preset.fee) : null,
    );
    add(
      "interest",
      t("addTx.interest"),
      preset.interestAmount != null && preset.interestAmount > 0
        ? dsMoney(preset.interestAmount)
        : null,
    );
  } else {
    add("category", t("category"), preset.categoryName);
    add(
      "payment",
      isIncome ? t("addTx.incomeMethod") : t("paymentMethodLabel"),
      preset.paymentMethod
        ? t(PAYMENT_KEYS[preset.paymentMethod] ?? "selectNone")
        : null,
    );
    add(
      "asset",
      isIncome ? t("addTx.depositAccount") : t("accountCard"),
      preset.assetName,
    );
    add("merchant", t("preset.defaultMerchant"), preset.merchant);
  }
  add("memo", t("memo"), preset.description);
  if (!isTransfer) {
    add(
      "fixed",
      t(isIncome ? "preset.fixedTitle.income" : "preset.fixedTitle.expense"),
      preset.isFixed ? t("preset.fixedOn") : t("preset.fixedOff"),
    );
  }

  return (
    <ResponsiveDialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <ResponsiveDialogContent
        title={<span id={titleId}>{t("preset.detailTitle")}</span>}
      >
        <ResponsiveDialogBody>
          <div className="flex items-center gap-x3 pb-x2">
            <PresetTile
              preset={preset}
              category={category}
              className="size-x12 rounded-r4 [&>svg]:size-x6"
              size={24}
            />
            <h3 className="m-0 min-w-0 font-sans text-t7 font-bold text-fg-neutral [overflow-wrap:anywhere]">
              {preset.templateName}
            </h3>
          </div>
          <div className="pb-x1 pt-x3">
            {amountText != null && (
              <p
                data-slot="preset-detail-amount"
                className={cn(
                  "m-0 text-t9 font-bold tabular-nums",
                  presetAmountColor(preset),
                )}
              >
                {withCommaBreaks(amountText)}
              </p>
            )}
            <p
              data-slot="preset-detail-note"
              className="m-0 pt-x1 pb-x2 text-t3 text-fg-neutral-subtle"
            >
              {joinMeta(noteParts)}
            </p>
          </div>
          {/* 줄이 제 좌우 24 를 갖는다 — 본문 여백 24 를 풀어 화면 끝까지 */}
          <List
            aria-labelledby={titleId}
            className="-mx-x6 w-[calc(100%+var(--spacing-x12))]"
          >
            {rows.map((r) => (
              <ListItem
                key={r.key}
                title={r.name}
                suffixText
                suffix={<span className="block text-end">{r.value}</span>}
              />
            ))}
          </List>
        </ResponsiveDialogBody>
        {/* 버튼은 바닥의 바로 아래 자식 — 크기는 바닥이 준다. 시트에서 [삭제] 는 글자만큼(data-fit), [수정] 이 남은 폭을
            채우고 들지 않으면 위로 쌓인다(bottom-sheet.md 코드 · button.md 긴 라벨) */}
        <ResponsiveDialogFooter>
          <Button
            variant="ghost"
            ghostColor="critical"
            data-fit="content"
            className={wide ? "mr-auto" : undefined}
            onClick={onDelete}
          >
            {tc("delete")}
          </Button>
          <Button variant="neutralSolid" onClick={onEdit}>
            {tc("edit")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
