import { useTranslation } from "react-i18next";
import { useAppName } from "@/hooks/useBranding";
import ContentPage from "../components/ContentPage";

export default function TermsPage() {
  const { t } = useTranslation();
  const appName = useAppName();

  return (
    <ContentPage
      title="Terms of Service"
      subtitle="The rules for using our platform."
    >
      {t("landing.legalEnglishOnly") ? (
        <p className="rounded-lg border p-3 text-sm">{t("landing.legalEnglishOnly")}</p>
      ) : null}
      <p>
        These Terms of Service govern your use of {appName}. By accessing or
        using the platform, you agree to be bound by these terms.
      </p>

      <div>
        <h2>Using the Platform</h2>
        <p>
          You must provide accurate information and use {appName} only for the
          lawful administration of your school.
        </p>
      </div>

      <div>
        <h2>School Data</h2>
        <p>
          Schools decide who receives an account and are responsible for the
          student, parent and staff information they enter.
        </p>
      </div>

      <div>
        <h2>Account Responsibility</h2>
        <p>
          You are responsible for maintaining the confidentiality of your account
          credentials and for all activity under your account.
        </p>
      </div>

      <div>
        <h2>Changes to These Terms</h2>
        <p>
          We may update these terms from time to time. Continued use of the
          platform after changes take effect constitutes acceptance of the
          revised terms.
        </p>
      </div>
    </ContentPage>
  );
}
