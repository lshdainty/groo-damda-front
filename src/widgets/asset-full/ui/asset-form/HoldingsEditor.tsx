import { PriceFailBand } from "@/features/stock/ui/phone/price-fail-band";
import { Plus, Trash2 } from "lucide-react";
import { Badge } from "@/shared/ds/badge";
import { Button } from "@/shared/ds/button";
import { Input } from "@/shared/ds/input";
import { ListHeader } from "@/shared/ds/list";
import { Field } from "@/shared/ds/field";
import { AmountInput } from "@/shared/ui/groo/amount-input";
import { KRW, money, wonPrefix } from "@/shared/lib/groo/format";
import { MAX_BALANCE } from "@/shared/lib/groo/amount";
import { currencyUnit } from "@/shared/lib/groo/currency";
import {
  FX_CASH_LABEL_KEY,
  FX_RATE_DECIMALS,
  HOLDING_UNIT_KEY,
  HOLDING_TYPES,
  fxDecimalsOf,
  groupDecimalInput,
  holdingNameOf,
  sanitizeAmountText,
  sanitizeQty,
  qtyNumber,
  type FxCashCurrency,
} from "@/entities/asset";
import {
  HOLDING_ALIAS_MAX,
  type EditFxCash,
  type EditHolding,
  aliasEditable,
  nextHoldingKey,
} from "./form-lib";
import { StockAddButton } from "./StockAddButton";
import { GoldAddButton } from "./GoldAddButton";
import { keepDecimalCaret } from "./decimal-caret";
import type { AssetForm } from "./use-asset-form";
import { joinMeta, lowerFirst, withJoiners } from "@/shared/ds/i18n";

/** 부호 붙은 외화 금액 글의 숫자 부분 — 칸에는 절댓값만 보인다 */
const unsigned = (amount: string) => amount.replace(/^-/, "");
/** 숫자 글에 부호를 붙인다 — 빈 값 · 0 이어도 부호는 그대로 든다(저장할 때 normalizeSignedAmount 가 0 의 부호를 뗀다) */
const withSign = (negative: boolean, digits: string) =>
  negative ? `-${digits}` : digits;

/**
 * 투자의 "보유 종목" 칸(I-17 16) — 머리(칸 이름 + 오른쪽 요약), 종목 추가 줄, 유형 묶음(주식 · 금 · 코인)별 보유 줄.
 * 보유 줄은 이름(연동 = 글 + "연동" Badge · 종목 검색으로 고른 직접 줄 = 별칭 Input(자리 글 = 종목 이름, 뒤 글 = 코드) ·
 * 그 밖 직접 = 이름 Input) · 수량 · 평가액(연동 = 읽기 전용 · 직접 = 금액 칸) · 매수원가 · 지우기.
 * 저장 본문의 보유 목록 계약(전체 교체 · sortOrder · 연동 · 직접 키)은 껍데기 handleSubmit 이 그대로 쥔다.
 *
 * 외화 예수금(2-C)도 이 칸 안에 금 · 코인과 같은 꼴로 선다 — 추가 단추는 금 · 코인 옆, 묶음 머리 "외화 예수금" 아래 통화마다 한 줄
 * (이름 + 지우기 · 금액 · 환율, 금액 칸 아래 "약 …원"). 원화 투자 자산에서만 단추가 서고, 저장은 `fxCash` 키로 따로 간다.
 * 머리 요약의 합계는 보유 평가 + 외화 예수금 원화 평가다(서버 holdingBalance 와 같은 범위).
 */
export function HoldingsEditor({ f }: { f: AssetForm }) {
  const {
    t,
    i18n,
    tCommon,
    holdings,
    setHoldings,
    holdingValueOf,
    holdingsTotal,
    holdingsTotalUnknown,
    allowStock,
    manualAddTypes,
    goldLiveEnabled,
    isForeign,
    holdingPricesFailed,
    holdingPricesRetrying,
    retryHoldingPrices,
    fxCash,
    setFxCash,
    fxAddable,
    addFxCash,
    fxLineIssues,
    fxCashKrwOf,
    fxCashKrwTotal,
    issues,
    showErrors,
  } = f;
  // 보유 평가 · 매수원가는 외화 계좌에서도 원화다(I-13 길 A) — 칸은 "원" 그대로, 외화 계좌에만 칸 아래 안내
  const krwHint = isForeign ? t("holdings.krwInputHint") : undefined;
  const patch = (key: string, p: Partial<EditHolding>) =>
    setHoldings((prev) =>
      prev.map((x) => (x.key === key ? { ...x, ...p } : x)),
    );
  const patchFx = (key: string, p: Partial<EditFxCash>) =>
    setFxCash((prev) => prev.map((x) => (x.key === key ? { ...x, ...p } : x)));
  // 외화 금액은 지금 상태에서 다음 값을 낸다 — 부호 단추와 숫자가 한 입력에서 함께 바뀌어도 서로를 덮지 않게
  const patchFxAmount = (key: string, next: (prev: string) => string) =>
    setFxCash((prev) =>
      prev.map((x) => (x.key === key ? { ...x, amount: next(x.amount) } : x)),
    );
  const fxLabel = (code: string) =>
    t(FX_CASH_LABEL_KEY[code as FxCashCurrency] ?? "fxCash.sectionTitle");
  return (
    <Field
      label={t("holdings.sectionTitle")}
      headerAction={
        <span className="num font-sans text-t5 font-bold text-fg-neutral">
          {holdingsTotalUnknown
            ? // 시세를 모르는 연동 줄이 있으면 합계를 말하지 않는다(0 · 부분합 아님)
              t("holdings.editSummaryUnknown", { count: holdings.length })
            : withJoiners(
                t("holdings.editSummary", {
                  count: holdings.length,
                  // 외화 예수금 원화 평가도 같은 칸 안이라 합계에 든다(서버 holdingBalance 범위).
                  // 외화 예수금이 음수면 합계도 음수다 — 단위까지 공용 money 로 담아 부호가 ₩ 앞에 선다(en "−₩171,040", ko "−171,040원")
                  total: money(holdingsTotal + fxCashKrwTotal),
                }),
              )}
        </span>
      }
      description={
        holdings.length === 0
          ? allowStock
            ? t("holdings.editEmptyHelp")
            : // 금거래소 — 금 상품을 고르면 시세 × g 이다(금 시세 연결이 있을 때). 연결이 없거나 코인 거래소면 평가액을 손으로 적는다
              manualAddTypes.includes("GOLD") && goldLiveEnabled
              ? t("holdings.editEmptyHelpGold")
              : t("holdings.editEmptyHelpManual")
          : undefined
      }
      // 외화 계좌로 바꿨는데 외화 예수금 줄이 남았다 — 서버가 막는다(AST_038). 줄은 지우지 않고 바로 말한다
      invalid={issues.fxCashForeign}
      errorMessage={t("fxCash.foreignAsset")}
    >
      <div
        className="flex flex-col gap-x2"
        role="group"
        aria-label={t("holdings.sectionTitle")}
      >
        {/* 평가액 미리보기의 시세를 못 받았다 — 칸을 비워 두지 않고 그 자리 실패 + [다시 시도](B2a 분할 실패와 같은 꼴, 고정 글) */}
        {holdingPricesFailed && (
          <PriceFailBand
            band={false}
            onRetry={retryHoldingPrices}
            retrying={holdingPricesRetrying}
          />
        )}
        {/* 종목 추가 — 주식은 검색 시트, 금은 금 상품 시트(KRX 금시장 두 상품 + 직접 입력), 코인은 직접 추가로만 담는다(시세 미제공).
          기관이 유형을 정한다 — 증권사는 주식 · 금(KRX 금시장은 증권사 계좌에서 산다), 금거래소는 금, 코인 거래소는 코인. */}
        <div className="flex flex-wrap gap-x2">
          {allowStock && <StockAddButton f={f} />}
          {/* 금은 KRX 금시장 상품을 고른다(연동 — 시세 × g) · 그 시트 맨 아래 "직접 입력" 이 지금까지의 수동 금 줄 */}
          {manualAddTypes.includes("GOLD") && <GoldAddButton f={f} />}
          {manualAddTypes.includes("CRYPTO") && (
            <Button
              type="button"
              variant="neutralOutline"
              size="small"
              onClick={() =>
                setHoldings((prev) => [
                  ...prev,
                  {
                    key: nextHoldingKey(),
                    holdingType: "CRYPTO",
                    linked: false,
                    holdingName: "",
                    holdingValue: 0,
                  },
                ])
              }
            >
              <Plus aria-hidden />
              {t("holdings.addCrypto")}
            </Button>
          )}
          {/* 외화 예수금 — 원화 투자 자산이고 그 통화 줄이 아직 없을 때만(통화당 한 줄) */}
          {fxAddable.map((code) => (
            <Button
              key={code}
              type="button"
              variant="neutralOutline"
              size="small"
              onClick={() => addFxCash(code)}
            >
              <Plus aria-hidden />
              {t("holdings.addFxCash", { name: lowerFirst(fxLabel(code)) })}
            </Button>
          ))}
        </div>
        {holdings.length > 0 && (
          <div>
            {HOLDING_TYPES.map(({ type, labelKey }) => {
              const rows = holdings.filter((h) => h.holdingType === type);
              if (rows.length === 0) return null;
              return (
                <section key={type} aria-label={t(labelKey)}>
                  <div className="-mx-x6">
                    <ListHeader as="h3">{t(labelKey)}</ListHeader>
                  </div>
                  {rows.map((h) => {
                    const val = holdingValueOf(h);
                    const nameOf = h.linked ? undefined : (h.holdingName ?? "");
                    // 연동 이름은 저장된 보유(서버 응답) · 검색 추가분(검색 결과) 모두 마스터 이름에서 언어에 맞춰 고른다
                    const label = holdingNameOf(h, i18n.language);
                    // 별칭 칸 — 종목 검색으로 고른 수동 줄(코드 있음) · 별칭이 붙은 줄. 비우면 별칭을 떼고 아래 이름(자리 글)으로 돌아간다
                    const alias = aliasEditable(h);
                    const plainName = holdingNameOf(
                      { ...h, holdingAlias: null },
                      i18n.language,
                    );
                    return (
                      <div
                        key={h.key}
                        data-slot="holding-row"
                        className="flex flex-col gap-x3 py-x3"
                      >
                        <div className="flex items-center gap-x2">
                          <div className="min-w-0 flex-1">
                            {h.linked ? (
                              <>
                                <div className="flex flex-wrap items-center gap-x2 font-sans text-t5 font-medium text-fg-neutral">
                                  <span className="min-w-0 break-keep">
                                    {label.name}
                                  </span>
                                  <Badge variant="weak" tone="informative">
                                    {t("holdings.linkedBadge")}
                                  </Badge>
                                </div>
                                <div className="num font-sans text-t3 text-fg-neutral-subtle">
                                  {label.code
                                    ? joinMeta([
                                        label.code,
                                        t("holdings.editLinkedSub"),
                                      ])
                                    : t("holdings.editLinkedSub")}
                                </div>
                              </>
                            ) : alias ? (
                              // 이름은 별칭으로 고친다 — holdingName 은 매매 짝 키라 바꾸면 그 이름으로 남은 매매와 갈라진다
                              <Input
                                aria-label={t("holdings.aliasLabel")}
                                value={h.holdingAlias ?? ""}
                                placeholder={plainName.name}
                                maxLength={HOLDING_ALIAS_MAX}
                                suffix={plainName.code ?? undefined}
                                onChange={(e) =>
                                  patch(h.key, { holdingAlias: e.target.value })
                                }
                              />
                            ) : (
                              // 미연동은 이름도 고칠 수 있어야 한다 — 금·코인은 검색으로 이름을 받지 못한다.
                              <Input
                                aria-label={t("holdings.nameLabel")}
                                value={nameOf}
                                placeholder={t("holdings.namePlaceholder")}
                                onChange={(e) =>
                                  patch(h.key, { holdingName: e.target.value })
                                }
                              />
                            )}
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            ghostColor="neutralSubtle"
                            layout="iconOnly"
                            size="small"
                            aria-label={t("holdings.removeOf", {
                              name:
                                h.linked || alias
                                  ? label.name
                                  : (h.holdingName ?? ""),
                            })}
                            onClick={() =>
                              setHoldings((prev) =>
                                prev.filter((x) => x.key !== h.key),
                              )
                            }
                          >
                            <Trash2 />
                          </Button>
                        </div>
                        <div className="grid grid-cols-2 gap-x-x4 gap-y-x3">
                          {/* 수량 — 연동은 필수(시세×수량), 미연동은 선택. 소수 허용(0.05 BTC·3.75g) */}
                          <Field label={t("holdings.quantity")}>
                            <Input
                              inputMode="decimal"
                              // 쓰는 동안 쉼표(input.md 「숫자 · 금액」) — 상태 · 저장은 쉼표 없는 글
                              value={groupDecimalInput(h.quantity ?? "")}
                              suffix={t(HOLDING_UNIT_KEY[h.holdingType])}
                              onChange={(e) => {
                                const quantity = sanitizeQty(e.target.value);
                                keepDecimalCaret(e.target, quantity);
                                patch(h.key, { quantity });
                              }}
                            />
                          </Field>
                          {/* 평가액 — 연동은 시세로 계산(읽기 전용), 미연동은 직접 입력 */}
                          <Field
                            label={t("holdings.value")}
                            description={h.linked ? undefined : krwHint}
                          >
                            {h.linked ? (
                              <Input
                                readOnly
                                value={val != null ? KRW(val) : "—"}
                                suffix={
                                  val != null ? tCommon("searchWon") : undefined
                                }
                              />
                            ) : (
                              <AmountInput
                                max={MAX_BALANCE}
                                value={
                                  h.holdingValue != null
                                    ? String(h.holdingValue)
                                    : ""
                                }
                                onValueChange={(v) =>
                                  patch(h.key, {
                                    holdingValue: parseInt(v, 10) || 0,
                                  })
                                }
                              />
                            )}
                          </Field>
                          {/* 매수원가 — 실현손익의 기준. 매수·매도로 쌓이지만
                            앱을 쓰기 전부터 갖고 있던 보유는 여기서 적어 넣어야 손익이 맞는다. */}
                          <Field
                            label={t("holdings.totalCost")}
                            description={
                              h.totalCost != null &&
                              h.totalCost > 0 &&
                              qtyNumber(h.quantity) ? (
                                <>
                                  {krwHint && (
                                    <span className="block">{krwHint}</span>
                                  )}
                                  {t("holdings.avgPriceInline", {
                                    avg: `${wonPrefix()}${KRW(
                                      Math.round(
                                        h.totalCost /
                                          (qtyNumber(h.quantity) || 1),
                                      ),
                                    )}`,
                                  })}
                                </>
                              ) : (
                                krwHint
                              )
                            }
                            className="col-span-2"
                          >
                            <AmountInput
                              max={MAX_BALANCE}
                              value={
                                h.totalCost != null ? String(h.totalCost) : ""
                              }
                              onValueChange={(v) =>
                                patch(h.key, {
                                  totalCost: parseInt(v, 10) || 0,
                                })
                              }
                            />
                          </Field>
                        </div>
                      </div>
                    );
                  })}
                </section>
              );
            })}
          </div>
        )}
        {fxCash.length > 0 && (
          <section aria-label={t("fxCash.sectionTitle")}>
            <div className="-mx-x6">
              <ListHeader as="h3">{t("fxCash.sectionTitle")}</ListHeader>
            </div>
            {fxCash.map((l) => {
              const err = fxLineIssues(l);
              const krw = fxCashKrwOf(l);
              const name = fxLabel(l.currency);
              return (
                <div
                  key={l.key}
                  data-slot="fx-cash-row"
                  className="flex flex-col gap-x3 py-x3"
                >
                  <div className="flex items-center gap-x2">
                    <div className="min-w-0 flex-1">
                      <div className="font-sans text-t5 font-medium text-fg-neutral">
                        <span className="min-w-0 break-keep">{name}</span>
                      </div>
                      <div className="num font-sans text-t3 text-fg-neutral-subtle">
                        {l.currency}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      ghostColor="neutralSubtle"
                      layout="iconOnly"
                      size="small"
                      aria-label={t("holdings.removeOf", {
                        name: lowerFirst(name),
                      })}
                      onClick={() =>
                        setFxCash((prev) => prev.filter((x) => x.key !== l.key))
                      }
                    >
                      <Trash2 />
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 gap-x-x4 gap-y-x3">
                    {/* 금액 — 통화 단위(USD 센트까지). 마이너스도 정상이다(잔액 부족으로 막지 않는다) — 칸에는 절댓값, 부호는 칸 앞 부호 단추가 든다
                      (groo-design input.md 「음수를 받는 금액」). 상태(l.amount)는 부호 붙은 글 그대로라 저장 본문 · 미리보기가 같은 값을 본다 */}
                    <Field
                      label={t("fxCash.amount")}
                      description={
                        krw != null
                          ? t("fx.approxKrw", { amount: money(krw) })
                          : undefined
                      }
                      invalid={showErrors && err.amount}
                      errorMessage={t("fxCash.amountRequired")}
                    >
                      <Input
                        inputMode="decimal"
                        autoComplete="off"
                        value={groupDecimalInput(unsigned(l.amount))}
                        placeholder="0"
                        suffix={currencyUnit(l.currency)}
                        signToggle
                        negative={l.amount.startsWith("-")}
                        onNegativeChange={(negative) =>
                          patchFxAmount(l.key, (prev) =>
                            withSign(negative, unsigned(prev)),
                          )
                        }
                        onChange={(e) => {
                          const digits = sanitizeAmountText(
                            e.target.value,
                            fxDecimalsOf(l.currency),
                          );
                          keepDecimalCaret(e.target, digits);
                          // 부호는 지금 상태의 것을 잇는다 — 같은 입력에서 칸이 부호를 바꿨으면(붙여 넣은 '-') 그 갱신이 먼저 들어 있다
                          patchFxAmount(l.key, (prev) =>
                            withSign(prev.startsWith("-"), digits),
                          );
                        }}
                      />
                    </Field>
                    {/* 환율 — 통화 1단위당 원화. 기본은 수동 입력, 구독자는 서버가 16시에 갱신한다 */}
                    <Field
                      label={t("form.exchangeRate")}
                      invalid={showErrors && err.exchangeRate}
                      errorMessage={t("form.exchangeRateRequired")}
                    >
                      <Input
                        inputMode="decimal"
                        autoComplete="off"
                        value={groupDecimalInput(l.exchangeRate)}
                        placeholder={t("form.exchangeRatePlaceholder", {
                          code: l.currency,
                        })}
                        onChange={(e) => {
                          const exchangeRate = sanitizeAmountText(
                            e.target.value,
                            FX_RATE_DECIMALS,
                          );
                          keepDecimalCaret(e.target, exchangeRate);
                          patchFx(l.key, { exchangeRate });
                        }}
                      />
                    </Field>
                  </div>
                </div>
              );
            })}
          </section>
        )}
      </div>
    </Field>
  );
}
