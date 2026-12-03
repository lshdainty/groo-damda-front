import type { AssetHolding } from "../model/types";

/** 종목 이름을 고를 재료 — 보유 응답(`nameKr` · `nameEn` · `holdingName` · 심볼)이나 종목 마스터 한 건. */
export interface HoldingNameSource {
  /** 종목 마스터 한글 이름 */
  nameKr?: string | null;
  /** 종목 마스터 영문 이름 */
  nameEn?: string | null;
  /** 사용자가 적은 이름(미연동) */
  holdingName?: string | null;
  /** 종목 코드(연동 종목의 토스 심볼) */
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
 * ko: nameKr → nameEn → holdingName → 심볼 · 그 밖(en): nameEn → nameKr → holdingName → 심볼.
 * 서버가 보유 응답에 마스터 이름을 실어 주므로 종목마다 /stocks?q= 를 따로 부르지 않는다.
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
    (ko ? (kr ?? en) : (en ?? kr)) ?? clean(src.holdingName) ?? symbol ?? "";
  return { name, code: symbol != null && symbol !== name ? symbol : null };
}

/** 보유 한 줄의 이름 — 심볼은 연동 종목만 코드로 본다(미연동의 tossSymbol 은 없다). */
export function holdingNameOf(
  h: Pick<
    AssetHolding,
    "nameKr" | "nameEn" | "holdingName" | "tossSymbol" | "linked"
  >,
  language: string,
): HoldingNameLabel {
  return pickHoldingName(
    {
      nameKr: h.nameKr,
      nameEn: h.nameEn,
      holdingName: h.holdingName,
      symbol: h.linked ? h.tossSymbol : null,
    },
    language,
  );
}
