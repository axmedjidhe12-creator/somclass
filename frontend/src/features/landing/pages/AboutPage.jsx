import { useTranslation } from "react-i18next";
import { useAppName } from "@/hooks/useBranding";
import ContentPage from "../components/ContentPage";

export default function AboutPage() {
  const { t } = useTranslation();
  const appName = useAppName();

  return (
    <ContentPage title={t("landing.aboutTitle", { appName })} subtitle={t("landing.aboutSubtitle")}>
      <p>{t("landing.about1", { appName })}</p>
      <p>{t("landing.about2")}</p>
    </ContentPage>
  );
}
