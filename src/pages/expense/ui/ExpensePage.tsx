import { useOutletContext } from "react-router-dom";
import { ExpenseDesktop } from "./ExpenseDesktop";
import { ExpenseMobile } from "./ExpenseMobile";
import { ExpenseOverlays } from "./ExpenseOverlays";
import { useExpenseScreen } from "@/pages/expense/model/expense-screen";

type OutletCtx = { onAddTx: () => void; mobile: boolean };

/**
 * 가계부 — 첫 진입 스켈레톤은 몸통(ExpenseMobile · ExpenseDesktop)이 자기 질의를 받은 채로 그린다(lib/use-first-load.ts).
 * 페이지가 따로 받다 몸통으로 바꿔 그리면 실패한 질의를 몸통이 다시 받아 오프라인 실패가 약 6초로 밀렸다(QA 2026-12-06).
 */
export const ExpensePage = () => {
  const { onAddTx, mobile } = useOutletContext<OutletCtx>();
  // 연 상세 · 시트 · 걸어 둔 필터는 갈림 밖에서 든다(I-wrap-b1 ε 9)
  const screen = useExpenseScreen();
  // 폭으로 갈리는 건 몸통뿐이다 — 시트 · 대화상자는 갈림 밖 한 자리에서 그려, 폭이 768 을 넘나들어도 열린 채 안의 값이 남는다
  return (
    <>
      {mobile ? (
        <ExpenseMobile onAddTx={onAddTx} screen={screen} />
      ) : (
        <ExpenseDesktop screen={screen} />
      )}
      <ExpenseOverlays screen={screen} mobile={mobile} />
    </>
  );
};

export default ExpensePage;
