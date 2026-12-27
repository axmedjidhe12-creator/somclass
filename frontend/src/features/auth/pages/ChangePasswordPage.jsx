import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AccountSetup } from "@/features/auth/components/AccountSetup";
import { ChangePasswordForm } from "@/features/profile/components/ChangePasswordForm";

export default function ChangePasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <AccountSetup title={t("auth.choosePassword")} hint={t("auth.choosePasswordHint")}>
      <ChangePasswordForm onChanged={() => navigate("/dashboard", { replace: true })} />
    </AccountSetup>
  );
}
