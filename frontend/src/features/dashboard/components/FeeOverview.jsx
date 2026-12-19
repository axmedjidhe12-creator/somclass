import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { HandCoinsIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Figures } from "@/features/fees/components/feeUi";
import { useMoney } from "@/features/fees/components/useMoney";
import { usePermissions } from "@/hooks/usePermissions";

/** Money on the dashboard. `fees` as in the API's feeOverview. */
export function FeeOverview({ fees }) {
  const { t } = useTranslation();
  const money = useMoney();
  const { canAccess } = usePermissions();
  const { period, top_overdue: late } = fees;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{t("nav.fees")}</h2>
        {canAccess(["fees.payments.create"]) ? (
          <Button nativeButton={false} render={<Link to="/fees/payments/new" />}>
            <HandCoinsIcon />
            {t("nav.newPayment")}
          </Button>
        ) : null}
      </div>
      <Figures
        figures={[
          { label: t("fees.collectedToday"), value: fees.collected_today, strong: true },
          { label: t("fees.collectedMonth"), value: fees.collected_month },
          { label: t("fees.owed"), value: fees.outstanding },
          { label: t("fees.overdue"), value: fees.overdue },
        ]}
      />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {period ? (
          <div className="flex flex-col gap-3 rounded-lg border p-4">
            <p className="text-sm font-medium">{period.name}</p>
            <Progress value={(Number(period.paid) / Number(period.net)) * 100} aria-label={period.name} />
            <p className="text-sm text-muted-foreground">
              {t("fees.collectedOf", { paid: money(period.paid), net: money(period.net) })}
            </p>
          </div>
        ) : null}
        {late.length ? (
          <div className="overflow-hidden rounded-lg border">
            <div className="flex items-center justify-between border-b bg-muted/50 px-4 py-2 text-sm">
              <h3 className="font-semibold">{t("fees.latest")}</h3>
              <Link to="/fees/outstanding" className="underline underline-offset-4">
                {t("fees.seeAll")}
              </Link>
            </div>
            <ul className="divide-y">
              {late.map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
                  <Link to={`/students/${row.id}/fees`} className="font-medium hover:underline">
                    {row.full_name}
                    <span className="block text-xs font-normal text-muted-foreground">
                      {row.class_name ?? t("students.withoutClass")}
                    </span>
                  </Link>
                  <span className="flex items-center gap-2 whitespace-nowrap tabular-nums">
                    {money(row.overdue)}
                    <Badge variant="secondary">{t("fees.months", { count: row.overdue_periods })}</Badge>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}
