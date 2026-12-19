import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { KeyRoundIcon } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import { ContentPanel } from "@/components/common/ContentPanel";
import { DetailRow } from "@/components/common/DetailRow";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/usePermissions";

/** The login of a student or parent: whether there is one, and its password. */
export function LoginPanel({ login, onIssue, disabled }) {
  const { t } = useTranslation();
  const { canAccess } = usePermissions();

  return (
    <ContentPanel title={t("login.title")}>
      {login ? (
        <div className="mb-4">
          <DetailRow label={t("auth.identifier")} value={login.phone || login.username} />
          <DetailRow label={t("users.lastLogin")} value={formatDateTime(login.last_login_at) || t("users.never")} />
          {login.active ? null : <Badge variant="destructive">{t("common.inactive")}</Badge>}
        </div>
      ) : (
        <p className="mb-4 text-sm text-muted-foreground">{t("login.none")}</p>
      )}
      <div className="flex flex-wrap gap-2">
        {onIssue ? (
          <Button variant="outline" onClick={onIssue} disabled={disabled}>
            <KeyRoundIcon />
            {t(login ? "users.resetPassword" : "login.create")}
          </Button>
        ) : null}
        {login && canAccess(["View Users"]) ? (
          <Button variant="ghost" nativeButton={false} render={<Link to={`/users/${login.id}`} />}>
            {t("login.manage")}
          </Button>
        ) : null}
      </div>
    </ContentPanel>
  );
}
