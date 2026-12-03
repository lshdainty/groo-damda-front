import { useTranslation } from "react-i18next";
import {
  HOLDING_UNIT_KEY,
  formatQty,
  pickHoldingName,
  type AssetTrade,
} from "@/entities/asset";

/**
 * 거래 기록 한 건의 표시 이름 · 수량 — 이름은 종목 이름 고르기(`pickHoldingName`)를 거친다.
 * 연동 거래는 서버가 실어 준 마스터 이름(nameKr · nameEn, 다 판 종목 포함)을 언어에 맞춰 고르고, 없으면 종목 코드.
 * 미연동은 항목명이 곧 이름이다. 수량은 "{수량}주"(소수 끝 0 제거) — 서버 수량은 DECIMAL(28,8) 문자열("30.00000000")이라 그대로 쓰지 않는다.
 */
export function useTradeLabel(trade: AssetTrade): {
  name: string;
  qty: string;
} {
  const { t, i18n } = useTranslation("asset");
  const type = trade.holdingType ?? "STOCK";
  const { name } = pickHoldingName(
    {
      nameKr: trade.nameKr,
      nameEn: trade.nameEn,
      holdingName: trade.linked ? null : trade.holdingKey,
      symbol: trade.linked ? trade.holdingKey : null,
    },
    i18n.language,
  );
  return {
    name,
    qty: `${formatQty(trade.quantity, type)}${t(HOLDING_UNIT_KEY[type])}`,
  };
}
