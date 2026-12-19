import { useTranslation } from "react-i18next";
import { useAppName } from "@/hooks/useBranding";
import ContentPage from "../components/ContentPage";

export default function PrivacyPage() {
  const { t } = useTranslation();
  const appName = useAppName();

  return (
    <ContentPage
      title="Privacy Policy"
      subtitle="How we collect, use, and protect your information."
    >
      {t("landing.legalEnglishOnly") ? (
        <p className="rounded-lg border p-3 text-sm">{t("landing.legalEnglishOnly")}</p>
      ) : null}
      <p>
        This Privacy Policy explains how {appName} handles the personal
        information you provide when using our platform. By using {appName}, you
        agree to the practices described here.
      </p>

      <div>
        <h2>Information We Collect</h2>
        <p>
          We store the information a school enters to run its work: names and
          contact details of students, parents and staff, and records of fees,
          attendance and grades.
        </p>
      </div>

      <div>
        <h2>How We Use Your Information</h2>
        <p>
          The information is used to provide the service to the school that
          entered it. Each school can see only its own records.
        </p>
      </div>

      <div>
        <h2>Data Protection</h2>
        <p>
          We apply reasonable technical and organizational measures to protect
          your data. We never sell your personal information to third parties.
        </p>
      </div>

      <div>
        <h2>Your Rights</h2>
        <p>
          You may request access to, correction of, or deletion of your personal
          data by contacting your school or our support team.
        </p>
      </div>
    </ContentPage>
  );
}
