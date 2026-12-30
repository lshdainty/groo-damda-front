// 내보내기 미리보기 셀 값 — 서버는 예/아니오를 true · false, 유형 · 상태 · 우선순위를 enum 이름으로 준다.
// 다른 화면이 이미 쓰는 이름을 그대로 쓴다(같은 것은 한 이름). 이름이 없던 것만 새 키다.
import type { TFunction } from "i18next";

/** 셀 종류 → 셀 키 → [네임스페이스, 키]. 서버 ExportCellKind.wire() 와 같은 종류 이름. */
export const EXPORT_CELL_KEYS: Record<
  string,
  Record<string, readonly [string, string]>
> = {
  boolean: {
    true: ["common", "yes"],
    false: ["common", "no"],
  },
  // 거래 내역에 이체 줄도 실린다(서버 유형 키 TRANSFER) — 거래 추가의 종류 이름과 같은 키
  expenseType: {
    INCOME: ["expense", "income"],
    EXPENSE: ["expense", "expense"],
    TRANSFER: ["expense", "addTx.transfer"],
  },
  // 자산 화면의 종류 이름(entities/asset assetTypeLabel 과 같은 키)
  assetType: {
    BANK_ACCOUNT: ["asset", "assetType.checking"],
    SAVINGS: ["asset", "assetType.savings"],
    CASH: ["asset", "assetType.cash"],
    CREDIT_CARD: ["asset", "assetType.creditcard"],
    CHECK_CARD: ["asset", "assetType.checkcard"],
    INVESTMENT: ["asset", "assetType.investment"],
    LOAN: ["asset", "assetType.loan"],
  },
  paymentMethod: {
    CASH: ["expense", "form.paymentMethod.CASH"],
    CARD: ["expense", "form.paymentMethod.CARD"],
    OTHER: ["expense", "form.paymentMethod.OTHER"],
    TRANSFER: ["expense", "paymentTransferFull"],
  },
  eventType: {
    PERSONAL: ["calendar", "eventType.PERSONAL"],
    WORK: ["calendar", "eventType.WORK"],
    BIRTHDAY: ["calendar", "eventType.BIRTHDAY"],
    HOLIDAY: ["calendar", "eventType.HOLIDAY"],
  },
  todoType: {
    TASK: ["todo", "type.TASK"],
    NOTE: ["todo", "memoTag"],
  },
  todoStatus: {
    PENDING: ["todo", "status.PENDING"],
    IN_PROGRESS: ["todo", "status.IN_PROGRESS"],
    COMPLETED: ["todo", "status.COMPLETED"],
  },
  todoPriority: {
    HIGH: ["todo", "prio.HIGH"],
    MEDIUM: ["todo", "prio.MEDIUM"],
    LOW: ["todo", "prio.LOW"],
  },
};

/** 셀 값을 화면 언어로 — 글 칸(text)이나 모르는 값은 그대로 둔다(결제수단은 사용자가 고칠 수 있는 글이다). */
export function exportCellText(t: TFunction, kind: string, value: string) {
  const ref = EXPORT_CELL_KEYS[kind]?.[value];
  return ref ? t(ref[1], { ns: ref[0] }) : value;
}

/**
 * 숫자 열 — 서버 셀 종류 AMOUNT(엑셀 숫자 칸)인 열 키. 화면이 받는 종류 이름은 text 라 키로 가른다.
 * 표(768 이상)는 머리까지 오른쪽 + 고정폭 숫자(table.md 숫자 열). 값 글(쉼표 없는 파일 값)은 바꾸지 않는다
 */
export const EXPORT_NUMBER_COLUMNS: ReadonlySet<string> = new Set([
  "amount",
  "fee",
  "receivedAmount",
  "balance",
  "budgetAmount",
]);
