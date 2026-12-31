import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { DutchPay } from "@/entities/dutch-pay";
import { expenseWritesSettled, latestExpenseWrite } from "@/entities/expense";
import { holdRefreshFailure } from "@/shared/api/refresh-failure";
import { dutchPayKeys } from "@/shared/config";
import { useSnackbar } from "@/shared/ds/snackbar";
import { useConfirmFail } from "@/shared/lib/confirm-fail";
import { dutchPayApi } from "../api/dutchPayApi";
import {
  askDutchFollowInTurn,
  dutchFollowTargets,
  dutchTotalChanges,
  isAmountSuperseded,
} from "./dutch-follow";

/** 저장 뒤 받는 더치페이 목록 — 실패는 이 안내가 말한다(silent) */
const listQuery = {
  queryKey: dutchPayKeys.list(),
  queryFn: () => dutchPayApi.getDutchPays({ silent: true }),
};

/**
 * 저장이 끝난 때부터 이만큼(ms) 지나도 더치페이 목록을 못 받았으면 안내를 띄운다 — 안내가 10초(LOADING_TIMING.timeout) 안에
 * **보이게** 2초를 남긴다. 앱을 안드로이드에서 잰 값(7번)으로 저장 응답부터 요청이 나가기까지 0.4~0.9초, 끊은 뒤 안내가 보이기까지
 * 0.2~0.8초라 가장 느린 것을 더하면 1.7초다. 앱과 같은 값이다(`dutch_follow.dart` 의 `dutchFollowNoticeAfter`).
 * 요청은 끊지 않는다 — 그 뒤에 답이 와도 묻는다.
 */
const NOTICE_AFTER = 8000;

/** 저장부터 NOTICE_AFTER 가 지났는데 목록을 받지 못했으면(아직 안 왔거나 실패했으면) `due` 가 끝난다. 받았으면 끝나지 않는다 */
type NoticeTimer = { due: Promise<void>; cancel: () => void };
const startNoticeTimer = (received: () => boolean): NoticeTimer => {
  let timer: ReturnType<typeof setTimeout>;
  const due = new Promise<void>((resolve) => {
    timer = setTimeout(() => {
      if (!received()) resolve();
    }, NOTICE_AFTER);
  });
  return { due, cancel: () => clearTimeout(timer) };
};

type Tx = { rowId: number; amount: number; expenseType: string };

/** 그 거래(고쳐 쓰기면 옛 번호도)의 더치페이 총액을 바꾸는 요청이 도나 */
const isChanging = (before: Pick<Tx, "rowId">, after: Tx) =>
  dutchTotalChanges.has(before.rowId) || dutchTotalChanges.has(after.rowId);

/**
 * 거래 저장이 성공한 뒤 부른다 — 금액이 바뀌었고 그 거래로 만든 더치페이의 총액이 새 금액과 다르면 확인창을 연다.
 *
 * 더치페이 목록은 저장 뒤 무효화된 것을 다시 받아 본다(고쳐 쓰기는 서버가 더치페이를 새 거래로 옮긴 뒤라야 보인다).
 * 목록을 못 받으면 **저장 전에 받아 둔 목록**(거래 상세가 같은 목록을 받는다)으로 세 경우를 나눈다(디자인시스템 판정):
 * - 받아 둔 목록에 바꿀 더치페이가 있다 → "더치페이를 바꾸지 못했어요." + [다시 시도]
 * - 받아 둔 목록에 바꿀 것이 없다(더치페이 없음 · 모두 냄) → 이 띠는 띄우지 않는다(상세가 그 목록을 그리고 있으면 공용
 *   "새로 고치지 못했어요." 가 규칙대로 뜬다)
 * - 받아 둔 목록이 없다 → "더치페이를 불러오지 못했어요." + [다시 시도]
 * 고쳐 쓰기는 거래 번호가 바뀌므로 받아 둔 목록에서는 고치기 전 번호([before].rowId)로 찾는다.
 *
 * [다시 시도]는 목록 받고 묻기부터, **거래의 지금 값으로** 한다 — 안내가 떠 있는 사이 같은 거래를 또 저장했으면 그 금액으로
 * 묻고, 지웠으면 묻지 않는다(QA 승인 9 후속 — 옛 금액으로 물어 거래와 더치페이 총액이 어긋났다). 거래는 이미 저장됐다.
 *
 * 그 거래를 쓰는 요청이 도는 중이면 끝난 뒤에 정한다 — 저장이 금액을 바꿨으면 그 저장이 스스로 묻고, 실패했으면 저장돼 있는
 * 금액으로 묻는다. 응답을 못 읽어 서버 금액을 모르면 묻지 않는다. 확인창은 한 번에 하나, 저장 하나에 한 번이다.
 *
 * 띠를 띄울 때는 그 목록 실패를 공용 "새로 고치지 못했어요." 에 넘기지 않는다 — 같은 실패를 두 번 말하지 않는다(디자인시스템 판정).
 * 저장 훅이 목록을 먼저 다시 받으므로 `written` 을 저장 직후 · 다시 받기 전에 불러 맡아 두고, `ask` 가 끝나면 놓는다.
 *
 * 그 다시 받기가 이미 실패했으면 그 실패로 말하고 또 받지 않는다 — 저장 뒤 목록을 처음 요청한 때부터 안내까지 합쳐
 * 10초다(skeleton.md "요청 제한 10초"). 또 받으면 요청 제한이 처음부터 다시 세어 응답이 없을 때 20초에 떴다.
 * 그 목록을 그리는 화면이 없으면(폰에서 줄을 밀어 [수정]으로 연 폼) 저장 훅이 목록을 다시 받지 않으므로 `written` 이 바로
 * 받기 시작하고 `ask` 가 그 결과를 이어받는다 — 다른 조회를 다 기다린 뒤에야 처음 요청하면 저장부터 10초를 넘는다(디자인시스템 판정).
 * 저장 전에 시작한 요청의 실패는 쓰지 않는다. [다시 시도]는 늘 새로 받는다(10초를 새로 센다).
 *
 * 저장부터 `NOTICE_AFTER` 가 지나도 목록이 안 왔으면 먼저 안내한다 — `written` 이 돌려주는 약속이 그때 끝나, 저장 훅도 다른
 * 조회를 더 기다리지 않고 폼을 닫는다. 요청은 제 한도까지 두어, 그 뒤에 답이 오면 안내를 걷고 묻는다.
 */
export function useAskDutchFollow() {
  const queryClient = useQueryClient();
  const confirmFail = useConfirmFail();
  const snackbar = useSnackbar();
  const { t } = useTranslation("dutchPay");
  // 저장한 순간의 목록 실패 횟수 — 이보다 늘었으면 저장 뒤의 다시 받기가 실패한 것이다. 저장 전에 시작한 요청이 아직 가고
  // 있었으면 어느 쪽 실패인지 가를 수 없어 null
  const failsAtSaveRef = useRef<number | null>(null);
  // 저장한 순간 그 거래의 총액 바꾸기가 돌고 있었나 — 그때 받기 시작한 목록에는 바뀐 총액이 없을 수 있다
  const changingAtSaveRef = useRef(false);
  const noticeRef = useRef<NoticeTimer | null>(null);
  // written 이 맡아 둔 것 — ask 가 넘겨받는다. 다시 받는 사이 폼이 닫혀 ask 가 불리지 않으면 공용 알림에 돌려준다
  const holdRef = useRef<ReturnType<typeof holdRefreshFailure> | null>(null);
  useEffect(
    () => () => {
      holdRef.current?.(false);
      holdRef.current = null;
      noticeRef.current?.cancel();
      noticeRef.current = null;
    },
    [],
  );

  /**
   * 거래가 저장된 바로 뒤(목록을 다시 받기 전) — 목록이 실패하면 이 띠를 띄울 거래면 그 실패를 맡는다. 금액이 바뀌었으면
   * 안내할 때가 됐을 때 끝나는 약속을 돌려준다 — 저장 훅은 다시 받기를 그때까지만 기다린다
   */
  const written = (before: Pick<Tx, "rowId" | "amount">, after: Tx) => {
    if (before.amount === after.amount) return;
    const changing = isChanging(before, after);
    changingAtSaveRef.current = changing;
    const query = queryClient
      .getQueryCache()
      .find<DutchPay[]>({ queryKey: dutchPayKeys.list() });
    const fetching = query?.state.fetchStatus === "fetching";
    failsAtSaveRef.current = fetching
      ? null
      : (query?.state.errorUpdateCount ?? 0);
    const held = query?.state.data;
    // 저장 훅은 화면이 그리는(활성) 질의만 다시 받는다. staleTime 0 — 저장 전에 받아 둔 목록이 아직 새것이어도 새로 받는다
    if (!fetching && !query?.isActive())
      void queryClient.prefetchQuery({ ...listQuery, staleTime: 0 });
    noticeRef.current?.cancel();
    const notice = startNoticeTimer(() => {
      const now = queryClient.getQueryState(dutchPayKeys.list());
      return (
        !changing && now?.status === "success" && now.fetchStatus === "idle"
      );
    });
    noticeRef.current = notice;
    if (
      held &&
      dutchFollowTargets(held, before.rowId, Math.abs(after.amount)).length > 0
    )
      holdRef.current = holdRefreshFailure(dutchPayKeys.list());
    return notice.due;
  };

  const lookAndAsk = async (
    before: Pick<Tx, "rowId" | "amount">,
    after: Tx,
    failsAtSave: number | null,
    changingAtSave: boolean,
    due: Promise<void> | undefined,
  ) => {
    if (before.amount === after.amount) return;
    const held = queryClient.getQueryData<DutchPay[]>(dutchPayKeys.list());
    // 받아 둔 목록에 바꿀 것이 없으면 null — 이 띠는 말하지 않는다
    const message =
      held === undefined
        ? t("follow.loadFailed")
        : dutchFollowTargets(held, before.rowId, Math.abs(after.amount))
              .length > 0
          ? t("follow.failed")
          : null;
    // 이 저장의 안내를 띄웠나 · 답을 기다리는 채 띄운 그 띠를 아직 누르지 않았나
    let told = false;
    let waiting = false;
    // 목록을 받아 물을 것을 고른다 — 못 받으면 던진다(다시 시도가 또 실패하면 같은 스낵바가 다시 뜬다)
    const look = async (amount: number, changing: boolean) => {
      const to = Math.abs(amount);
      const list = await (changing
        ? listAfterChange()
        : queryClient.fetchQuery(listQuery));
      // 못 받았다고 알린 뒤에 답이 왔다 — 더는 맞지 않는 띠를 걷는다
      if (waiting) {
        waiting = false;
        snackbar.dropActions();
      }
      const targets = dutchFollowTargets(list, after.rowId, to);
      if (targets.length === 0) return;
      await askDutchFollowInTurn({
        expenseRowId: after.rowId,
        expenseType: after.expenseType,
        to,
        targets,
      });
    };
    // 목록을 못 받은 사이 그 거래를 또 저장했거나 지웠나 — 그러면 옛 금액의 실패는 알리지 않는다(새 저장이 스스로 묻는다)
    const superseded = async (amount: number) => {
      await expenseWritesSettled(after.rowId);
      return isAmountSuperseded(after.rowId, amount);
    };
    const retry = async () => {
      waiting = false;
      const pressed = latestExpenseWrite(after.rowId);
      await expenseWritesSettled(after.rowId);
      const now = latestExpenseWrite(after.rowId);
      if (now && now.kind !== "saved") return;
      const amount = now?.amount ?? after.amount;
      // 기다리는 사이 금액이 바뀌었으면 그 저장이 묻는다
      if (
        now !== pressed &&
        amount !== (pressed?.kind === "saved" ? pressed.amount : after.amount)
      )
        return;
      // 또 실패하면 같은 띠가 다시 뜬다
      const done = holdRefreshFailure(dutchPayKeys.list());
      // 첫 요청이 아직 가고 있으면 그것을 이어받지 않고 새로 받는다
      await queryClient.cancelQueries({ queryKey: listQuery.queryKey });
      await look(amount, isChanging(before, after))
        .catch(async (error: unknown) => {
          if (!(await superseded(amount))) throw error;
        })
        .finally(() => done(true));
    };
    const tell = (error: unknown) => {
      if (told || message === null) return;
      told = true;
      confirmFail({ error, message, retry });
    };
    // 총액 바꾸기가 끝난 뒤 새로 받은 목록 — 그 전에 떠난 조회의 결과를 이어받지 않게 조회 캐시를 거치지 않는다
    const listAfterChange = async () => {
      await dutchTotalChanges.settled(before.rowId);
      await dutchTotalChanges.settled(after.rowId);
      const list = await listQuery.queryFn();
      void queryClient.invalidateQueries({ queryKey: listQuery.queryKey });
      return list;
    };
    let ended = false;
    void due?.then(async () => {
      if ((await superseded(after.amount)) || ended || told) return;
      waiting = message !== null;
      tell(new Error("더치페이 목록을 아직 못 받았다"));
    });
    try {
      const state = queryClient.getQueryState(dutchPayKeys.list());
      if (
        !changingAtSave &&
        failsAtSave !== null &&
        state?.status === "error" &&
        state.fetchStatus === "idle" &&
        state.errorUpdateCount > failsAtSave
      )
        throw state.error;
      await look(after.amount, changingAtSave);
    } catch (error) {
      if (!(await superseded(after.amount))) tell(error);
    } finally {
      ended = true;
    }
  };

  const ask = (before: Pick<Tx, "rowId" | "amount">, after: Tx) => {
    const release = holdRef.current;
    holdRef.current = null;
    const failsAtSave = failsAtSaveRef.current;
    failsAtSaveRef.current = null;
    const changingAtSave = changingAtSaveRef.current;
    changingAtSaveRef.current = false;
    const notice = noticeRef.current;
    noticeRef.current = null;
    return lookAndAsk(
      before,
      after,
      failsAtSave,
      changingAtSave,
      notice?.due,
    ).finally(() => {
      notice?.cancel();
      release?.(true);
    });
  };
  return { ask, written };
}
