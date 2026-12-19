import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeftIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PageHeader({ title, description, backTo, children }) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="text-muted-foreground">{description}</p> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {backTo ? (
          <Button variant="outline" nativeButton={false} render={<Link to={backTo} />}>
            <ArrowLeftIcon />
            {t("common.back")}
          </Button>
        ) : null}
        {children}
      </div>
    </div>
  );
}
