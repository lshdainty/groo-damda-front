import type { AssetHolding } from "../model/types";

/** 종목 이름을 고를 재료 — 보유 · 매매 응답(별칭 · `nameKr` · `nameEn` · `holdingName` · 심볼)이나 종목 마스터 한 건. */
export interface HoldingNameSource {
  /** 사용자가 붙인 별칭 — 있으면 무엇보다 먼저다(2026-12-03 결정 D) */
  holdingAlias?: string | null;
  /** 종목 마스터 한글 이름 */
  nameKr?: string | null;
  /** 종목 마스터 영문 이름 */
  nameEn?: string | null;
  /** 사용자가 적은 이름(미연동) */
  holdingName?: string | null;
  /** 종목 코드 — 연동이든 수동이든 종목 검색으로 고른 줄이면 있다 */
  symbol?: string | null;
}

export interface HoldingNameLabel {
  /** 보일 이름 — 고를 게 하나도 없으면 빈 글 */
  name: string;
  /** 이름과 다른 종목 코드 — 보조 줄에 둔다. 이름이 곧 코드면 null */
  code: string | null;
}

const clean = (v: string | null | undefined): string | null => {
  const s = (v ?? "").trim();
  return s.length > 0 ? s : null;
};

/**
 * 종목 이름 고르기 — 화면의 언어를 따른다.
 *
 * 별칭 → (ko: nameKr → nameEn · 그 밖(en): nameEn → nameKr) → holdingName → 심볼(2026-12-03 사용자 결정 D).
 * 서버가 보유 · 매매 응답에 마스터 이름을 실어 주므로 종목마다 /stocks?q= 를 따로 부르지 않는다.
 */
export function pickHoldingName(
  src: HoldingNameSource,
  language: string,
): HoldingNameLabel {
  const ko = language.toLowerCase().startsWith("ko");
  const kr = clean(src.nameKr);
  const en = clean(src.nameEn);
  const symbol = clean(src.symbol);
  const name =
    clean(src.holdingAlias) ??
    (ko ? (kr ?? en) : (en ?? kr)) ??
    clean(src.holdingName) ??
    symbol ??
    "";
  return { name, code: symbol != null && symbol !== name ? symbol : null };
}

/**
 * 보유 한 줄의 이름 — 코드가 있으면 코드로 본다. 연동 여부(`linked` = 실시간 시세로 평가하나)와 상관없다:
 * 종목 검색으로 고른 수동 줄도 코드를 가진다(2026-12-03 결정 D).
 */
export function holdingNameOf(
  h: Pick<
    AssetHolding,
    "holdingAlias" | "nameKr" | "nameEn" | "holdingName" | "tossSymbol"
  >,
  language: string,
): HoldingNameLabel {
  return pickHoldingName(
    {
      holdingAlias: h.holdingAlias,
      nameKr: h.nameKr,
      nameEn: h.nameEn,
      holdingName: h.holdingName,
      symbol: h.tossSymbol,
    },
    language,
  );
}
