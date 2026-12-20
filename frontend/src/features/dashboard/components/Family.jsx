import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, Grid } from "@/features/dashboard/components/InfoCard";
import { Balance } from "@/features/fees/components/Balance";

/** One fact about a student, opening the page with the rest. 40 px high for thumbs. */
const Line = ({ to, label, children }) => (
  <li>
    <Link to={to} className="flex min-h-10 items-center justify-between gap-4 px-4 py-2 text-sm hover:bg-muted/50">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium tabular-nums">{children}</span>
    </Link>
  </li>
);

/** For parents a card per child, for a student their own. */
export function Family({ students, view }) {
  const { t } = useTranslation();
  if (!students.length) return <Empty>{t(`students.empty.${view}`)}</Empty>;
  return (
    <Grid>
      {students.map(({ id, full_name, class_name, grades, attendance, balance }) => (
        <Card key={id} className="pb-0">
          <CardHeader>
            <CardDescription>{class_name ?? t("students.withoutClass")}</CardDescription>
            <CardTitle className="text-xl">
              <Link to={`/students/${id}`} className="hover:underline">
                {full_name}
              </Link>
            </CardTitle>
          </CardHeader>
          <ul className="divide-y border-t">
            <Line to={`/students/${id}/grades`} label={t("nav.grades")}>
              {grades ? `${grades.average ?? "—"} · ${grades.term}` : t("dashboard.noGradesYet")}
            </Line>
            <Line to={`/students/${id}/attendance`} label={t("nav.attendance")}>
              {attendance.rate === null
                ? "—"
                : `${attendance.rate}% · ${t("attendance.absentTimes", { count: attendance.absent })}`}
            </Line>
            {balance === null ? null : (
              <Line to={`/students/${id}/fees`} label={t("nav.fees")}>
                <Balance value={balance} />
              </Line>
            )}
          </ul>
        </Card>
      ))}
    </Grid>
  );
}
