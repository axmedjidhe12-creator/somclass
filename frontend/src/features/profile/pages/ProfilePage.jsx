import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { ContentPanel } from "@/components/common/ContentPanel";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { selectCurrentUser } from "@/features/auth/store/authSlice";
import { ChangePasswordForm } from "@/features/profile/components/ChangePasswordForm";
import { TwoFactorSettings } from "@/features/profile/components/TwoFactorSettings";
import { UserSummary } from "@/features/users/components/UserSummary";

export default function ProfilePage() {
  const { t } = useTranslation();
  const user = useSelector(selectCurrentUser);

  return (
    <PageContainer>
      <PageHeader title={t("profile.title")} description={t("profile.subtitle")} />
      <ContentPanel title={t("nav.account")}>
        <UserSummary user={user} />
      </ContentPanel>
      <ContentPanel title={t("profile.security")}>
        <ChangePasswordForm />
      </ContentPanel>
      {user.two_factor ? (
        <ContentPanel title={t("twoFactor.title")}>
          <TwoFactorSettings />
        </ContentPanel>
      ) : null}
    </PageContainer>
  );
}
