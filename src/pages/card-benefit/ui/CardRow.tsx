import { useTranslation } from "react-i18next";
import { Badge } from "@/shared/ds/badge";
import { CardArt } from "@/shared/ds/image-frame";
import { ListButtonItem } from "@/shared/ds/list";
import { TagGroup, TagGroupItem } from "@/shared/ds/tag-group";
import { withCommaBreaks } from "@/shared/ds/i18n";
import { decodeHtml } from "@/shared/lib";
import type { CardCatalogSummary } from "@/entities/card";
import {
  annualFeeRowText,
  cardMetaParts,
  performanceRowText,
} from "../model/card-format";

/**
 * 금액 줄(연회비 · 실적) — ds Tag Group(줄바꿈). 구분 " · " 는 Tag Group 의 것이다 — 앞 항목에 붙어 줄 끝에 남고(groo-design #325 · #326),
 * 흐린 fg-disabled · 읽는 글 ", " 를 지닌다(tag-group.md "구분은 " · " 글자입니다" · "끊어 읽게 합니다").
 * 금액이 든 항목은 항목째 다음 줄로 넘긴다(DESIGN 03-D). 연회비는 줄 첫머리에서 시작해 넘길 일이 없으니 글 그대로 둔다 — 원자 상자로
 * 싸면 상자가 줄 폭을 다 채울 때 뒤 구분이 다음 줄 맨 앞으로 밀린다. 실적은 끝 항목이라 원자 상자(inline-block · 칸 폭까지)로 싸 통째로
 * 넘긴다. 항목 하나가 줄보다 길 때만 그 안에서 띄어쓰기 → 쉼표 뒤(ds withCommaBreaks 의 끊을 자리) 차례로 끊는다.
 */
function AmountLine({ fee, perf }: { fee: string; perf: string }) {
  return (
    <TagGroup size="t3">
      <TagGroupItem>{withCommaBreaks(fee)}</TagGroupItem>
      <TagGroupItem>
        <span className="inline-block max-w-full">{withCommaBreaks(perf)}</span>
      </TagGroupItem>
    </TagGroup>
  );
}

/**
 * 카드 줄 (I-20 E 32) — ds List 누르는 줄 + 앞 카드 그림 56, 위 맞춤. 제목은 카드 이름(줄바꿈, 말줄임 없음),
 * 설명 두 줄은 Tag Group t3 로 줄마다 한 줄 말줄임: "{카드사} · {신용|체크} · {혜택 유형}" / "{연회비} · {실적}".
 * 단종은 흐리지 않고 뒤 Badge `weak` `neutral` "단종". 줄을 누르면 시트(1280 미만) 또는 오른쪽 패널(1280 이상)이 바뀐다 — 화살표 없음.
 * 고른 줄(`picked`)은 `bg-neutral-weak-pressed` + `aria-current` (패널이 보여 주는 카드).
 */
export function CardRow({
  card,
  picked = false,
  onClick,
}: {
  card: CardCatalogSummary;
  picked?: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation("card");
  const { t: tAsset } = useTranslation("asset");
  const cardName = decodeHtml(card.cardName);
  const companyName = decodeHtml(card.company?.name ?? "");
  const discontinued = card.isDiscontinued === "Y";
  return (
    <ListButtonItem
      align="top"
      onClick={onClick}
      aria-current={picked ? "true" : undefined}
      rootProps={
        picked
          ? {
              // 고른 줄 바탕은 한 겹 — 줄 전체 띠. 올림 · 누름의 둥근 안쪽 바탕(list-background)은 이 줄에서 끈다
              className:
                "bg-bg-neutral-weak-pressed [&>[data-slot=list-background]]:bg-transparent!",
            }
          : undefined
      }
      prefix={
        <CardArt
          width={56}
          issuer={companyName}
          name={cardName}
          src={card.imgUrl}
        />
      }
      title={cardName}
      detail={
        <>
          <span className="flex min-w-0">
            {/* 카드사 이름만 줄어든다(첫 글자 + "…"). 카드 종류 · 혜택 유형은 짧은 분류 값이라 줄지 않고, 자리가 모자라면
                항목째 다음 줄로 넘어간다(tag-group.md:62, 디자인시스템 판정) */}
            <TagGroup size="t3" truncate>
              {cardMetaParts(card, companyName, t, tAsset).map((x, i) => (
                <TagGroupItem
                  key={x}
                  shrink={i === 0 && companyName.trim() !== "" ? 1 : 0}
                >
                  {x}
                </TagGroupItem>
              ))}
            </TagGroup>
          </span>
          <AmountLine
            fee={annualFeeRowText(card, t)}
            perf={performanceRowText(card, t)}
          />
        </>
      }
      suffix={
        discontinued ? (
          <Badge variant="weak" tone="neutral">
            {tAsset("editDialog.discontinued")}
          </Badge>
        ) : undefined
      }
    />
  );
}
