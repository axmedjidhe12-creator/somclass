import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useLogoutMutation } from "@/features/auth/api/authApiSlice";
import { lastLoginPath, logOut } from "@/features/auth/store/authSlice";
import { ChangePasswordForm } from "@/features/profile/components/ChangePasswordForm";
import { LanguageSwitch } from "@/components/language-switch";
import { Button } from "@/components/ui/button";

export default function ChangePasswordPage() {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [logout] = useLogoutMutation();

  const handleLogout = async () => {
    await logout();
    dispatch(logOut());
    navigate(lastLoginPath(), { replace: true });
  };

  return (
    <div className="flex min-h-svh flex-col bg-muted/40 p-4">
      <div className="flex justify-end">
        <LanguageSwitch />
      </div>
      <div className="m-auto flex w-full max-w-lg flex-col gap-4 py-6">
        <div className="text-center">
          <h1 className="text-2xl font-bold">{t("auth.choosePassword")}</h1>
          <p className="text-sm text-muted-foreground">{t("auth.choosePasswordHint")}</p>
        </div>
        <ChangePasswordForm onChanged={() => navigate("/dashboard", { replace: true })} />
        <Button variant="ghost" onClick={handleLogout}>
          {t("auth.logout")}
        </Button>
      </div>
    </div>
  );
}
