import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SchemaForm, buildInitialFormData } from "@/components/common/SchemaForm";
import { useChangePasswordMutation } from "@/features/auth/api/authApiSlice";
import { useApiAction } from "@/hooks/useApiAction";

const FIELDS = { currentPassword: {}, newPassword: {}, confirmPassword: {} };

export function ChangePasswordForm({ onChanged }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const [changePassword, { isLoading }] = useChangePasswordMutation();
  const [formData, setFormData] = useState(() => buildInitialFormData(FIELDS));

  const schema = {
    currentPassword: {
      type: "password",
      label: t("auth.currentPassword"),
      autoComplete: "current-password",
      fullWidth: true,
      required: true,
    },
    newPassword: {
      type: "password",
      label: t("auth.newPassword"),
      helperText: t("auth.newPasswordHint"),
      autoComplete: "new-password",
      required: true,
    },
    confirmPassword: {
      type: "confirm_password",
      label: t("auth.confirmPassword"),
      autoComplete: "new-password",
      referName: "newPassword",
      required: true,
    },
  };

  const handleSubmit = async () => {
    const result = await run(
      changePassword({
        currentPassword: formData.currentPassword.value,
        newPassword: formData.newPassword.value,
      }),
      t("auth.passwordChanged")
    );
    if (!result) return;
    setFormData(buildInitialFormData(FIELDS));
    onChanged?.();
  };

  return (
    <SchemaForm
      schema={schema}
      formData={formData}
      setFormData={setFormData}
      onSubmit={handleSubmit}
      submitLabel={t("auth.changePassword")}
      loading={isLoading}
    />
  );
}
