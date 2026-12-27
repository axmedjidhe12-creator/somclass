import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/usePermissions";

/** The first step of every school: without an academic year nothing else works. */
export function NoActiveYear() {
  const { t } = useTranslation();
  const { canAccess } = usePermissions();

  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border bg-card p-8 text-center">
      <p className="text-muted-foreground">{t("errors.NO_ACTIVE_YEAR")}</p>
      {canAccess(["academics.years.manage"]) ? (
        <Button nativeButton={false} render={<Link to="/academics/years" />}>
          {t("nav.years")}
        </Button>
      ) : null}
    </div>
  );
}
