import { useTranslation } from "react-i18next";
import { Check, ChevronDown } from "lucide-react";

import { MAX_AMOUNT } from "@/shared/lib/groo/amount";
import { AmountInput } from "@/shared/ui/groo/amount-input";
import { Chip } from "@/shared/ds/chip";
import { List, ListButtonItem } from "@/shared/ds/list";
import { CURRENCIES, currencySymbol } from "@/shared/lib/groo/currency";
import type { TxForm } from "../model/use-tx-form";
import { PickSurface } from "./tx-parts";
import { DecimalInput } from "./DecimalInput";

/** 통화 칩 — 칸 끝 "{기호} {코드}" + ▾ . 누르면 통화 고르기(시트 · Popover) */
export function CurrencyChip({ f }: { f: TxForm }) {
  const { t } = useTranslation("expense");
  const code = f.origCurrency;
  return (
    <PickSurface
      title={t("addTx.currencyTitle")}
      trigger={({ onClick, open }) => (
        <Chip
          variant="solid"
          size="small"
          // 칩은 값과 같은 줄, 칸 여백에 겹치지 않는다 — 칸 높이는 칩 32 + 위아래 8 = 48(1280 이상 밑줄 medium 44)
          // (input.md "통화를 고르는 금액" · input.yaml currencyChip, groo-design #327)
          suffixIcon={<ChevronDown aria-hidden />}
          aria-label={t("addTx.currencyChip", { code })}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={onClick}
        >
          {currencySymbol(code)} {code}
        </Chip>
      )}
    >
      {({ close, name }) => (
        <div className="-mx-x6">
          <List {...name}>
            {CURRENCIES.map((c) => (
              <ListButtonItem
                key={c.code}
                title={`${c.symbol} ${c.code}`}
                aria-current={c.code === code ? true : undefined}
                suffix={c.code === code ? <Check aria-hidden /> : undefined}
                onClick={() => {
                  f.changeCurrency(c.code);
                  close();
                }}
              />
            ))}
          </List>
        </div>
      )}
    </PickSurface>
  );
}

/**
 * 밑줄 금액 칸 (D 20 · 20a) — 원화면 정수 + 뒤 글자 대신 통화 칩, 외화면 현지 금액(소수 둘째 자리).
 * 이체에는 통화 칩이 없다(외화는 지출 · 수입에만) — 뒤 글자는 보내는 계좌 통화(I-13 — 원화 "원", USD 계좌면 "$").
 */
export function AmountEntry({
  f,
  inputRef,
  onEnter,
  label,
  autoFocus,
  invalid,
}: {
  f: TxForm;
  inputRef?: (el: HTMLInputElement | null) => void;
  onEnter?: () => void;
  label: string;
  autoFocus?: boolean;
  invalid?: boolean;
}) {
  const showChip = f.type !== "TRANSFER";
  const enter = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && onEnter) {
      e.preventDefault();
      onEnter();
    }
  };
  if (f.isForeignTx) {
    return (
      <DecimalInput
        ref={inputRef}
        variant="underline"
        aria-label={label}
        autoFocus={autoFocus}
        aria-invalid={invalid || undefined}
        value={f.origAmount}
        onValueChange={(v) => {
          f.setOrigAmount(v);
          f.clearPresetMark();
        }}
        onKeyDown={enter}
        suffix={showChip ? <CurrencyChip f={f} /> : undefined}
      />
    );
  }
  return (
    <AmountInput
      ref={inputRef}
      variant="underline"
      aria-label={label}
      autoFocus={autoFocus}
      aria-invalid={invalid || undefined}
      value={f.amount}
      max={MAX_AMOUNT}
      onValueChange={f.setAmount}
      onKeyDown={enter}
      unit={showChip ? <CurrencyChip f={f} /> : f.transferUnit}
    />
  );
}
