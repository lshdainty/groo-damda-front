import type { ReactNode } from "react";
import { withCommaBreaks } from "@/shared/ds/i18n";
import { ListItem } from "@/shared/ds/list";

/**
 * 키-값 줄(I-17 45) — 열쇠 t5 `fg-neutral`, 값은 줄 끝 오른쪽 맞춤(`fg-neutral-muted`, 몇 줄이든 text-end — 값 맞춤 규칙).
 * 값이 없으면 그리지 않는다. 21-1 웹의 `KvRow`(widgets/expense-detail tx-detail-parts)와 이름 · props 가 같다 —
 * 둘 중 먼저 머지되는 쪽이 남고 뒤쪽이 rebase 때 자기 것을 지우고 이것을 쓴다(21-1 KvRow 와 같은 부품으로 합칠 예정).
 *
 * `sub` 는 값 아래 작은 글(t3 `fg-neutral-subtle`) — 거래 상세의 종목 코드(1-A). 앱 `KvRow.sub` 와 같고, 모양은 외화 예수금 줄
 * (FxCashRow)의 뒤 기둥 둘째 줄과 같다. 없으면 한 줄.
 */
export function KvRow({
  label,
  value,
  sub,
}: {
  label: string;
  value: ReactNode;
  sub?: string | null;
}) {
  if (value == null || value === "") return null;
  const main = (
    <span className="block text-end text-fg-neutral-muted [overflow-wrap:anywhere]">
      {withCommaBreaks(value)}
    </span>
  );
  return (
    <ListItem
      title={label}
      suffixText
      suffix={
        sub ? (
          <span className="flex min-w-0 flex-col items-end gap-x0_5">
            {main}
            <span className="text-end text-t3 font-medium text-fg-neutral-subtle [overflow-wrap:anywhere]">
              {withCommaBreaks(sub)}
            </span>
          </span>
        ) : (
          main
        )
      }
    />
  );
}
