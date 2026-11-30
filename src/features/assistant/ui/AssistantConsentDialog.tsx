import { useTranslation } from "react-i18next";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
} from "@/shared/ds/dialog";
import { FormFooter } from "@/shared/ui/groo/form-footer";
import { dollars } from "../lib/cost-limit";

/**
 * 처음 켤 때 알림 한 장 — 1280 이상 Dialog medium · 미만 Bottom Sheet(`ResponsiveDialog`). 글머리 셋 + [취소] [동의하고 켜기].
 *
 * 동의의 판이 낮은 사람(`consentRequired`, 판 1 에 동의했던 사람)에게도 같은 부품이 뜬다 — `again` 이면 위에 "안내가 바뀌었어요"
 * 한 줄을 두고 단추는 [동의하기]다(이미 켜 둔 사람은 `{consent:true}` 하나만 보낸다 — 부르는 쪽이 정한다).
 * 대화 화면(④-b)의 켜기 안내 · `ASSIST_012` 도 이 부품을 쓴다.
 */
export function AssistantConsentDialog({
  open,
  onOpenChange,
  dailyCostLimit,
  again = false,
  pending,
  onAgree,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 지금 하루 상한(서버 글자 "0.30") — 둘째 글머리에 "$0.30" 으로 */
  dailyCostLimit: string;
  again?: boolean;
  pending: boolean;
  onAgree: () => void;
}) {
  const { t } = useTranslation("assistant");
  return (
    // form — 바닥 [취소] [동의하고 켜기](대화상자) · 바깥 누르기로 닫히지 않는다(동의는 단추로만)
    <ResponsiveDialog
      open={open}
      form
      onOpenChange={onOpenChange}
      busy={pending}
    >
      <ResponsiveDialogContent title={t("consent.title")}>
        <ResponsiveDialogBody>
          <div className="flex flex-col gap-x4">
            {again && <p className="m-0">{t("consent.again")}</p>}
            <ul className="m-0 flex list-disc flex-col gap-x2 pl-x6">
              <li>{t("consent.b1")}</li>
              <li>{t("consent.b2", { amount: dollars(dailyCostLimit) })}</li>
              <li>{t("consent.b3")}</li>
            </ul>
          </div>
        </ResponsiveDialogBody>
        <FormFooter
          cancelLabel={t("consent.cancel")}
          submitLabel={again ? t("consent.agreeAgain") : t("consent.agree")}
          loading={pending}
          onSubmit={onAgree}
        />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
