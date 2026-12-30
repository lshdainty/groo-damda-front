import { useSyncExternalStore } from "react";
import type { DutchPay } from "@/entities/dutch-pay";
import {
  expenseWritesSettled,
  isWritingExpense,
  latestExpenseWrite,
  type ExpenseLatestWrite,
} from "@/entities/expense";
import { runningById } from "@/shared/lib/running-by-id";

/**
 * 거래 금액을 고친 뒤 "더치페이도 바꿀까요?" (QA 안드 판단 7 · 사용자 결정 5).
 *
 * 묻는 때는 거래 저장이 **성공한 뒤**다 — 금액이 바뀌었고, 그 거래로 만든 **정산이 안 끝난** 더치페이의 총액이 새 금액과
 * 다를 때만. 정산이 끝난 건(완료)은 금액을 바꿔도 그대로 두고 묻지도 않는다 — 끝난 것뿐이면 확인창을 띄우지 않는다.
 * 고쳐 쓰기로 저장한 때도 같다(서버가 더치페이를 새 거래로 옮겨 둔다, D13). 수정 시트는 저장하면 닫히고 고쳐 쓰기는 상세까지
 * 닫으므로, 확인창은 시트 밖 한 자리(`DutchFollowHost`, 셸)에서 그린다 — 그래서 상태를 모듈 하나에 둔다.
 */
export type DutchFollowAsk = {
  /** 저장된 거래 — 고쳐 쓰기면 새 거래다 */
  expenseRowId: number;
  /** 거래 종류 — 금액 가리기의 종류 축 */
  expenseType: string;
  /** 새 총액(거래 금액의 절댓값 — 더치페이를 만들 때와 같다) */
  to: number;
  /** 정산이 안 끝났고 총액이 새 금액과 다른 더치페이(한 거래에 여럿일 수 있다) — 문구의 건수 · 이미 낸 사람도 이것 기준 */
  targets: DutchPay[];
};

/** 연 차례 — 같은 거래를 이어서 또 물어도 확인창을 새로 쌓게 한다 */
export type OpenDutchFollow = DutchFollowAsk & { turn: number };

let turn = 0;
let current: OpenDutchFollow | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function openDutchFollow(ask: DutchFollowAsk) {
  current = { ...ask, turn: ++turn };
  emit();
}

export function closeDutchFollow() {
  current = null;
  emit();
}

/** 떠 있는 확인창이 닫힐 때까지 */
const dutchFollowClosed = () =>
  new Promise<void>((resolve) => {
    if (!current) return resolve();
    const seen = () => {
      if (current) return;
      listeners.delete(seen);
      resolve();
    };
    listeners.add(seen);
  });

/** 도는 총액 바꾸기 요청(거래 번호마다) — 끝난 뒤에 받은 목록이라야 바뀐 총액이 보인다 */
export const dutchTotalChanges = runningById();

/**
 * `amount` 로 저장한 뒤 그 거래의 금액이 또 바뀌었거나 지워졌거나, 지금 금액을 모르나 — 그 금액으로는 묻지도 바꾸지도 않는다.
 * 금액을 바꾼 새 저장은 자기 물음을 스스로 띄운다.
 */
export function isAmountSuperseded(expenseRowId: number, amount: number) {
  const now = latestExpenseWrite(expenseRowId);
  if (!now) return false;
  return now.kind !== "saved" || Math.abs(now.amount) !== Math.abs(amount);
}

// 거래마다 마지막으로 물은 저장 — 저장 하나에 한 번만 묻는다
const asked = new Map<number, ExpenseLatestWrite>();

/**
 * 물을 차례가 되면 확인창을 연다 — 그 거래를 쓰는 요청이 도는 중이면 끝난 뒤에 정하고, 다른 확인창이 떠 있으면 닫힌 뒤에 연다
 * (확인창은 한 번에 하나). 그 사이 금액이 바뀌었거나 이미 물은 저장이면 열지 않는다.
 */
export async function askDutchFollowInTurn(ask: DutchFollowAsk) {
  const { expenseRowId } = ask;
  while (isWritingExpense(expenseRowId) || current) {
    await expenseWritesSettled(expenseRowId);
    await dutchFollowClosed();
  }
  if (isAmountSuperseded(expenseRowId, ask.to)) return;
  const write = latestExpenseWrite(expenseRowId);
  if (write) {
    if (asked.get(expenseRowId) === write) return;
    asked.set(expenseRowId, write);
  }
  openDutchFollow(ask);
}

export function useDutchFollowAsk(): OpenDutchFollow | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => null,
  );
}

/** 물을 더치페이 — 이 거래로 만든 것 중 정산이 안 끝났고 총액이 새 금액과 다른 것. 비면 묻지 않는다. */
export function dutchFollowTargets(
  list: DutchPay[],
  expenseRowId: number,
  to: number,
): DutchPay[] {
  return list.filter(
    (d) =>
      d.sourceExpenseRowId === expenseRowId &&
      !d.isSettled &&
      d.totalAmount !== to,
  );
}

/** 이미 낸 사람 — 결제자는 빼고 센다(결제자는 갚을 게 없다). 여러 더치페이면 모두 더한다. */
export function paidOthersCount(targets: DutchPay[]): number {
  return targets.reduce(
    (n, d) => n + d.participants.filter((p) => !p.isPayer && p.isPaid).length,
    0,
  );
}
