import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AccountSetup } from "@/features/auth/components/AccountSetup";
import { ContentPanel } from "@/components/common/ContentPanel";
import { TwoFactorSettings } from "@/features/profile/components/TwoFactorSettings";

/** For a platform account that must turn it on before anything else. */
export default function TwoFactorPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <AccountSetup title={t("twoFactor.title")} hint={t("twoFactor.requiredHint")}>
      <ContentPanel>
        <TwoFactorSettings onDone={() => navigate("/dashboard", { replace: true })} />
      </ContentPanel>
    </AccountSetup>
  );
}
