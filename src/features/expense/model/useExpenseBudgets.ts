import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  referenceMeta,
  referenceSilent,
  type ReferenceOpts,
} from "@/shared/api";
import { expenseKeys, invalidateFor } from "@/shared/config";
import { budgetWritesSettled, expenseBudgetApi } from "../api/expenseBudgetApi";
import type { BudgetListParams, QuietOpts } from "../api/expenseBudgetApi";
import type { ExpenseBudgetFormValues } from "@/entities/expense";

export const useExpenseBudgets = (
  params: BudgetListParams,
  opts?: ReferenceOpts,
) => {
  return useQuery({
    queryKey: expenseKeys.budgets(params),
    queryFn: () => expenseBudgetApi.getBudgets(params, referenceSilent(opts)),
    enabled: params.year > 0 && params.month > 0,
    ...referenceMeta(opts),
  });
};

/** 도는 예산 저장이 끝난 뒤의 서버 값을 받는다 — 화면이 다른 달로 넘어갔어도 그 달을 본다 */
export const useLatestExpenseBudgets = () => {
  const queryClient = useQueryClient();
  return async (params: BudgetListParams) => {
    await budgetWritesSettled();
    const budgets = await expenseBudgetApi.getBudgets(params, { silent: true });
    queryClient.setQueryData(expenseKeys.budgets(params), budgets);
    return budgets;
  };
};

export const useCreateExpenseBudget = (opts?: QuietOpts) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: ExpenseBudgetFormValues) =>
      expenseBudgetApi.createBudget(data, opts),
    onSuccess: () => invalidateFor(queryClient, "expense-meta"),
  });
};

export const useUpdateExpenseBudget = (opts?: QuietOpts) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, budgetAmount }: { id: number; budgetAmount: number }) =>
      expenseBudgetApi.updateBudget(id, { budgetAmount }, opts),
    onSuccess: () => invalidateFor(queryClient, "expense-meta"),
  });
};

export const useDeleteExpenseBudget = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => expenseBudgetApi.deleteBudget(id),
    onSuccess: () => invalidateFor(queryClient, "expense-meta"),
  });
};

export const useBudgetCompliance = (months = 6) => {
  return useQuery({
    queryKey: expenseKeys.budgetCompliance(months),
    queryFn: () => expenseBudgetApi.getCompliance(months),
    enabled: months > 0,
  });
};
