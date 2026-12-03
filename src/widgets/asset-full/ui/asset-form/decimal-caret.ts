import {
  decimalCaretCount,
  decimalCaretIndex,
  groupDecimalInput,
} from "@/entities/asset";

/**
 * 쓰는 동안 쉼표가 찍히는 숫자 칸(보유 수량 · 외화 금액 · 환율)의 캐럿 지키기 — ds `Input` 그대로 쓰고 onChange 에서 부른다.
 *
 * 칸 값이 쉼표 찍힌 글로 바뀌면 브라우저가 캐럿을 끝으로 보낸다. 친 글에서 캐럿 앞의 뜻 있는 글자(숫자 · 점 · 부호) 수를 재 두고,
 * 상태가 반영된 뒤(React 가 이 입력의 갱신을 마이크로태스크에서 끝낸 다음) 보일 글의 같은 자리로 되돌린다 — 금액 칸(AmountInput)과 같은 규칙.
 * 칸에 초점이 없으면(붙여 넣고 바로 떠남) 건드리지 않는다.
 *
 * @param el    칸(`e.target`)
 * @param next  상태에 넣을 쉼표 없는 글(정리 함수를 거친 값)
 */
export function keepDecimalCaret(el: HTMLInputElement, next: string): void {
  const count = decimalCaretCount(
    el.value,
    el.selectionStart ?? el.value.length,
  );
  const shown = groupDecimalInput(next);
  queueMicrotask(() => {
    if (el.ownerDocument.activeElement !== el) return;
    const pos = decimalCaretIndex(shown, count);
    el.setSelectionRange(pos, pos);
  });
}
