import { apiClient, type QuietRequestConfig } from "@/shared/api";
import { runningById } from "@/shared/lib/running-by-id";
import type { ApiResponse } from "@/shared/types";
import type {
  ExpenseBudget,
  ExpenseBudgetFormValues,
  BudgetComplianceMonth,
} from "@/entities/expense";
import { whileDeletingRow } from "@/shared/lib/deleted-rows";

export interface BudgetListParams {
  year: number;
  month: number;
}

/** 호출처가 실패를 직접 알릴 때 전역 오류 토스트를 끈다 */
export interface QuietOpts {
  silent?: boolean;
}

/** 도는 예산 쓰기 — 만드는 중인 예산은 번호가 없어 모두 한 칸(0)에 둔다 */
const writes = runningById();
/** 도는 예산 쓰기가 모두 끝날 때까지 기다린다 */
export const budgetWritesSettled = () => writes.settled(0);

export const expenseBudgetApi = {
  createBudget: (
    data: ExpenseBudgetFormValues,
    opts?: QuietOpts,
  ): Promise<ExpenseBudget> =>
    writes.run([0], async () => {
      const config: QuietRequestConfig = { silent: opts?.silent };
      const resp: ApiResponse<ExpenseBudget> = await apiClient.post(
        "/v1/expense/budget",
        data,
        config,
      );
      return resp.data;
    }),

  getBudgets: async (
    params: BudgetListParams,
    opts?: QuietOpts,
  ): Promise<ExpenseBudget[]> => {
    const resp: ApiResponse<{ budgets: ExpenseBudget[] }> = await apiClient.get(
      "/v1/expense/budgets",
      { params, silent: opts?.silent } as import("axios").AxiosRequestConfig & {
        silent?: boolean;
      },
    );
    return resp.data.budgets;
  },

  updateBudget: (
    id: number,
    data: { budgetAmount: number },
    opts?: QuietOpts,
  ): Promise<ExpenseBudget> =>
    writes.run([0], async () => {
      const config: QuietRequestConfig = { silent: opts?.silent };
      const resp: ApiResponse<ExpenseBudget> = await apiClient.put(
        `/v1/expense/budget/${id}`,
        data,
        config,
      );
      return resp.data;
    }),

  deleteBudget: (id: number): Promise<void> =>
    writes.run([0], () =>
      whileDeletingRow(["expense-budget", id], async () => {
        // silent — 호출처(BudgetManager)가 실패를 자기 스낵바("…하지 못했어요 + 다시 시도")로 알린다. 서버 원문 전역 토스트를 겹치지 않는다
        const config: QuietRequestConfig = { silent: true };
        const resp: ApiResponse<void> = await apiClient.delete(
          `/v1/expense/budget/${id}`,
          config,
        );
        return resp.data;
      }),
    ),

  getCompliance: async (months = 6): Promise<BudgetComplianceMonth[]> => {
    const resp: ApiResponse<{ months: BudgetComplianceMonth[] }> =
      await apiClient.get("/v1/expense/budgets/compliance", {
        params: { months },
      });
    return resp.data.months;
  },
};
