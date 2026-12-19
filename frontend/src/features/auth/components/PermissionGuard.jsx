import { useTranslation } from "react-i18next";
import { ErrorAlert } from "@/components/error-alert";
import { usePermissions } from "@/hooks/usePermissions";

/** Shows its page to users who hold any of the permissions. */
export default function PermissionGuard({ permissions, children }) {
  const { t } = useTranslation();
  const { canAccess } = usePermissions();

  if (canAccess(permissions)) return children;
  return <ErrorAlert title={t("auth.denied")} description={t("auth.deniedHint")} />;
}
