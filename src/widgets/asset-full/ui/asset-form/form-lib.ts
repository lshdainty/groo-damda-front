import {
  BANK_ENTRIES_BY_CATEGORY,
  INVEST_CATEGORIES,
  type BankCategory,
  type BankEntry,
} from "@/shared/lib/groo/bank-colors";
import type { CardCatalogSummary } from "@/entities/card";
import { type Asset, type HoldingType } from "@/entities/asset";

export const INVEST_CATEGORY_SET = new Set<BankCategory>(INVEST_CATEGORIES);

/** 기관 분류 라벨 키 — 카테고리 자체는 한국 금융권 분류라 한글이 원문이지만,
 *  화면 라벨은 로케일을 따른다(영어 사용자에게 '시중은행' 이 그대로 나오면 안 된다). */
export const CATEGORY_LABEL_KEY: Record<BankCategory, string> = {
  시중은행: "editDialog.category.commercialBank",
  인터넷은행: "editDialog.category.internetBank",
  지방은행: "editDialog.category.localBank",
  특수은행: "editDialog.category.specialBank",
  저축기관: "editDialog.category.savingsInstitution",
  외국계: "editDialog.category.foreignBank",
  기타: "editDialog.category.other",
  증권사: "editDialog.category.brokerage",
  상품거래소: "editDialog.category.commodityExchange",
  가상자산: "editDialog.category.cryptoExchange",
};

export type { AssetGroup } from "../../lib/asset-kind";

// 투자 보유 편집 행 — 로컬 편집용(react key + 검색 시 확보한 표시명 보관).
export type EditHolding = {
  key: string;
  rowId?: number;
  holdingType: HoldingType;
  linked: boolean;
  /** 종목 검색이 준 시장코드 — 저장 때 그대로 돌려보낸다(같은 티커가 여러 시장에 걸린다) */
  marketCode?: string;
  /** 종목코드 — 연동 줄, 그리고 종목 검색으로 고른 수동 줄(STOCK, 2026-12-03 결정 D) */
  tossSymbol?: string;
  /** 소수 허용(코인 0.05·금 3.75g). 입력 중 상태를 보존하려 문자열로 다룬다 */
  quantity?: string;
  /** 수동 줄의 이름 — 매매 짝 키다. 별칭 칸이 서는 줄(`aliasEditable`)은 고치지 않는다 */
  holdingName?: string;
  /** 사용자 별칭 — 칸에 친 글 그대로. 저장 때 다듬고, 처음 값(`holdingAliasInit`)과 같으면 키째 뺀다(Patch 유지) */
  holdingAlias?: string;
  /** 서버가 준 별칭(열 때 값) — 바뀌었는지 · 별칭 칸을 세울지 본다. 새 줄은 없다 */
  holdingAliasInit?: string;
  holdingValue?: number;
  /** 총 매수원가 — 실현손익의 기준. 안 적으면 서버가 기존 값을 잇는다. */
  totalCost?: number;
  /** 종목 마스터 한글 · 영문 이름 — 저장된 보유는 서버 응답에서, 검색 추가분은 검색 결과에서(표시용 — payload 미포함) */
  nameKr?: string;
  nameEn?: string;
};

/**
 * 외화 예수금 편집 줄(2-C) — 금액 · 환율은 칸에 친 글 그대로 든다(숫자로 바꾸지 않는다). 저장할 때 `normalizeSignedAmount` 로 다듬는다.
 * 보유 줄(EditHolding)과 따로 둔다 — 서버도 `fxCash` 키로 따로 받고, `holdings` 안에 넣으면 400(AST_043)이다.
 */
export type EditFxCash = {
  key: string;
  rowId?: number;
  currency: string;
  /** 외화 금액 — 음수 허용, 통화 자릿수까지 */
  amount: string;
  /** 통화 1단위당 원화 */
  exchangeRate: string;
};

/** 별칭 상한 — 서버 컬럼 100자(넘으면 400) */
export const HOLDING_ALIAS_MAX = 100;

/**
 * 수동 줄의 이름 칸이 별칭을 고치나(2026-12-03 결정 D) — 종목 검색으로 고른 줄(코드 있음)이거나 이미 별칭이 붙은 줄.
 * 그 밖(코드 없는 직접 입력 · 금 · 코인)은 지금처럼 holdingName 을 고친다 — 별칭 칸을 두면 두 이름이 생긴다.
 */
export const aliasEditable = (h: EditHolding): boolean =>
  !h.linked && (!!h.tossSymbol || !!h.holdingAliasInit);

/**
 * 저장 본문의 별칭 키 — Patch(키 없음 = 유지 · `""` = 해제 · 값 = 설정). 별칭 칸이 선 줄에서 처음 값과 달라졌을 때만 싣는다
 * — 안 고친 줄 · 연동 줄은 키째 빼서 서버(또는 앱)가 붙인 별칭을 지우지 않는다.
 */
export function holdingAliasPayload(
  h: EditHolding,
): { holdingAlias: string } | Record<string, never> {
  if (!aliasEditable(h)) return {};
  const next = (h.holdingAlias ?? "").trim();
  return next === (h.holdingAliasInit ?? "").trim()
    ? {}
    : { holdingAlias: next };
}

let editHoldingSeq = 0;
export const nextHoldingKey = () => `eh-${++editHoldingSeq}`;

/** 계좌 별칭 상한 — 목록 행·홈 카드 한 줄에 들어가는 길이(QA #16, 서버 컬럼은 100). */
export const ASSET_NAME_MAX = 30;

/**
 * 1400.000000 을 1400 으로 — 서버가 소수 6자리로 주는 환율을 그대로 채워 두면
 * 편집 폼이 지저분하고, 사용자가 고치려고 통째로 지웠다 다시 적게 된다.
 * 앱 `trimExchangeRate` 와 같은 규칙이다(desk-app #330).
 */
export const trimRate = (rate: number): string => {
  const s = rate.toFixed(6);
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
};

export const INVEST_BRANDS: BankEntry[] = INVEST_CATEGORIES.flatMap(
  (cat) => BANK_ENTRIES_BY_CATEGORY[cat] ?? [],
);

/** 자산에 붙어 있는 카드 카탈로그 → 선택 상태로 쓸 요약. 카드 편집이 아니면 없음. */
export function cardSummaryOf(
  item: Asset | null | undefined,
  editingGroup: "account" | "card" | "invest",
): CardCatalogSummary | null {
  if (!item || editingGroup !== "card" || !item.cardCatalog) return null;
  return {
    rowId: item.cardCatalog.rowId,
    externalCardId: 0,
    cardName: item.cardCatalog.cardName,
    cardType: item.assetType === "CHECK_CARD" ? "CHECK" : "CREDIT",
    benefitType: "POINT",
    isDiscontinued: "N",
    onlyOnline: "N",
    launchDate: null,
    imgUrl: item.cardCatalog.imgUrl,
    detailUrl: null,
    annualFee: null, // 자산에서 만든 임시 요약 — 연회비를 모르는 상태다
    performance: { requiredAmount: 0, requiredText: null, isRequired: "N" },
    company: item.cardCatalog.companyName
      ? {
          rowId: 0,
          name: item.cardCatalog.companyName,
          nameEng: "",
          logoUrl: item.cardCatalog.companyLogoUrl,
        }
      : null,
  };
}
