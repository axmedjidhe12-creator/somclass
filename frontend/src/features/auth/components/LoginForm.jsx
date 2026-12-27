import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/i18n";
import { useLoginMutation } from "@/features/auth/api/authApiSlice";
import { ErrorAlert } from "@/components/error-alert";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

const CODE_KEY = "somclass_school_code";

/** Sign-in for school users, or with `platform` for the SOMclass team. */
export function LoginForm({ platform = false }) {
  const { t } = useTranslation();
  const [login, { isLoading, error, reset }] = useLoginMutation();
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({
    // Remembered on this device, so users type it only once.
    schoolCode: localStorage.getItem(CODE_KEY) ?? "",
    identifier: "",
    password: "",
    code: "",
  });
  // The password was right and the account has a second step
  const [askCode, setAskCode] = useState(false);

  const bind = (id) => ({
    id,
    value: form[id],
    onChange: (event) => setForm((previous) => ({ ...previous, [id]: event.target.value })),
    autoCapitalize: "none",
    required: true,
  });

  // On success RequireGuest sees the new session and opens the app.
  const handleSubmit = async (event) => {
    event.preventDefault();
    const { schoolCode, identifier, password, code } = form;
    const result = await login(
      platform
        ? { platform, identifier, password, ...(askCode && { code }) }
        : { schoolCode, identifier, password }
    );
    if (!result.data) return;
    if (result.data.two_factor_required) {
      setAskCode(true);
      return;
    }
    if (!platform) localStorage.setItem(CODE_KEY, result.data.user.school.code);
    toast.success(t("auth.welcome", { name: result.data.user.first_name }));
  };

  const failure = error ? <ErrorAlert title={t("auth.loginFailed")} description={errorMessage(error)} /> : null;

  if (askCode) {
    const goBack = () => {
      setForm((previous) => ({ ...previous, password: "", code: "" }));
      setAskCode(false);
      reset();
    };
    return (
      <form onSubmit={handleSubmit}>
        <FieldGroup>
          <div className="flex flex-col items-center gap-1 text-center">
            <h1 className="text-2xl font-bold">{t("twoFactor.loginTitle")}</h1>
            <p className="text-sm text-balance text-muted-foreground">{t("twoFactor.loginSubtitle")}</p>
          </div>
          <Field>
            <FieldLabel htmlFor="code">{t("twoFactor.code")}</FieldLabel>
            <Input
              {...bind("code")}
              autoFocus
              autoComplete="one-time-code"
              placeholder={t("twoFactor.codePlaceholder")}
              className="h-10"
            />
          </Field>
          {failure}
          <Button type="submit" className="h-10" disabled={isLoading}>
            {isLoading ? <Spinner /> : t("auth.signIn")}
          </Button>
          <Button type="button" variant="ghost" onClick={goBack}>
            {t("common.back")}
          </Button>
        </FieldGroup>
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <FieldGroup>
        <div className="flex flex-col items-center gap-1 text-center">
          <h1 className="text-2xl font-bold">{t(platform ? "auth.platformTitle" : "auth.loginTitle")}</h1>
          <p className="text-sm text-balance text-muted-foreground">
            {t(platform ? "auth.platformSubtitle" : "auth.loginSubtitle")}
          </p>
        </div>
        {platform ? null : (
          <Field>
            <FieldLabel htmlFor="schoolCode">{t("auth.schoolCode")}</FieldLabel>
            <Input
              {...bind("schoolCode")}
              autoCapitalize="characters"
              autoComplete="organization"
              placeholder={t("auth.schoolCodePlaceholder")}
              className="h-10 uppercase placeholder:normal-case"
            />
          </Field>
        )}
        <Field>
          <FieldLabel htmlFor="identifier">{t("auth.identifier")}</FieldLabel>
          <Input {...bind("identifier")} autoComplete="username" className="h-10" />
        </Field>
        <Field>
          <FieldLabel htmlFor="password">{t("auth.password")}</FieldLabel>
          <div className="relative">
            <Input
              {...bind("password")}
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              className="h-10 pr-11"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute top-1/2 right-1 -translate-y-1/2"
              onClick={() => setShowPassword((shown) => !shown)}
              aria-label={t(showPassword ? "auth.hidePassword" : "auth.showPassword")}
            >
              {showPassword ? <EyeOffIcon /> : <EyeIcon />}
            </Button>
          </div>
        </Field>
        {failure}
        <Button type="submit" className="h-10" disabled={isLoading}>
          {isLoading ? <Spinner /> : t("auth.signIn")}
        </Button>
        {platform ? null : (
          <p className="text-center text-sm text-muted-foreground">{t("auth.forgot")}</p>
        )}
        <Link
          to={platform ? "/auth/login" : "/platform/login"}
          className="text-center text-sm underline underline-offset-4"
        >
          {t(platform ? "auth.toSchoolLogin" : "auth.toPlatformLogin")}
        </Link>
      </FieldGroup>
    </form>
  );
}
