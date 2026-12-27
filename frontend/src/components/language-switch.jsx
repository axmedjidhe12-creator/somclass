import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { LanguagesIcon } from "lucide-react";
import { useUpdateProfileMutation } from "@/features/auth/api/authApiSlice";
import { selectCurrentUser, setupPath } from "@/features/auth/store/authSlice";
import { LANGUAGES } from "@/i18n";
import { Button } from "@/components/ui/button";

/** Switches between Somali and English, and remembers it on the account. */
export function LanguageSwitch() {
  const { t, i18n } = useTranslation();
  const user = useSelector(selectCurrentUser);
  const [updateProfile] = useUpdateProfileMutation();
  const next = LANGUAGES.find(({ code }) => code !== i18n.language);

  const change = () => {
    i18n.changeLanguage(next.code);
    if (user && !setupPath(user)) updateProfile({ language: next.code });
  };

  return (
    <Button variant="outline" onClick={change} lang={next.code} aria-label={`${t("common.language")}: ${next.label}`}>
      <LanguagesIcon />
      {next.label}
    </Button>
  );
}
