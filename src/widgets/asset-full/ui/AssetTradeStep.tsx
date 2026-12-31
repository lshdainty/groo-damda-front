import { useSaveFailureText } from "@/shared/lib/save-failure-text";
import { loadFailed } from "@/shared/api";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/shared/ds/button";
import { SaveFailCallout } from "@/shared/ui/groo/save-fail-callout";
import { BandFailure } from "@/shared/ui/groo/band-parts";
import { useMinuteKey } from "@/shared/hooks/use-minute-key";
import { useScrollToError } from "@/shared/hooks/useScrollToError";
import { ChipRadio, ChipRadioGroup } from "@/shared/ds/chip";
import { formatDateValue, parseDayKey } from "@/shared/ds/date-picker";
import { InputButton } from "@/shared/ds/input-button";
import { formatTimeValue } from "@/shared/ds/time-picker";
import { CalendarDays, CircleAlert, Clock } from "lucide-react";
import {
  DayPickSurface,
  TimePickSurface,
} from "@/widgets/calendar/ui/event-form/pickers";
import {
  ResponsiveDialogBody,
  ResponsiveDialogFooter,
} from "@/shared/ds/dialog";
import { Field } from "@/shared/ds/field";
import { Input } from "@/shared/ds/input";
import { List, ListItem } from "@/shared/ds/list";
import { useWideSurface } from "@/shared/ds/overlay";
import { Select, SelectGroup, SelectItem } from "@/shared/ds/select";
import { AmountInput } from "@/shared/ui/groo/amount-input";
import { DateTimePairGroup } from "@/shared/ui/groo/date-time-pair";
import { pairFieldName } from "@/shared/ui/groo/date-time-pair-name";
import { i18n } from "@/shared/i18n/config";
import { useCreateTrade, useAssets, useTradePreview } from "@/features/asset";
import { keepDecimalCaret } from "./asset-form/decimal-caret";
import {
  sanitizeQty,
  qtyNumber,
  formatQty,
  holdingNameOf,
  holdingQtyText,
  toKrw,
  FX_CASH_CURRENCIES,
  FX_CASH_LABEL_KEY,
  FX_RATE_DECIMALS,
  decimalScale,
  decimalSign,
  formatFxAmount,
  fxDecimalsOf,
  fxRateInputText,
  groupDecimalInput,
  normalizeSignedAmount,
  sanitizeAmountText,
  type FxCashCurrency,
} from "@/entities/asset";
import type {
  Asset,
  AssetHolding,
  AssetTradeFormValues,
  TradeType,
} from "@/entities/asset";
import { MINUS, money, plusOf } from "@/shared/lib/groo/format";
import { todayLocalKey } from "@/shared/lib/date";
import {
  currencyUnit,
  formatAssetAmount,
  isForeignCurrency,
} from "@/shared/lib/groo/currency";
import {
  dsLocale,
  joinMeta,
  lowerFirst,
  META_SEPARATOR,
  withCommaBreaks,
  withJoiners,
} from "@/shared/ds/i18n";
import {
  capToTradeNow,
  liftToTradeFloor,
  tradeDateErrorText,
  tradeFloorKey,
} from "../lib/trade-floor";
import { useSaveFailAfterLeave } from "@/shared/lib/save-fail-after-leave";
import { errorCodeOf } from "./asset-form/save-reason";

/**
 * 매수·매도 입력 — 보유 상세(groo-design #328 bottom-sheet.md "보유 상세 — 바닥 [매도] · [매수]") 표면 안의 다음 단계.
 * 표면(ResponsiveDialog · 머리)은 보유 상세(HoldingDetailDialog)가 들고, 이 단계는 본문 · 바닥만 그린다. 머리 ← · 기기 뒤로 가기 ·
 * 1280 이상 바닥 [취소] = 보유 상세로 한 단계 뒤(쓴 값이 있으면 먼저 "작성한 내용이 사라져요" — 표면 주인이 묻는다), 저장하면 표면을
 * 모두 닫는다.
 *
 * <p>예수금이 줄고 느는 진짜 사건을 여기서 기록한다. 이게 없으면 평가액 갱신을 보고
 * 예수금을 추측해야 하는데, 시세 변동·추가 매수·재등록이 전부 같은 갱신으로 들어와
 * 구분되지 않는다.
 *
 * <p>거래대금은 수수료를 뺀 순수 금액이다. 수수료는 매수면 취득원가에 들어가고 매도면
 * 대금에서 빠진다 — 어느 쪽이든 예수금에서 실제로 나간다.
 *
 * <p>달러 결제(2-C) — 원화 투자 자산은 결제(매수) · 받을 곳(매도)에 "달러 예수금" 을 고를 수 있다. 고르면 금액 · 수수료 칸이 달러
 * (센트까지)로 바뀌고 적용 환율 칸이 선다(기본은 그 줄의 환율). 원화 거래대금 · 수수료는 서버가 1회 반올림해 정하고 미리보기로 보인다.
 * 매수는 달러 예수금 줄이 줄고 매도는 는다 — 원화 예수금은 그대로다. 잔액이 모자라도 막지 않는다(마이너스가 정상).
 */
export function AssetTradeStep({
  asset,
  holding,
  defaultType = "BUY",
  onBack,
  onDone,
  onStateChange,
}: {
  asset: Asset;
  /** 어떤 종목인지 정해진 채로 들어온다 — 여기서 다시 고르게 하면 편집과 역할이 겹친다. */
  holding: AssetHolding;
  defaultType?: TradeType;
  /** 1280 이상 바닥 [취소] — 머리 ← 와 같은 한 단계 뒤(쓴 값을 묻는 건 표면 주인이 한다) */
  onBack: () => void;
  /** 저장했다 — 표면을 모두 닫는다 */
  onDone: () => void;
  /** 쓴 값 · 저장 중 — 표면(닫기 원 · 바깥 · 끌기)이 그 순간의 값으로 묻고 막는다 */
  onStateChange: (state: { dirty: boolean; busy: boolean }) => void;
}) {
  const { t } = useTranslation("asset");
  const { t: tc } = useTranslation("common");
  const wide = useWideSurface();
  // 저장 실패는 전역 서버 원문 토스트 대신 폼 맨 위 Callout(고정 글)이 알린다 — 요청은 silent, 폼은 열린 채 · 쓴 값 그대로
  const createMut = useCreateTrade({ silent: true });
  // 결제 계좌 후보 — 폼 안의 참조 목록이라 실패해도 폼은 그대로 두고, 저장할 때 다시 받는다(submit)
  const assetsQ = useAssets({ silent: true });
  const assetsData = assetsQ.data;
  // 결제 계좌 후보 — 이 증권계좌 자신은 뺀다(예수금 경로와 같아진다).
  const settlementOptions = useMemo(
    () =>
      (assetsData?.assets ?? []).filter(
        (a) =>
          a.rowId !== asset.rowId &&
          a.assetType !== "CREDIT_CARD" &&
          a.assetType !== "CHECK_CARD",
      ),
    [assetsData, asset.rowId],
  );

  const [type, setType] = useState<Exclude<TradeType, "OPENING">>(
    defaultType === "SELL" ? "SELL" : "BUY",
  );
  const [quantity, setQuantity] = useState("");
  const [amount, setAmount] = useState("");
  const [fee, setFee] = useState("");
  // 기기 시계의 벽시계 시각(시간대 없는 글) — toISOString() 은 UTC 라 한국에서 9시간 과거로 표시 · 저장된다
  const nowAt = useMinuteKey();
  /** 직접 고른 거래일시 — 고른 적이 없으면 null */
  const [pickedAt, setPickedAt] = useState<string | null>(null);
  /** 고르개를 연 동안 · 저장하는 동안 멈춰 둔 거래일시 — 아니면 null */
  const [heldAt, setHeldAt] = useState<string | null>(null);
  // 칸에 보이는 거래일시 — 고르지 않은 동안은 저장될 때와 맞게 지금을 따라간다(디자인시스템 판정 2026-12-31)
  const tradeDate = pickedAt ?? heldAt ?? nowAt;
  // 요청 · 미리보기에 싣는 거래일시 — 고른 적이 없으면 비워 서버가 저장한 때를 쓴다(앱 `_tradeDateText` 와 같은 규칙).
  // 보이는 값은 분까지라, 그대로 보내면 같은 분에 고친 예수금보다 앞서 매매가 잔액에서 빠진다(QA 12-31). 비워 두면
  // 분이 바뀌어도 몸통이 그대로라 미리보기를 다시 묻지 않는다
  const sentTradeDate = pickedAt != null ? `${pickedAt}:00` : undefined;
  // 거래일은 날짜 고르기(Date Picker) · 시각은 시 칸 — 하나만 골라도 합친 값이 고른 거래일시다
  const dayPart = tradeDate.slice(0, 10);
  const timePart = tradeDate.slice(11, 16);
  // 칸에 보이는 표기 — 칸의 이름("날짜, …" · "시각, …")도 이 글을 그대로 잇는다
  const dateText = formatDateValue(parseDayKey(dayPart), new Date());
  const timeText = formatTimeValue({
    hour: Number(timePart.slice(0, 2)),
    minute: Number(timePart.slice(3, 5)),
  });
  const [description, setDescription] = useState("");
  // 결제 계좌 — 비우면 증권계좌 예수금에서. 예수금을 따로 관리하지 않으면 통장을 고른다.
  const [settlementAssetRowId, setSettlementAssetRowId] = useState<
    number | null
  >(null);
  // 달러 결제(2-C) — 원화 투자 자산만(서버 AST_038). 고른 통화가 있으면 외화 모드다
  const fxAllowed = !isForeignCurrency(asset.currency);
  const [fxCurrency, setFxCurrency] = useState<FxCashCurrency | null>(null);
  const fxMode = fxAllowed && fxCurrency != null;
  const fxLine = fxMode
    ? (asset.fxCash ?? []).find((l) => l.currency === fxCurrency)
    : undefined;
  const fxDigits = fxDecimalsOf(fxCurrency);
  // 금액 · 수수료 · 환율은 칸에 친 글 그대로 — 숫자로 바꾸지 않고 문자열로 보낸다(서버 BigDecimal)
  const [fxAmount, setFxAmount] = useState("");
  const [fxFee, setFxFee] = useState("");
  const [fxRate, setFxRate] = useState("");
  /** 결제 선택 값 — 원화 예수금 · 달러 예수금(통화) · 결제 계좌(rowId) */
  const settleValue = fxMode
    ? `__fx_${fxCurrency}__`
    : settlementAssetRowId != null
      ? String(settlementAssetRowId)
      : "__cash__";
  const chooseSettle = (v: string) => {
    const fx = /^__fx_(\w+)__$/.exec(v)?.[1] as FxCashCurrency | undefined;
    if (fx) {
      setFxCurrency(fx);
      // 결제 계좌와 같이 보내면 400(AST_044) — 달러를 고르면 계좌 선택을 걷는다
      setSettlementAssetRowId(null);
      // 적용 환율의 기본은 그 줄의 환율 — 이미 적어 둔 값은 덮지 않는다. 줄이 없으면 비워 둔다(직접 입력)
      if (!fxRate) {
        const line = (asset.fxCash ?? []).find((l) => l.currency === fx);
        setFxRate(fxRateInputText(line?.exchangeRate));
      }
      return;
    }
    setFxCurrency(null);
    setSettlementAssetRowId(v === "__cash__" ? null : Number(v));
  };
  const fxLabel = (code: string) =>
    t(FX_CASH_LABEL_KEY[code as FxCashCurrency] ?? "fxCash.sectionTitle");

  const isSell = type === "SELL";
  // 종목 식별자 — 연동은 토스 종목코드, 미연동은 항목명. 보유 목록은 편집할 때마다
  // 통째로 재생성돼서 rowId 로는 거래를 묶을 수 없다.
  const holdingKey =
    (holding.linked ? holding.tossSymbol : holding.holdingName) ?? "";
  // 티커가 아니라 종목명으로 보여 준다 — 편집 · 상세와 같은 고르기라 같은 이름이 선다(이름이 코드와 다르면 설명 맨 앞에 코드).
  const { name: holdingName, code: holdingCode } = holdingNameOf(
    holding,
    i18n.language,
  );

  const qty = qtyNumber(quantity) ?? 0;
  const amountNum = Number(amount.replace(/[^\d]/g, "")) || 0;
  const feeNum = Number(fee.replace(/[^\d]/g, "")) || 0;

  const heldQty = qtyNumber(holding.quantity) ?? 0;

  // 외화 칸 검사 — 금액 0 초과 · 수수료 0 이상(비우면 0) · 환율 0 초과, 소수는 통화 자릿수 · 환율 6자리까지
  const fxAmountNorm = normalizeSignedAmount(fxAmount);
  const fxAmountOk =
    decimalSign(fxAmountNorm) === 1 &&
    (decimalScale(fxAmountNorm) ?? 99) <= fxDigits;
  const fxFeeNorm = fxFee.trim() ? normalizeSignedAmount(fxFee) : null;
  const fxFeeOk =
    !fxFee.trim() ||
    (fxFeeNorm != null &&
      decimalSign(fxFeeNorm) !== -1 &&
      (decimalScale(fxFeeNorm) ?? 99) <= fxDigits);
  const fxRateNorm = normalizeSignedAmount(fxRate);
  const fxRateOk =
    decimalSign(fxRateNorm) === 1 &&
    (decimalScale(fxRateNorm) ?? 99) <= FX_RATE_DECIMALS;
  const amountOk = fxMode ? fxAmountOk && fxFeeOk && fxRateOk : amountNum > 0;

  // 저장할 때 그대로 보낼 값 — 미리보기도 같은 몸통을 쓴다.
  const payload: AssetTradeFormValues | null = useMemo(() => {
    if (!(holdingKey.length > 0 && qty > 0 && amountOk)) return null;
    if (fxMode && fxCurrency) {
      // 외화 결제 — 원화 amount · fee · 결제 계좌는 싣지 않는다(서버가 fxAmount × 환율로 정한다 · 같이 보내면 AST_044)
      return {
        assetRowId: asset.rowId,
        tradeType: type,
        holdingType: holding.holdingType ?? "STOCK",
        holdingKey,
        linked: holding.linked,
        quantity: sanitizeQty(quantity),
        tradeDate: sentTradeDate,
        description: description.trim() || undefined,
        settlementCurrency: fxCurrency,
        fxAmount: fxAmountNorm ?? undefined,
        fxFee: fxFeeNorm ?? undefined,
        fxRate: fxRateNorm ?? undefined,
      };
    }
    return {
      assetRowId: asset.rowId,
      tradeType: type,
      holdingType: holding.holdingType ?? "STOCK",
      holdingKey,
      linked: holding.linked,
      quantity: sanitizeQty(quantity),
      amount: amountNum,
      fee: feeNum,
      tradeDate: sentTradeDate,
      description: description.trim() || undefined,
      // 결제 계좌는 매수에만 — 매수에서 골라 두고 매도로 바꿔도 싣지 않는다(외화 받을 곳과 같이 오면 AST_044, 앱과 같은 규칙)
      ...(type === "BUY" ? { settlementAssetRowId } : {}),
    };
  }, [
    holdingKey,
    qty,
    amountOk,
    fxMode,
    fxCurrency,
    fxAmountNorm,
    fxFeeNorm,
    fxRateNorm,
    amountNum,
    feeNum,
    asset.rowId,
    type,
    holding.holdingType,
    holding.linked,
    quantity,
    sentTradeDate,
    description,
    settlementAssetRowId,
  ]);

  // 타이핑하는 중에는 묻지 않는다 — 손을 멈추면 그때 한 번 간다.
  const [settled, setSettled] = useState<AssetTradeFormValues | null>(null);
  useEffect(() => {
    const id = setTimeout(() => setSettled(payload), 350);
    return () => clearTimeout(id);
  }, [payload]);

  // 폼을 열 때 부르는 첫 미리보기 — 매매 하한(자산을 만든 시각, `earliestTradeAt`)만 묻는다. 거래일시를 비워 서버의 지금으로
  // 묻는다(지금은 하한보다 이를 수 없어 400 이 나지 않는다). 매수 · 매도의 하한은 같아 종류를 바꿔도 다시 묻지 않는다
  const floorQ = useTradePreview(
    holdingKey.length > 0
      ? {
          assetRowId: asset.rowId,
          tradeType: "BUY",
          holdingType: holding.holdingType ?? "STOCK",
          holdingKey,
          linked: holding.linked,
          quantity: "0",
        }
      : null,
    { silent: true },
  );
  // 실현손익·예수금 잔액은 서버가 계산한다 — 화면이 같은 규칙을 따로 들고 있으면 갈라진다.
  const previewQ = useTradePreview(settled, { silent: true });
  const preview = previewQ.data;
  // 매매 하한("yyyy-MM-ddTHH:mm") — 입력을 다 채운 미리보기가 실어 준 값이 먼저, 없으면 첫 미리보기 값. 없으면 제한 없음
  const floorKey = tradeFloorKey(
    preview?.earliestTradeAt ?? floorQ.data?.earliestTradeAt,
  );
  const floorDay = floorKey?.slice(0, 10) ?? null;
  // 하한보다 이른 시각(AST_046) · 지금보다 늦은 시각(AST_047, 기기 시계가 빠를 때) — 날짜 칸 오류 글은 화면이 직접 쓴다(서버 문구는 쓰지 않는다). 미리보기(지금 입력) · 저장(마지막 누름) 둘 다
  const previewDateError = tradeDateErrorText(previewQ.error, floorKey, t);
  const saveDateError = tradeDateErrorText(createMut.error, floorKey, t);
  const dateError = previewDateError ?? saveDateError;
  // 고른 거래일시를 넣는다 — 하한(자산을 만든 시각)보다 이르면 하한으로 올리고, 지금보다 늦으면 지금으로 내린다
  // (QA 12-30 1번 — 매매 일시는 지금까지만). 하한은 자산을 만든 시각이라 지금보다 늦을 수 없어 둘이 부딪히지 않는다.
  // 거래일시를 바꾸면 저장 때 받은 AST_046 · AST_047 은 낡은 글이다 — 걷어 내고 미리보기가 새 값으로 다시 판단한다
  const changeTradeDate = (next: string) => {
    if (saveDateError) createMut.reset();
    setPickedAt(capToTradeNow(liftToTradeFloor(next, floorKey)));
  };
  // 고르개를 연 동안은 칸을 멈춘다 — "완료" 면 고른 값이고, 닫기만 했으면 다시 지금을 따라간다
  const holdWhileOpen = (open: boolean) => setHeldAt(open ? tradeDate : null);
  const cashDelta = preview?.cashDelta ?? null;
  const cashAfter = preview?.cashAfter ?? null;
  const realizedPreview = isSell ? (preview?.realizedPl ?? null) : null;
  const fundingAmount = preview?.fundingAmount ?? 0;
  // 금액의 통화(I-13 L6) — 예수금 증감 · 거래 후 예수금은 투자 계좌 통화(cashCurrency), 결제 계좌에서 옮기는 금액은 그 계좌
  // 통화(fundingCurrency). 옛 서버(칸 없음)면 계좌 통화로 읽는다. 원화가 아니면 "약 …원" 을 함께 쓴다(그 계좌 환율, HALF_UP).
  const cashCurrency = preview?.cashCurrency ?? asset.currency;
  const settlementAsset =
    settlementAssetRowId != null
      ? settlementOptions.find((a) => a.rowId === settlementAssetRowId)
      : undefined;
  const fundingCurrency =
    preview?.fundingCurrency ?? settlementAsset?.currency ?? "KRW";
  // 금액 한 개 → 그 통화 글 + (외화면) "약 …원". 원화 환산은 그 계좌 환율 · HALF_UP
  const moneyParts = (
    n: number,
    code: string | null | undefined,
    rateOf: { currency?: string | null; exchangeRate?: number | null },
    signed = false,
  ) => {
    // 0 은 부호 없이(signed 여도 "+0" 이 아니다)
    const sign = signed ? plusOf(n) : n < 0 ? MINUS : "";
    if (!isForeignCurrency(code))
      return { main: sign + money(Math.abs(n)), approx: null };
    const krw = toKrw(Math.abs(n), {
      currency: code,
      exchangeRate: rateOf.exchangeRate,
    });
    return {
      // 외화 기호는 언어와 상관없이 부호 뒤에 온다(`−$5`) — 부호와 기호 사이 잇기는 그리는 자리(withJoiners)가 맡는다
      main: sign + formatAssetAmount(Math.abs(n), code!, dsLocale()),
      approx: t("fx.approxKrw", { amount: sign + money(krw) }),
    };
  };
  /** 줄 값 — 외화면 아래 작게 "약 …원"(상세 예수금 줄과 같은 모양) */
  const moneyNode = (parts: ReturnType<typeof moneyParts>) =>
    parts.approx == null ? (
      withJoiners(parts.main)
    ) : (
      <span className="flex flex-col items-end">
        <span>{withJoiners(parts.main)}</span>
        <span className="text-t3 font-medium text-fg-neutral-subtle">
          {withJoiners(parts.approx)}
        </span>
      </span>
    );
  /** 문장 안 — "$900.00(약 1,170,000원)" */
  const moneyInline = (parts: ReturnType<typeof moneyParts>) =>
    parts.approx == null ? parts.main : `${parts.main}(${parts.approx})`;

  // 예수금으로 살 때만 잔액을 본다 — 결제 계좌는 마이너스를 막지 않는다(서버도 같은 규칙).
  // 매도는 늘 예수금(원화 · 달러)으로 받는다 — 결제 계좌는 매수 전용이다
  const viaCash = (isSell || settlementAssetRowId == null) && !fxMode;
  // 달러 예수금 미리보기 — 거래 전 → 거래 후(외화), 서버가 정한 원화 거래대금 · 수수료
  const fxBefore = preview?.fxBefore ?? null;
  const fxAfter = preview?.fxAfter ?? null;
  const amountKrw = preview?.amountKrw ?? null;
  const feeKrw = preview?.feeKrw ?? null;
  const canSubmit =
    holdingKey.length > 0 &&
    qty > 0 &&
    amountOk &&
    (!isSell || qty <= heldQty) &&
    // 예수금이 모자라도 막지 않는다 — 기록용 앱이라 마이너스로 쌓이는 게 정상이다.
    true;

  const [tried, setTried] = useState(false);
  const qtyError =
    tried && qty <= 0
      ? t("trade.qtyRequired")
      : isSell && qty > heldQty
        ? t("trade.insufficientQty")
        : undefined;
  const amountError =
    tried && (fxMode ? !fxAmountOk : amountNum <= 0)
      ? t("trade.amountRequired")
      : undefined;
  const fxFeeError =
    tried && fxMode && !fxFeeOk ? t("trade.feeInvalid") : undefined;
  const fxRateError =
    tried && fxMode && !fxRateOk ? t("form.exchangeRateRequired") : undefined;
  // 결제 계좌 후보를 저장할 때 다시 받다 또 실패했다 — 요청은 보내지 않고 폼 Callout 으로 알린다(submit)
  const [refFailed, setRefFailed] = useState(false);
  // AST_046 · AST_047 은 맨 위 Callout 이 아니라 날짜 칸이 말한다 — 그 칸으로 스크롤
  const saveFailedShown = (createMut.isError && !saveDateError) || refFailed;
  const errorRef = useScrollToError<HTMLDivElement>(
    saveFailedShown,
    createMut.error ?? refFailed,
  );
  const dateErrorId = useId();
  const dateFieldId = useId();
  const timeFieldId = useId();
  const dateErrorRef = useScrollToError<HTMLDivElement>(
    saveDateError != null,
    createMut.error,
  );
  // 서버 글은 내지 않는다 — 고쳐 다시 할 수 있는 보유 수량 부족만 오류 코드(ASSET_012)로 가려 고정 글을 준다
  const sft = useSaveFailureText();
  const failCode = errorCodeOf(createMut.error);
  useSaveFailAfterLeave(t("trade.leftSaveFailed"), [createMut], (error) =>
    errorCodeOf(error) === "ASSET_012"
      ? t("trade.saveInsufficientQty")
      : (tradeDateErrorText(error, floorKey, t) ?? undefined),
  );
  const saveFailedText = sft(
    createMut.error,
    failCode === "ASSET_012"
      ? t("trade.saveInsufficientQty")
      : // 달러 결제 칸(환율 · 금액 자릿수 · 결제 충돌 · 지원 통화 · 원화 투자 아님) — 고쳐 다시 할 수 있다
        failCode === "AST_038" ||
          failCode === "AST_039" ||
          failCode === "AST_040" ||
          failCode === "AST_041" ||
          failCode === "AST_044"
        ? t("trade.saveFxFailed")
        : t("trade.saveFailed"),
  );
  // 이중 제출 가드 — 같은 프레임의 두 번째 누름은 렌더 전 클로저라 isPending 이 아직 false 다. 누르는 순간 켜고 끝나면(성공 · 실패) 끈다
  const savingRef = useRef(false);
  const submit = () => {
    setTried(true);
    if (!canSubmit || payload == null) return;
    if (savingRef.current) return;
    savingRef.current = true;
    createMut.reset();
    setRefFailed(false);
    // 고른 거래일시가 저장 직전에 지금을 넘으면 지금으로 바꿔 보낸다(QA 12-30 1번) — 고를 때 이미 지금으로 내리므로 기기 시계가
    // 뒤로 갔을 때만 생긴다. 칸도 같은 값으로 바꿔, 고른 거래일시와 저장되는 값이 같다
    const capped = pickedAt != null ? capToTradeNow(pickedAt) : null;
    const body =
      capped === pickedAt ? payload : { ...payload, tradeDate: `${capped}:00` };
    if (capped !== pickedAt) setPickedAt(capped);
    // 저장하는 동안 칸의 시각을 멈춘다 — 실패해 폼이 남으면 다시 지금을 따라간다
    setHeldAt(tradeDate);
    const send = () => {
      // 미리보기에 보낸 것과 같은 몸통을 보낸다(지금으로 내린 거래일시만 다르다) — 보여 준 값과 저장될 값이 다를 수 없다.
      createMut.mutate(body, {
        onSuccess: () => {
          onDone();
        },
        onError: () => setHeldAt(null),
        onSettled: () => {
          savingRef.current = false;
        },
      });
    };
    if (assetsQ.isError && !assetsQ.data) {
      void assetsQ.refetch().then((r) => {
        if (r.isError) {
          setRefFailed(true);
          setHeldAt(null);
          savingRef.current = false;
        } else send();
      });
      return;
    }
    send();
  };

  const critical = fxMode
    ? decimalSign(fxAfter) === -1
    : viaCash && (cashAfter ?? 0) < 0;
  const dirty =
    quantity !== "" ||
    amount !== "" ||
    fee !== "" ||
    fxAmount !== "" ||
    fxFee !== "" ||
    description !== "";
  const busy = createMut.isPending;
  return (
    <>
      <TradeStepState dirty={dirty} busy={busy} onChange={onStateChange} />
      <ResponsiveDialogBody>
        {saveFailedShown && (
          <div ref={errorRef}>
            <SaveFailCallout className="mb-x4">
              {createMut.isError
                ? saveFailedText
                : tc("query.referenceSaveFailed")}
            </SaveFailCallout>
          </div>
        )}
        <div className="flex flex-col gap-x4 pb-x2">
          {/* 매수 · 매도 — 2 ~ 4개 폼 값은 칩 하나 고르기(DESIGN.desk 칩) */}
          <ChipRadioGroup
            aria-label={t("trade.title")}
            value={type}
            onValueChange={(v) => v && setType(v as typeof type)}
          >
            <ChipRadio variant="outlineStrong" size="medium" value="BUY">
              {t("trade.buy")}
            </ChipRadio>
            <ChipRadio variant="outlineStrong" size="medium" value="SELL">
              {t("trade.sell")}
            </ChipRadio>
          </ChipRadioGroup>

          {/* 어떤 종목인지 — 여기서 고르는 게 아니라 이미 정해져서 들어온다. 종목 추가는 편집(검색)에서 한다. */}
          {/* 줄 여백(24)을 화면 여백 밖으로 — 양쪽으로 내고 폭도 48 넓힌다. 폭을 두면(100%) 왼쪽으로만 옮겨져 줄 끝 값이 칸 끝선보다 48 안쪽에 선다 */}
          <List
            aria-label={t("trade.holding")}
            className="w-[calc(100%+2*var(--spacing-global-gutter))] -mx-global-gutter"
          >
            <ListItem
              title={holdingName}
              detail={`${holdingCode ? `${holdingCode}${META_SEPARATOR}` : ""}${t(
                "trade.heldSummary",
                {
                  // ko "보유 1" 은 수만, en "Holding 1 share" 는 단위까지(qtyUnit — holdingQtyText 의 수에 맞춘 단위)
                  qty: formatQty(
                    holding.quantity,
                    holding.holdingType ?? "STOCK",
                  ),
                  qtyUnit: holdingQtyText(
                    t,
                    holding.quantity,
                    holding.holdingType ?? "STOCK",
                  ),
                  avg: holding.avgPrice
                    ? money(Math.round(Number(holding.avgPrice)))
                    : "—",
                },
              )}`}
            />
          </List>

          <Field
            label={t("trade.quantity")}
            invalid={qtyError != null}
            errorMessage={qtyError}
          >
            <Input
              // 쓰는 동안 쉼표(input.md 「숫자 · 금액」) — 상태 · 저장은 쉼표 없는 글
              value={groupDecimalInput(quantity)}
              onChange={(e) => {
                const next = sanitizeQty(e.target.value);
                keepDecimalCaret(e.target, next);
                setQuantity(next);
              }}
              inputMode="decimal"
              placeholder="0"
            />
          </Field>

          {/* 결제 계좌 · 받을 곳은 뒤 금액 칸의 단위(원 · 달러)를 정하므로 금액 칸들 앞, 수량 바로 뒤에 둔다(앱과 같은 순서) */}
          {/* 매도 대금을 받을 곳 — 원화 투자 자산만 원화 예수금 · 달러 예수금 중에서 고른다(그 밖은 늘 예수금).
              통장으로 자동 이체되지는 않는다 — 사용자가 이체로 관리한다. */}
          {isSell && fxAllowed && (
            <Field
              label={t("trade.receiveTo")}
              description={
                fxMode
                  ? t("trade.receiveFxHelp", {
                      name: lowerFirst(fxLabel(fxCurrency ?? "USD")),
                    })
                  : t("trade.receiveCashHelp")
              }
            >
              <Select
                value={fxMode ? settleValue : "__cash__"}
                onValueChange={chooseSettle}
              >
                <SelectGroup>
                  {/* 매수 시트의 결제 칸과 같은 대상(이 계좌의 원화 예수금)이라 같은 이름이다(앱과 같다) */}
                  <SelectItem
                    value="__cash__"
                    label={t("trade.settlementCash")}
                  />
                  {FX_CASH_CURRENCIES.map((c) => (
                    <SelectItem
                      key={c}
                      value={`__fx_${c}__`}
                      label={fxLabel(c)}
                    />
                  ))}
                </SelectGroup>
              </Select>
            </Field>
          )}

          {/* 결제 계좌는 매수에만. 매도 대금은 예수금에 남기고 사용자가 이체로 관리한다 — 팔았다고 통장으로 자동 이체되지는 않는다. */}
          {!isSell && (
            <Field
              label={t("trade.settlement")}
              description={
                fxMode
                  ? t("trade.settlementFxHelp", {
                      name: lowerFirst(fxLabel(fxCurrency ?? "USD")),
                    })
                  : viaCash
                    ? t("trade.settlementCashHelp")
                    : t("trade.settlementAccountHelp")
              }
            >
              <Select value={settleValue} onValueChange={chooseSettle}>
                <SelectGroup>
                  <SelectItem
                    value="__cash__"
                    label={t("trade.settlementCash")}
                  />
                  {/* 달러 예수금 — 원화 투자 자산에서만(같은 계좌의 외화 예수금 줄) */}
                  {fxAllowed &&
                    FX_CASH_CURRENCIES.map((c) => (
                      <SelectItem
                        key={c}
                        value={`__fx_${c}__`}
                        label={fxLabel(c)}
                      />
                    ))}
                </SelectGroup>
                <SelectGroup>
                  {settlementOptions.map((a) => (
                    <SelectItem
                      key={a.rowId}
                      value={String(a.rowId)}
                      label={
                        a.institution
                          ? joinMeta([a.institution, a.assetName])
                          : a.assetName
                      }
                    />
                  ))}
                </SelectGroup>
              </Select>
            </Field>
          )}

          {fxMode && fxCurrency ? (
            <>
              {/* 달러 결제 — 금액 · 수수료는 달러(센트까지). 원화는 서버가 적용 환율로 정한다 */}
              <Field
                label={t("trade.amountFx", {
                  unit: currencyUnit(fxCurrency),
                })}
                description={t("trade.amountHelp")}
                invalid={amountError != null}
                errorMessage={amountError}
              >
                <Input
                  inputMode="decimal"
                  autoComplete="off"
                  value={groupDecimalInput(fxAmount)}
                  placeholder="0"
                  suffix={currencyUnit(fxCurrency)}
                  onChange={(e) => {
                    const next = sanitizeAmountText(e.target.value, fxDigits);
                    keepDecimalCaret(e.target, next);
                    setFxAmount(next);
                  }}
                />
              </Field>
              <Field
                label={t("trade.feeFx", { unit: currencyUnit(fxCurrency) })}
                indicator={t("editDialog.optional")}
                invalid={fxFeeError != null}
                errorMessage={fxFeeError}
              >
                <Input
                  inputMode="decimal"
                  autoComplete="off"
                  value={groupDecimalInput(fxFee)}
                  placeholder="0"
                  suffix={currencyUnit(fxCurrency)}
                  onChange={(e) => {
                    const next = sanitizeAmountText(e.target.value, fxDigits);
                    keepDecimalCaret(e.target, next);
                    setFxFee(next);
                  }}
                />
              </Field>
              <Field
                label={t("form.exchangeRate")}
                description={
                  fxLine
                    ? t("trade.fxRateHelp", { code: fxCurrency })
                    : t("trade.fxRateHelpNoLine", { code: fxCurrency })
                }
                invalid={fxRateError != null}
                errorMessage={fxRateError}
              >
                <Input
                  inputMode="decimal"
                  autoComplete="off"
                  value={groupDecimalInput(fxRate)}
                  placeholder={t("form.exchangeRatePlaceholder", {
                    code: fxCurrency,
                  })}
                  onChange={(e) => {
                    const next = sanitizeAmountText(
                      e.target.value,
                      FX_RATE_DECIMALS,
                    );
                    keepDecimalCaret(e.target, next);
                    setFxRate(next);
                  }}
                />
              </Field>
            </>
          ) : (
            <>
              <Field
                label={t("trade.amount")}
                description={t("trade.amountHelp")}
                invalid={amountError != null}
                errorMessage={amountError}
              >
                <AmountInput value={amount} onValueChange={setAmount} />
              </Field>

              <Field
                label={t("trade.fee")}
                indicator={t("editDialog.optional")}
              >
                <AmountInput value={fee} onValueChange={setFee} />
              </Field>
            </>
          )}

          {/* 거래일 · 시각 — 날짜 칸 옆에 시각 칸(time-picker.md "날짜와 함께"). 한 줄에 안 들어가면 시각 칸이 다음 줄로.
              라벨("거래 일시")은 짝에 하나 — 두 칸을 감싼 group 의 이름이고, 칸의 이름은 "날짜, …" · "시각, …"(접근성 "날짜 칸 ·
              시각 칸 짝" #336). 고르는 자리는 1280 미만 시트 · 이상 팝오버.
              오류 글(AST_046 · AST_047)은 짝 아래 한 줄 — 날짜 칸 안에 두면 짝의 아래 맞춤 때문에 시각 칸이 같이 내려간다 */}
          <div ref={dateErrorRef} className="flex flex-col gap-x2">
            <Field label={t("trade.date")} invalid={dateError != null}>
              <DateTimePairGroup
                data-slot="trade-date-pair"
                className="flex flex-wrap items-end gap-x2"
              >
                <DayPickSurface
                  title={t("trade.date")}
                  value={dayPart}
                  // 자산을 만든 날보다 이른 날은 막는다(그날은 된다 — 시각은 하한으로 올린다)
                  min={floorDay ? parseDayKey(floorDay) : undefined}
                  // 내일 이후는 막는다 — 매매는 일어난 일만 적는다(QA 12-25 결정 6 · 12-30 1번, 서버도 지금 뒤를 거절)
                  max={parseDayKey(todayLocalKey())}
                  // 하한 날을 골랐는데 시각이 하한보다 이르면 하한 시각으로 올린다 — 같은 시각은 된다.
                  // 오늘을 골랐는데 시각이 지금보다 늦으면 지금으로 내린다
                  onConfirm={(day) => changeTradeDate(`${day}T${timePart}`)}
                  onOpenChange={holdWhileOpen}
                  trigger={({ open, onClick }) => (
                    <InputButton
                      {...pairFieldName(
                        dateFieldId,
                        t("trade.dateFieldName"),
                        dateText,
                      )}
                      rootClassName="min-w-max flex-1"
                      value={dateText}
                      suffixIcon={<CalendarDays />}
                      aria-haspopup="dialog"
                      aria-expanded={open}
                      aria-describedby={dateError ? dateErrorId : undefined}
                      onClick={onClick}
                    />
                  )}
                />
                <TimePickSurface
                  title={t("trade.time")}
                  value={timePart}
                  // 하한 날에 하한보다 이른 시각을 고르면 하한 시각으로 올리고, 오늘 지금보다 늦은 시각을 고르면 지금으로 내린다
                  // (휠에는 상 · 하한이 없다 — "완료" 때 맞춘다)
                  onConfirm={(hhmm) => changeTradeDate(`${dayPart}T${hhmm}`)}
                  onOpenChange={holdWhileOpen}
                  trigger={({ open, onClick }) => (
                    <InputButton
                      {...pairFieldName(
                        timeFieldId,
                        t("trade.timeFieldName"),
                        timeText,
                      )}
                      rootClassName="w-max min-w-[144px] shrink-0"
                      value={timeText}
                      suffixIcon={<Clock />}
                      aria-haspopup="dialog"
                      aria-expanded={open}
                      aria-describedby={dateError ? dateErrorId : undefined}
                      onClick={onClick}
                    />
                  )}
                />
              </DateTimePairGroup>
            </Field>
            {dateError != null && (
              // Field 꼬리의 오류 글과 같은 모양 — 보이는 글은 설명으로 읽히고, 바뀔 때는 polite 자리가 한 번 읽는다
              <div
                data-slot="trade-date-error"
                className="flex items-start gap-x2 px-x0_5 font-sans"
              >
                <p
                  id={dateErrorId}
                  aria-hidden
                  className="m-0 flex min-w-0 text-t4 text-fg-critical"
                >
                  <CircleAlert
                    aria-hidden
                    className="mr-x1_5 mt-[calc((var(--text-t4--line-height)_-_16px)/2)] size-[16px] shrink-0"
                  />
                  <span className="min-w-0">{dateError}</span>
                </p>
              </div>
            )}
            <span className="sr-only" aria-live="polite">
              {dateError}
            </span>
          </div>

          <Field label={t("trade.memo")} indicator={t("editDialog.optional")}>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("trade.memoPlaceholder")}
              maxLength={200}
            />
          </Field>

          {/* 예수금이 어떻게 되는지 먼저 보여 준다 — 저장하고 나서 놀라지 않게. 키-값 줄 */}
          {/* 하한보다 이른 시각(AST_046) · 지금보다 늦은 시각(AST_047)은 미리보기 실패가 아니라 날짜 칸 오류다 — 다시 시도 띠를 세우지 않는다 */}
          {loadFailed(previewQ) && !previewDateError ? (
            <BandFailure
              title={tc("query.failedNamed", {
                name: t("trade.previewName"),
              })}
              query={previewQ}
              titleId={null}
            />
          ) : (
            <List
              aria-label={t("trade.preview")}
              // 위 종목 줄과 같다 — 값 오른끝 = 입력칸 오른끝(QA 12-25 W2 F1)
              className="w-[calc(100%+2*var(--spacing-global-gutter))] -mx-global-gutter"
            >
              {fxMode && fxCurrency ? (
                <>
                  {/* 달러 예수금 — 거래 전 → 거래 후(원화 예수금은 그대로다) */}
                  <ListItem
                    title={t("trade.fxAfter", { name: fxLabel(fxCurrency) })}
                    suffix={
                      <span
                        className={`text-end font-bold tabular-nums ${critical ? "text-fg-critical" : "text-fg-neutral"}`}
                      >
                        {fxBefore == null || fxAfter == null
                          ? "—"
                          : withCommaBreaks(
                              `${formatFxAmount(fxBefore, fxCurrency)} → ${formatFxAmount(fxAfter, fxCurrency)}`,
                            )}
                      </span>
                    }
                  />
                  {/* 원화 환산 — 서버가 적용 환율로 1회 반올림한 거래대금(+ 수수료) */}
                  <ListItem
                    title={t("trade.krwConverted")}
                    suffix={
                      <span className="text-end font-bold tabular-nums text-fg-neutral">
                        {amountKrw == null ? (
                          "—"
                        ) : (
                          <span className="flex flex-col items-end">
                            <span>{withCommaBreaks(money(amountKrw))}</span>
                            {feeKrw != null && feeKrw > 0 && (
                              <span className="text-t3 font-medium text-fg-neutral-subtle">
                                {t("trade.feeKrwInline", {
                                  amount: money(feeKrw),
                                })}
                              </span>
                            )}
                          </span>
                        )}
                      </span>
                    }
                  />
                </>
              ) : (
                <ListItem
                  title={
                    viaCash ? t("trade.cashAfter") : t("trade.settlementDelta")
                  }
                  suffix={
                    <span
                      className={`text-end font-bold tabular-nums ${critical ? "text-fg-critical" : "text-fg-neutral"}`}
                    >
                      {/* 서버가 아직 답하기 전에는 자리만 잡아 둔다 — 틀린 값을 잠깐 보여 주느니 낫다. */}
                      {cashAfter == null || cashDelta == null
                        ? "—"
                        : viaCash
                          ? moneyNode(
                              moneyParts(cashAfter, cashCurrency, asset),
                            )
                          : // 결제 계좌에서 나가는 금액 = 충당액(결제 계좌 통화, I-13 L6). 예수금이 넉넉하면 0
                            moneyNode(
                              moneyParts(
                                -fundingAmount,
                                fundingCurrency,
                                settlementAsset ?? {
                                  currency: fundingCurrency,
                                },
                              ),
                            )}
                    </span>
                  }
                />
              )}
              {realizedPreview != null && (
                <ListItem
                  title={t("trade.realizedPreview")}
                  suffix={
                    <span className="text-end font-bold tabular-nums text-fg-neutral">
                      {withCommaBreaks(
                        `${plusOf(realizedPreview)}${money(Math.abs(realizedPreview))}`,
                      )}
                    </span>
                  }
                />
              )}
            </List>
          )}
          {/* 예수금이 모자라면 결제 계좌에서 그만큼 끌어온다 — 이체가 한 건 생긴다는 걸 미리 알린다. */}
          {fundingAmount > 0 && (
            <p className="m-0 text-t3 text-fg-neutral-subtle">
              {t("trade.fundingNotice", {
                amount: moneyInline(
                  moneyParts(
                    fundingAmount,
                    fundingCurrency,
                    settlementAsset ?? { currency: fundingCurrency },
                  ),
                ),
              })}
            </p>
          )}
          {/* 달러 예수금 줄이 아직 없다 — 저장하면 새로 생긴다(마이너스로 시작할 수도 있다) */}
          {fxMode && fxCurrency && preview?.fxLineCreated === true && (
            <p className="m-0 text-t3 text-fg-neutral-subtle">
              {t("trade.fxLineCreated", {
                name: lowerFirst(fxLabel(fxCurrency)),
              })}
            </p>
          )}
          {!isSell && critical && (
            <p className="m-0 text-t3 text-fg-critical">
              {fxMode && fxCurrency
                ? t("trade.insufficientFx", { name: fxLabel(fxCurrency) })
                : t("trade.insufficientCash")}
            </p>
          )}
        </div>
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        <div
          className={
            wide ? "ml-auto flex items-center gap-x2" : "flex min-w-0 flex-1"
          }
        >
          {/* 1280 이상 [취소] — ← 와 같다(보유 상세로 한 단계 뒤). 시트에는 그리지 않는다(위 ← · 닫기가 맡는다) */}
          {wide && (
            <Button variant="neutralWeak" size="small" onClick={onBack}>
              {tc("cancel")}
            </Button>
          )}
          <Button
            size={wide ? "small" : "large"}
            className={wide ? undefined : "flex-1"}
            loading={busy}
            onClick={submit}
          >
            {isSell ? t("trade.actionSell") : t("trade.actionBuy")}
          </Button>
        </div>
      </ResponsiveDialogFooter>
    </>
  );
}

/** 쓴 값 · 저장 중을 표면 주인(보유 상세)에게 알린다 — 닫기 원 · 바깥 · 끌기가 그 값으로 묻고 막는다 */
function TradeStepState({
  dirty,
  busy,
  onChange,
}: {
  dirty: boolean;
  busy: boolean;
  onChange: (state: { dirty: boolean; busy: boolean }) => void;
}) {
  useEffect(() => {
    onChange({ dirty, busy });
  }, [dirty, busy, onChange]);
  return null;
}
