import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CalendarDays, CircleAlert, HandCoinsIcon, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useMoney } from "@/features/fees/components/useMoney";
import { usePermissions } from "@/hooks/usePermissions";

// Whole class names, so that Tailwind finds them.
const ICON_TONES = {
  emerald: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
  indigo: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300",
  amber: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
  rose: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300",
};

/** One sum of money, as a card with its icon. */
function MoneyCard({ label, value, icon: Icon, tone }) {
  const money = useMoney();
  return (
    <Card className="flex-row items-start justify-between gap-3 px-4">
      <dl className="flex min-w-0 flex-col gap-1">
        <dt className="text-sm text-muted-foreground">{label}</dt>
        <dd className="text-2xl font-bold tabular-nums">{money(value)}</dd>
      </dl>
      <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${ICON_TONES[tone]}`} aria-hidden="true">
        <Icon className="size-5" />
      </span>
    </Card>
  );
}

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
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(15rem,100%),1fr))]">
        <MoneyCard label={t("fees.collectedToday")} value={fees.collected_today} icon={HandCoinsIcon} tone="emerald" />
        <MoneyCard label={t("fees.collectedMonth")} value={fees.collected_month} icon={CalendarDays} tone="indigo" />
        <MoneyCard label={t("fees.owed")} value={fees.outstanding} icon={Wallet} tone="amber" />
        <MoneyCard label={t("fees.overdue")} value={fees.overdue} icon={CircleAlert} tone="rose" />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {period ? (
          <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
            <p className="text-sm font-medium">{period.name}</p>
            <Progress value={(Number(period.paid) / Number(period.net)) * 100} aria-label={period.name} />
            <p className="text-sm text-muted-foreground">
              {t("fees.collectedOf", { paid: money(period.paid), net: money(period.net) })}
            </p>
          </div>
        ) : null}
        {late.length ? (
          <div className="overflow-hidden rounded-xl border bg-card">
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
