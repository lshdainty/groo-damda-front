import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";

import { List, ListButtonItem, ListHeader, ListTile } from "@/shared/ds/list";
import { revealOption, scrollParentOf } from "@/shared/ds/searchable-list";
import { isIconName } from "@/shared/lib";
import { getPaletteByColor } from "@/shared/lib/groo/chart-palette";
import { Icon } from "@/shared/ui/groo/primitives";
import {
  groupCategoriesForPick,
  type ExpenseCategory,
} from "@/entities/expense";

/**
 * 카테고리 고르기 본문 — 거래 추가 · 수정, 반복, 프리셋, 거래 나누기가 모두 이 하나를 쓴다(시트 · 팝오버 안).
 * 최상위 카테고리마다 제 묶음이다(`groupCategoriesForPick`): 제목(List Header mediumWeak h3) = 그 이름,
 * 아래 고르는 줄 = 하위가 있으면 하위(상위는 고를 수 없다 — 서버 `EXPENSE_CATEGORY_NOT_LEAF`), 없으면 같은 이름의 줄 하나.
 * 묶음 차례는 사용자가 정한 순서 그대로, 둘째 묶음부터 제목 위 16, 묶음 사이 선 없음.
 * 목록의 이름은 바로 위 제목(aria-labelledby) — 같은 글을 aria-label 로 두 번 두지 않는다(list.md ARIA).
 * 누르면 `onPick`(넣고 닫기는 부르는 쪽). 고른 줄은 오른쪽 체크 + aria-current.
 * 열 때 고른 줄이 보이게 스크롤 칸(팝오버 · 시트 본문)의 가운데로 둔다 — Searchable List 의 "열면 지금 값이 보이게 가운데로" 와 같다
 * (사용자 승인 2026-12-30 10번). 키보드 초점은 옮기지 않는다 — 처음 한 번뿐이다(열린 뒤 다시 옮기지 않는다).
 */
export function CategoryPickList({
  categories,
  kind,
  selectedRowId,
  onPick,
  empty,
}: {
  categories: ExpenseCategory[];
  /** 지금 종류(INCOME · EXPENSE) */
  kind: string;
  selectedRowId: number | null;
  onPick: (rowId: number) => void;
  /** 이 종류의 카테고리가 없을 때 — 주지 않으면 기본 안내 */
  empty?: ReactNode;
}) {
  const { t } = useTranslation("expense");
  const uid = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const groups = groupCategoriesForPick(categories, kind);

  // 처음 그릴 때 한 번 — 고른 줄을 스크롤 칸 가운데로(칸이 넘치지 않으면 그대로). 표면(팝오버 · 시트)이 아직 자리를 잡거나 열리는
  // 움직임(크기 · 위치) 중이면 잰 값이 어긋나므로, 그 움직임이 끝난 뒤 한 번 더 맞춘다 — 그사이 사용자가 스크롤했으면 두지 않는다
  useLayoutEffect(() => {
    const current = boxRef.current?.querySelector<HTMLElement>(
      '[aria-current="true"]',
    );
    const target =
      current?.closest<HTMLElement>('[data-slot="list-item"]') ?? current;
    if (!target) return;
    revealOption(target, null, "center");
    const surface = target.closest<HTMLElement>('[role="dialog"]');
    const scroller = scrollParentOf(target);
    const placed = scroller?.scrollTop;
    let alive = true;
    const settle = () => {
      if (alive && scroller?.scrollTop === placed)
        revealOption(target, null, "center");
    };
    const moving = surface?.getAnimations?.({ subtree: true }) ?? [];
    if (moving.length > 0)
      void Promise.allSettled(moving.map((a) => a.finished)).then(settle);
    else requestAnimationFrame(settle);
    return () => {
      alive = false;
    };
  }, []);

  if (groups.length === 0) {
    return (
      empty ?? (
        <p className="m-0 py-x3 text-center text-t4 text-fg-neutral-subtle">
          {t("preset.noCategoryOfKind")}
        </p>
      )
    );
  }

  const row = (c: ExpenseCategory) => {
    const palette = getPaletteByColor(c.color);
    const selected = selectedRowId === c.rowId;
    return (
      <ListButtonItem
        key={c.rowId}
        prefix={
          <ListTile style={{ background: palette.bg, color: palette.color }}>
            <Icon name={isIconName(c.icon) ? c.icon : "tag"} size={20} />
          </ListTile>
        }
        title={c.categoryName}
        aria-current={selected ? true : undefined}
        suffix={selected ? <Check aria-hidden /> : undefined}
        onClick={() => onPick(c.rowId)}
      />
    );
  };

  return (
    <div ref={boxRef} className="-mx-x6">
      {groups.map(({ parent, rows }, i) => {
        const headId = `${uid}-${parent.rowId}`;
        return (
          <div key={parent.rowId}>
            <ListHeader
              variant="mediumWeak"
              as="h3"
              id={headId}
              className={i > 0 ? "mt-x4" : undefined}
            >
              {parent.categoryName}
            </ListHeader>
            <List aria-labelledby={headId}>{rows.map(row)}</List>
          </div>
        );
      })}
    </div>
  );
}
