import { useSaveFailureText } from "@/shared/lib/save-failure-text";
import { useState } from "react";
import { Coins, Search, SearchX } from "lucide-react";
import { useTranslation } from "react-i18next";

import { MAX_AMOUNT } from "@/shared/lib/groo/amount";
import { AmountInput } from "@/shared/ui/groo/amount-input";
import { SaveFailCallout } from "@/shared/ui/groo/save-fail-callout";
import { Field } from "@/shared/ds/field";
import { Input } from "@/shared/ds/input";
import { List, ListButtonItem, ListItem, ListTile } from "@/shared/ds/list";
import { ResultSection } from "@/shared/ds/result-section";
import { ScrollFog } from "@/shared/ds/scroll-fog";
import {
  SEARCHABLE_LIST_STATUS_TOP,
  matchesSearch,
} from "@/shared/ds/searchable-list";
import { joinMeta, useDsText } from "@/shared/ds/i18n";
import { Textarea } from "@/shared/ds/textarea";
import { Icon } from "@/shared/ui/groo/primitives";
import { getPaletteByColor } from "@/shared/lib/groo/chart-palette";
import { money } from "@/shared/lib/groo/format";
import { looksLikePaymentSms, parseSms } from "@/features/sms";
import { transferPartiesLabel } from "@/features/asset-transfer";
import { ArrowRightLeft } from "lucide-react";
import type { TxForm } from "../model/use-tx-form";
import { AmountEntry } from "./AmountEntry";
import { RowError, RowValue, StepRow } from "./tx-parts";

const MEMO_MAX = 500;
const PRESET_NAME_MAX = 12;

/** 금액 단계 (D 25) — 밑줄 금액 칸 + 끝 통화 칩. "완료" 에 넣고 ← 는 버린다 */
export function AmountSub({ f }: { f: TxForm }) {
  const { t } = useTranslation("expense");
  const err = f.errors.tooLarge
    ? t("addTx.amountTooLarge")
    : f.showErrors && f.errors.entry
      ? t("addTx.entryRequired")
      : undefined;
  return (
    <Field
      label={t("form.amount")}
      invalid={!!err}
      errorMessage={err}
      // 두 계좌 통화가 다른 이체 — 칸 아래 읽기 전용 "받는 금액 약 $1,000.00"(I-13)
      description={f.transferHintText ?? undefined}
      className="px-global-gutter pb-x2 pt-x3 [&_label]:sr-only"
    >
      <AmountEntry
        f={f}
        label={t("form.amount")}
        autoFocus
        onEnter={() => f.setSub(null)}
      />
    </Field>
  );
}

/** 원화 금액 단계(D 22) — 외화 거래의 카드사 청구액으로 원화만 고친다. 현지 금액 · 환율은 그대로(통화 칩 없음) */
export function KrwAmountSub({ f }: { f: TxForm }) {
  const { t } = useTranslation("expense");
  const err = f.errors.tooLarge ? t("addTx.amountTooLarge") : undefined;
  return (
    <Field
      label={t("addTx.krwAmount")}
      invalid={!!err}
      errorMessage={err}
      className="px-global-gutter pb-x2 pt-x3 [&_label]:sr-only"
    >
      <AmountInput
        variant="underline"
        aria-label={t("addTx.krwAmount")}
        autoFocus
        value={f.amount}
        max={MAX_AMOUNT}
        onValueChange={f.setAmount}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            f.setSub(null);
          }
        }}
      />
    </Field>
  );
}

/** 메모 단계 — Textarea 최대 500 */
export function MemoSub({ f }: { f: TxForm }) {
  const { t } = useTranslation("expense");
  return (
    <Field
      label={t("addTx.memo")}
      maxGraphemeCount={MEMO_MAX}
      className="px-global-gutter pb-x2 pt-x1 [&_label]:sr-only"
    >
      <Textarea
        autoFocus
        rows={3}
        value={f.description}
        placeholder={t("addTx.optional")}
        onChange={(e) => f.setDescription(e.target.value)}
      />
    </Field>
  );
}

/** 수수료 · 이자 단계 — 밑줄 금액 칸 하나(이자는 칸 아래 안내) */
export function FeeSub({ f, kind }: { f: TxForm; kind: "fee" | "interest" }) {
  const { t } = useTranslation("expense");
  const label = kind === "fee" ? t("addTx.fee") : t("addTx.interest");
  const value = kind === "fee" ? f.fee : f.interest;
  const set = kind === "fee" ? f.setFee : f.setInterest;
  return (
    <Field
      label={label}
      description={kind === "interest" ? t("addTx.interestHint") : undefined}
      className="px-global-gutter pb-x2 pt-x3 [&_label]:sr-only"
    >
      {/* 수수료 · 이자도 보내는 계좌 통화다(I-13) — 뒤 글자가 그 통화 */}
      <AmountInput
        variant="underline"
        aria-label={label}
        unit={f.transferUnit}
        autoFocus
        value={value}
        max={MAX_AMOUNT}
        onValueChange={set}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            f.setSub(null);
          }
        }}
      />
    </Field>
  );
}

/**
 * 결제 문자 단계 (D 23) — 붙여넣고 [문자 읽기]. 실패는 칸 아래 글(서버 원문 없음).
 * 성공이면 칸을 채우고 2단계로 간다. 금액을 못 읽은 문자는 서버가 "인식 못 함" 으로 돌려 단계에 남는다.
 */
export function SmsSub({
  f,
  runRef,
}: {
  f: TxForm;
  /** 바닥 버튼이 부르는 읽기 */
  runRef: React.RefObject<(() => void) | null>;
}) {
  const { t } = useTranslation("expense");
  const [text, setText] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const run = async () => {
    const value = text.trim();
    if (loading) return;
    if (!value || !looksLikePaymentSms(value)) {
      setNotice(t("sms.notRecognized"));
      return;
    }
    setLoading(true);
    f.setSmsLoading(true);
    setNotice(null);
    try {
      const parsed = await parseSms(value, { silent: true });
      if (!parsed.matched) {
        setNotice(t("sms.notRecognized"));
        return;
      }
      // 취소 문자는 원 거래를 특정할 수 없어 자동 기록하지 않는다 — 결제와 취소가 둘 다 지출로 쌓여 두 배가 된다
      if (parsed.cancel) {
        setNotice(t("sms.cancelNotice"));
        return;
      }
      f.applySms(value, parsed);
      f.finishSms();
    } catch {
      // 통신 실패는 서버 원문 대신 고정 글
      setNotice(t("sms.parseFailed"));
    } finally {
      setLoading(false);
      f.setSmsLoading(false);
    }
  };
  runRef.current = () => void run();
  return (
    <Field
      label={t("sms.label")}
      invalid={!!notice}
      errorMessage={notice ?? undefined}
      description={t("sms.help")}
      className="px-global-gutter pb-x2 pt-x1"
    >
      <Textarea
        autoFocus
        rows={4}
        value={text}
        placeholder={t("sms.pastePlaceholder")}
        onChange={(e) => {
          setText(e.target.value);
          setNotice(null);
        }}
      />
    </Field>
  );
}

/**
 * "모두 보기" — 지금 종류의 프리셋 전부(사용 많은 순). 고르면 칩과 같은 길(금액이 있으면 2단계, 비었으면 1단계).
 *
 * 위 밑줄 검색칸이 이름 · 기본 내역(거래처)으로 거른다 — 앱 `PresetPickBody` 와 같은 규칙(`matchesSearch`: NFC · 대소문자 ·
 * 공백 무시 · 포함). 검색칸은 흐림 밖 위에 붙고 결과만 끝 흐림(overlayBody) 안에서 스크롤한다(searchable-list.md 「끝 흐림은
 * 결과에만」) — 그래서 본문 끝 흐림은 끄고(AddTxSheet) 이 단계가 본문 높이를 채운다.
 * 목록은 Searchable List 로 옮기지 않는다 — 프리셋 줄은 오른쪽 금액 열이 있어 기존 줄을 그대로 쓰고 구조만 같게 짠다(↓ ↑ · Enter
 * 이동은 없다. 줄은 Tab 으로 옮기고 Enter · Space 로 고른다). 열 때 검색칸에 초점을 주지 않는다 — 둘러보는 단계라 키보드가 바로
 * 올라오지 않게. 결과 없음은 Searchable List 빈 상태(SearchableListEmpty)와 같은 Result Section · 문구다.
 */
export function PresetAllSub({ f }: { f: TxForm }) {
  const { t } = useTranslation("expense");
  const dsT = useDsText();
  const [query, setQuery] = useState("");
  const typed = query.trim();
  const shown = f.templates
    .filter(
      (p) =>
        p.expenseType === f.type &&
        matchesSearch(query, p.templateName, p.merchant),
    )
    .sort((a, b) => b.useCount - a.useCount);
  return (
    <div data-testid="preset-all" className="flex min-h-0 flex-1 flex-col">
      {/* 검색칸 — 흐림 밖 위에 붙는다. 결과와 사이 8(searchable-list.yaml root.gap) */}
      <div className="px-global-gutter pb-x2">
        <Input
          variant="underline"
          prefixIcon={<Search />}
          clearable
          type="text"
          autoComplete="off"
          enterKeyHint="search"
          placeholder={t("addTx.presetSearch")}
          aria-label={t("addTx.presetSearch")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {/* 흐림은 결과에만 — 0건 안내는 같은 자리에서 흐림 없이 스크롤만(searchable-list.md "끝 흐림은 결과에만") */}
      <ScrollFog
        use="overlayBody"
        fog={shown.length > 0}
        data-testid="preset-all-results"
        className="min-h-0 flex-1"
      >
        {shown.length === 0 ? (
          <ResultSection
            kind="empty"
            size="medium"
            icon={<SearchX />}
            // SearchableListEmpty 와 같이 결과 자리 위(검색칸 바로 아래)에 붙인다 — 세로 가운데로 내리지 않는다
            className={SEARCHABLE_LIST_STATUS_TOP}
            title={
              typed
                ? dsT("searchableList.emptyFor", { query: typed })
                : dsT("searchableList.empty")
            }
          />
        ) : (
          <List aria-label={t("addTx.presetAllTitle")}>
            {shown.map((p) => {
              const cat = f.categories.find((c) => c.rowId === p.categoryRowId);
              const palette = getPaletteByColor(cat?.color ?? null);
              return (
                <ListButtonItem
                  key={p.rowId}
                  title={p.templateName}
                  prefix={
                    p.expenseType === "TRANSFER" ? (
                      <ListTile>
                        <ArrowRightLeft aria-hidden className="size-[20px]" />
                      </ListTile>
                    ) : (
                      <ListTile
                        style={{ background: palette.bg, color: palette.color }}
                      >
                        <Icon name={cat?.icon ?? "tag"} size={20} />
                      </ListTile>
                    )
                  }
                  suffix={
                    p.lockAmount === "Y" && p.amount != null ? (
                      <RowValue>{money(p.amount)}</RowValue>
                    ) : undefined
                  }
                  suffixText
                  onClick={() => {
                    f.setSub(null);
                    f.togglePreset(p);
                  }}
                />
              );
            })}
          </List>
        )}
      </ScrollFog>
    </div>
  );
}

/** 프리셋 저장 단계 (E 32) — 요약 줄 · 이름 · 금액 줄 하나(Q6 B). 금액 0 은 "비워 둠" 으로 저장된다 */
export function PresetSaveSub({ f }: { f: TxForm }) {
  const { t } = useTranslation("expense");
  const sft = useSaveFailureText();
  const isTransfer = f.type === "TRANSFER";
  const cat = f.selectedCategory;
  const palette = getPaletteByColor(cat?.color ?? null);
  const fromName =
    f.assets.find((a) => a.rowId === f.fromAssetRowId)?.assetName ?? null;
  const toName =
    f.assets.find((a) => a.rowId === f.toAssetRowId)?.assetName ?? null;
  const assetName =
    f.assets.find((a) => a.rowId === f.assetRowId)?.assetName ?? null;
  const catParent =
    cat?.parentRowId != null
      ? f.categories.find((c) => c.rowId === cat.parentRowId)
      : null;
  const catLabel = cat
    ? catParent
      ? joinMeta([catParent.categoryName, cat.categoryName])
      : cat.categoryName
    : t("savePreset.noCategory");
  const presetAmountNum = Number(f.presetAmount) || 0;
  const issue =
    f.presetShow && f.presetNameIssue
      ? f.presetNameIssue === "required"
        ? t("savePreset.nameRequired")
        : t("savePreset.nameDuplicate")
      : null;
  const needs =
    f.presetShow && f.presetNeeds
      ? f.presetNeeds === "category"
        ? t("savePreset.needCategory")
        : t("savePreset.needParties")
      : null;
  return (
    <>
      {f.presetFailed && (
        <div className="px-global-gutter pb-x5">
          <SaveFailCallout>
            {sft(f.presetError, t("addTx.saveFailed"))}
          </SaveFailCallout>
        </div>
      )}
      <List>
        <ListItem
          title={
            isTransfer
              ? t("addTx.transfer")
              : f.merchant || t("savePreset.noMerchant")
          }
          detail={
            isTransfer
              ? transferPartiesLabel(fromName, toName)
              : joinMeta([catLabel, assetName])
          }
          prefix={
            isTransfer ? (
              <ListTile>
                <ArrowRightLeft aria-hidden className="size-[20px]" />
              </ListTile>
            ) : (
              <ListTile
                style={{ background: palette.bg, color: palette.color }}
              >
                <Icon name={cat?.icon ?? "tag"} size={20} />
              </ListTile>
            )
          }
          suffix={<RowValue>{money(f.amountNumber)}</RowValue>}
        />
      </List>
      {needs && <RowError>{needs}</RowError>}
      <Field
        label={t("savePreset.name")}
        invalid={!!issue}
        errorMessage={issue ?? undefined}
        maxGraphemeCount={PRESET_NAME_MAX}
        className="px-global-gutter pb-x2 pt-x3"
      >
        <Input
          autoFocus
          value={f.presetName}
          placeholder={t("savePreset.namePlaceholder")}
          onChange={(e) => f.setPresetName(e.target.value)}
        />
      </Field>
      <StepRow
        title={t("savePreset.amountRow")}
        prefix={<Coins />}
        value={
          presetAmountNum > 0
            ? money(presetAmountNum)
            : t("savePreset.amountEmpty")
        }
        empty={presetAmountNum <= 0}
        onClick={() => f.setSub("presetAmount")}
      />
    </>
  );
}

/** 프리셋 금액 단계 — 비워 두면 불러올 때 금액을 직접 넣는다 */
export function PresetAmountSub({ f }: { f: TxForm }) {
  const { t } = useTranslation("expense");
  return (
    <Field
      label={t("savePreset.amountRow")}
      description={t("savePreset.amountHint")}
      className="px-global-gutter pb-x2 pt-x3 [&_label]:sr-only"
    >
      <AmountInput
        variant="underline"
        aria-label={t("savePreset.amountRow")}
        autoFocus
        value={f.presetAmount}
        max={MAX_AMOUNT}
        onValueChange={f.setPresetAmount}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            f.setSub("presetSave");
          }
        }}
      />
    </Field>
  );
}
