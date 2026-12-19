import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { DoorOpen, GraduationCap, School, UserCheck, UserX } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useGetClassesQuery } from "@/features/academics/api/academicsApiSlice";
import { NoActiveYear } from "@/features/academics/components/NoActiveYear";
import { selectCurrentUser } from "@/features/auth/store/authSlice";
import { FeeOverview } from "@/features/dashboard/components/FeeOverview";
import { Balance } from "@/features/fees/components/Balance";
import { useGetDashboardOverviewQuery } from "@/features/dashboard/api/dashboardApiSlice";
import { useGetStudentsQuery } from "@/features/students/api/studentsApiSlice";
import { usePermissions } from "@/hooks/usePermissions";

// Labels in i18n, dashboard
const STATS = [
  { key: "schools", icon: School, path: "/platform/schools" },
  { key: "active_schools", icon: School, path: "/platform/schools" },
  { key: "students", icon: GraduationCap, path: "/students" },
  { key: "without_class", icon: UserX, path: "/students" },
  { key: "classes", icon: DoorOpen, path: "/academics/classes" },
  // The platform may count users, but has no list of them all.
  { key: "active_users", icon: UserCheck },
];

function InfoCard({ to, label, icon: Icon, footer, children }) {
  const card = (
    <Card className={to ? "transition-all hover:ring-foreground/20" : null}>
      <CardHeader>
        <CardDescription className="flex items-center gap-2">
          <Icon className="size-4" />
          {label}
        </CardDescription>
        <CardTitle className="text-3xl font-semibold tabular-nums">{children}</CardTitle>
        {footer}
      </CardHeader>
    </Card>
  );
  return to ? <Link to={to}>{card}</Link> : card;
}

const Grid = ({ children }) => <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;
const Empty = ({ children }) => (
  <p className="rounded-lg border p-8 text-center text-muted-foreground">{children}</p>
);

/** For teachers: the classes they teach or lead. */
function MyClasses() {
  const { t } = useTranslation();
  const query = useGetClassesQuery({});
  return (
    <AsyncContent query={query}>
      {(classes) =>
        classes.length ? (
          <Grid>
            {classes.map((item) => (
              <InfoCard
                key={item.id}
                to={`/academics/classes/${item.id}`}
                icon={DoorOpen}
                label={t("classes.studentsTitle", { count: item.students })}
              >
                {item.name}
              </InfoCard>
            ))}
          </Grid>
        ) : (
          <Empty>{t("classes.emptyOwn")}</Empty>
        )
      }
    </AsyncContent>
  );
}

/** For parents their children, for a student their own record. */
function MyStudents({ view, balances }) {
  const { t } = useTranslation();
  const query = useGetStudentsQuery({ status: "all" });
  return (
    <AsyncContent query={query}>
      {({ data }) =>
        data.length ? (
          <Grid>
            {data.map((student) => (
              <InfoCard
                key={student.id}
                to={`/students/${student.id}`}
                icon={GraduationCap}
                label={student.class?.name ?? t("students.withoutClass")}
                footer={balances?.[student.id] ? <Balance value={balances[student.id]} /> : null}
              >
                <span className="text-xl">{student.full_name}</span>
              </InfoCard>
            ))}
          </Grid>
        ) : (
          <Empty>{t(`students.empty.${view}`)}</Empty>
        )
      }
    </AsyncContent>
  );
}

function OwnOverview({ balances }) {
  const { canAccess } = usePermissions();
  if (canAccess(["self.children.view"])) return <MyStudents view="children" balances={balances} />;
  if (canAccess(["self.records.view"])) return <MyStudents view="record" />;
  return canAccess(["academics.classes.view"]) ? <MyClasses /> : null;
}

export default function DashboardPage() {
  const { t } = useTranslation();
  const user = useSelector(selectCurrentUser);
  const { canAccess } = usePermissions();
  const query = useGetDashboardOverviewQuery();
  const scope = query.data?.scope;

  return (
    <PageContainer variant="full">
      <PageHeader
        title={t("dashboard.greeting", { name: user.first_name })}
        description={scope ? t(`dashboard.${scope}`, { school: user.school?.name }) : null}
      />
      <AsyncContent query={query}>
        {({ stats, year, term, fees, balances }) => (
          <>
            {year ? <p className="text-sm text-muted-foreground">{[year, term].filter(Boolean).join(" · ")}</p> : null}
            {user.school && !year && canAccess(["academics.years.manage"]) ? <NoActiveYear /> : null}
            <Grid>
              {STATS.filter(({ key }) => stats[key] !== undefined).map(({ key, icon, path }) => (
                <InfoCard key={key} to={path} icon={icon} label={t(`dashboard.${key}`)}>
                  {stats[key]}
                </InfoCard>
              ))}
            </Grid>
            {fees ? <FeeOverview fees={fees} /> : null}
            {scope === "user" ? <OwnOverview balances={balances} /> : null}
          </>
        )}
      </AsyncContent>
    </PageContainer>
  );
}
