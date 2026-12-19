import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { useBands } from "@/features/grading/hooks/useBands";
import { cn } from "@/lib/utils";

const VARIANTS = { missing: "outline", draft: "secondary", submitted: "default", published: "outline" };

export function SheetStatus({ status }) {
  const { t } = useTranslation();
  return (
    <Badge variant={VARIANTS[status]} className={status === "published" ? "border-transparent bg-emerald-700 text-white" : null}>
      {t(`grades.status.${status}`)}
    </Badge>
  );
}

/** A total out of 100 with its name, e.g. "84.5 Very good". Red below the pass mark. */
export function Total({ total, complete, scale, className }) {
  const bands = useBands(scale);
  if (total === null) return <span className="text-muted-foreground">—</span>;
  return (
    <span className={cn("inline-flex flex-wrap items-baseline gap-x-2", className)}>
      <b className={cn("font-semibold tabular-nums", complete ? total < scale.pass_mark && "text-destructive" : "text-muted-foreground")}>
        {total}
      </b>
      {/* Half of the scores says nothing yet about the grade */}
      {complete ? (
        <span className="text-xs text-muted-foreground">{bands.find(({ min }) => total >= min)?.label}</span>
      ) : null}
    </span>
  );
}
