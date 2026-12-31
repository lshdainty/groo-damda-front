import { useTxForm, type TxFormProps } from "../model/use-tx-form";
import { useTxSheetParts } from "./use-tx-sheet-parts";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogCancel,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
} from "@/shared/ds/dialog";
import { Button } from "@/shared/ds/button";
import { SaveFailCallout } from "@/shared/ui/groo/save-fail-callout";
import { StepDoneButton } from "@/shared/ui/groo/step-parts";

export function AddTxSheet(props: TxFormProps) {
  // 열린 거래가 바뀌면 칸 값 · 단계를 새로 쌓는다 — 제목이 같은 다른 거래의 값이 남지 않게(09b-1 의 isSyncedWith 교훈)
  const key =
    props.expense?.rowId ??
    props.editTransfer?.rowId ??
    props.rewrite?.of.rowId ??
    "new";
  return <AddTxSheetBody key={key} {...props} />;
}

function AddTxSheetBody(props: TxFormProps) {
  const f = useTxForm(props);
  const p = useTxSheetParts(f, {
    mobile: props.mobile,
    embedded: false,
    onClose: props.onClose,
  });
  const { t, tc } = f;
  const { sub, wide, isNew, twoOfTwo, showSubDone, subDone, leave } = p;

  // [고쳐 쓰기] — 이 시트를 새 거래 모드 시트로 갈아 끼운다(D13)
  if (f.rewriting && props.expense) {
    return (
      <AddTxSheet
        mobile={props.mobile}
        onClose={props.onClose}
        rewrite={{ of: props.expense, splits: f.serverSplitForms }}
        onReplaced={props.onReplaced}
      />
    );
  }

  const { title, body, footer, bodyRef, contentRef, back } = p;
  const pickBody = sub === "presetAll";

  return (
    <>
      <ResponsiveDialog
        open
        form
        // 단계 안에서는 ← 가 묻는다 — 시트 전체를 닫는 물음은 단계 밖에서만
        dirty={f.dirty && !sub}
        // 저장하는 동안은 닫지 않는다 — 닫기 · 뒤로 가기 · Esc 를 표면이 받지 않는다(칸은 다시 쌓는다)
        busy={f.submitting}
        onOpenChange={(next) => {
          if (next) return;
          if (sub) {
            void leave.request();
            return;
          }
          props.onClose();
        }}
      >
        <ResponsiveDialogContent
          ref={contentRef}
          title={title}
          // 값 하나를 치는 시트 단계는 닫기 원 자리에 "완료" 가 들어온다(I-09 29) — 머리 동작으로 두고 닫기 원을 끈다
          showCloseButton={!(!wide && showSubDone)}
          headerAction={
            !wide && showSubDone ? (
              <StepDoneButton onClick={subDone} className="-mr-x3_5" />
            ) : undefined
          }
          className={
            [
              // 제목 위 작은 글("2 / 2단계")이 있으면 ← 는 제목 첫 줄 가운데에 선다 — 작은 글 한 줄(t3 줄 높이)만큼 내린다(bottom-sheet.md:61)
              twoOfTwo
                ? "[&_[data-slot=bottom-sheet-back]]:mt-[var(--text-t3--line-height)] [&_[data-slot=dialog-back]]:mt-[var(--text-t3--line-height)]"
                : "",
            ]
              .filter(Boolean)
              .join(" ") || undefined
          }
          onBack={sub || twoOfTwo ? () => void back() : undefined}
          // 단계 깊이 — 새 거래 1단계 0 · 2단계 1, 2단계에서 들어간 안 단계는 2(1단계 · 수정 폼에서 들어갔으면 1). ← 로 돌아오면
          // 그 단계에서 누른 자리로 초점이 간다(bottom-sheet.md "초점 · 뒤로 가기")
          step={sub ? (isNew && f.main === "2" ? 2 : 1) : twoOfTwo ? 1 : 0}
          stepKey={sub ?? ""}
          // 프리셋 "모두 보기" 는 검색 시트다 — 그 단계 동안 시트를 화면 높이의 90% 로 고정해 거르는 대로 줄고 늘지 않게
          // (searchable-list.md "높이는 처음부터 가장 높게" · bottom-sheet.md "검색 시트는 90% 로 고정합니다")
          fixedHeight={pickBody}
          onOpenAutoFocus={(e) => {
            // 금액 칸이 열자마자 초점(숫자 키보드) — 표면 기본 초점을 막고 직접 준다
            if (f.main === "1" && !sub && isNew) {
              e.preventDefault();
              f.fieldRefs.current.entry?.focus({ preventScroll: true });
            }
          }}
        >
          {leave.node}
          {/* 프리셋 고르기는 검색칸을 흐림 밖 위에 붙이고 결과만 흐림 안에서 스크롤한다(searchable-list.md 「끝 흐림은 결과에만」) —
              본문 끝 흐림을 끄고 단계가 본문 높이를 채운다(PresetAllSub) */}
          <ResponsiveDialogBody
            ref={bodyRef}
            scrollFog={!pickBody}
            className={pickBody ? "flex flex-col" : undefined}
          >
            {f.saveFailed && !sub && f.main === "2" && (
              <div className="pb-x3">
                <SaveFailCallout>
                  {f.listsFailed
                    ? tc("query.referenceSaveFailed")
                    : f.saveUnconfirmed
                      ? tc("query.saveUnconfirmed")
                      : t("addTx.saveFailed")}
                </SaveFailCallout>
              </div>
            )}
            <div
              className={
                pickBody ? "-mx-x6 flex min-h-0 flex-1 flex-col" : "-mx-x6"
              }
            >
              {body}
            </div>
          </ResponsiveDialogBody>
          {p.above}
          {(footer || wide) && (
            <ResponsiveDialogFooter>
              {wide && sub ? (
                <>
                  <Button
                    variant="neutralWeak"
                    onClick={() => void leave.request()}
                  >
                    {tc("cancel")}
                  </Button>
                  {showSubDone && (
                    <Button onClick={subDone}>{tc("done")}</Button>
                  )}
                  {!showSubDone && footer}
                </>
              ) : (
                <>
                  <ResponsiveDialogCancel>
                    {tc("cancel")}
                  </ResponsiveDialogCancel>
                  {footer}
                </>
              )}
            </ResponsiveDialogFooter>
          )}
        </ResponsiveDialogContent>
      </ResponsiveDialog>

      {p.overlays}
    </>
  );
}
