import { useTranslation } from "react-i18next";
import {
  HOLDING_UNIT_KEY,
  formatQty,
  pickHoldingName,
  type AssetTrade,
} from "@/entities/asset";

/**
 * 거래 기록 한 건의 표시 이름 · 코드 · 수량 — 이름은 종목 이름 고르기(`pickHoldingName`)를 거친다.
 * 별칭 → 서버가 실어 준 마스터 이름(nameKr · nameEn, 다 판 종목 포함)을 언어에 맞춰 → 수동은 항목명(holdingKey) → 종목 코드.
 * 코드는 연동이면 holdingKey, 수동이면 서버가 보유에서 읽어 준 `tossSymbol`(종목 검색으로 고른 줄) — 이름과 다르면 보조 줄에 선다(1-A).
 * 수량은 "{수량}주"(소수 끝 0 제거) — 서버 수량은 DECIMAL(28,8) 문자열("30.00000000")이라 그대로 쓰지 않는다.
 */
export function useTradeLabel(trade: AssetTrade): {
  name: string;
  /** 이름과 다른 종목 코드 — 없으면 null */
  code: string | null;
  qty: string;
} {
  const { t, i18n } = useTranslation("asset");
  const type = trade.holdingType ?? "STOCK";
  const { name, code } = pickHoldingName(
    {
      holdingAlias: trade.holdingAlias,
      nameKr: trade.nameKr,
      nameEn: trade.nameEn,
      holdingName: trade.linked ? null : trade.holdingKey,
      symbol: trade.tossSymbol ?? (trade.linked ? trade.holdingKey : null),
    },
    i18n.language,
  );
  return {
    name,
    code,
    qty: `${formatQty(trade.quantity, type)}${t(HOLDING_UNIT_KEY[type])}`,
  };
}
