import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { DoorOpen, GraduationCap, Presentation, School, UserCheck, UserX } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { NoActiveYear } from "@/features/academics/components/NoActiveYear";
import { LatestAnnouncements } from "@/features/announcements/components/LatestAnnouncements";
import { selectCurrentUser } from "@/features/auth/store/authSlice";
import { useGetDashboardOverviewQuery } from "@/features/dashboard/api/dashboardApiSlice";
import { Family } from "@/features/dashboard/components/Family";
import { FeeOverview } from "@/features/dashboard/components/FeeOverview";
import { Grid, InfoCard } from "@/features/dashboard/components/InfoCard";
import { SchoolDay, TeacherDay } from "@/features/dashboard/components/Today";
import { usePermissions } from "@/hooks/usePermissions";

// Labels in i18n, dashboard
const STATS = [
  { key: "schools", icon: School, path: "/platform/schools" },
  { key: "active_schools", icon: School, path: "/platform/schools" },
  { key: "students", icon: GraduationCap, path: "/students" },
  { key: "without_class", icon: UserX, path: "/students" },
  { key: "teachers", icon: Presentation, path: "/users" },
  { key: "classes", icon: DoorOpen, path: "/academics/classes" },
  // The platform may count users, but has no list of them all.
  { key: "active_users", icon: UserCheck },
];

export default function DashboardPage() {
  const { t } = useTranslation();
  const user = useSelector(selectCurrentUser);
  const { canAccess } = usePermissions();
  const query = useGetDashboardOverviewQuery(undefined, { refetchOnMountOrArgChange: true });
  const scope = query.data?.scope;

  return (
    <PageContainer variant="full">
      <PageHeader
        title={t("dashboard.greeting", { name: user.first_name })}
        description={scope ? t(`dashboard.${scope}`, { school: user.school?.name }) : null}
      />
      <AsyncContent query={query}>
        {({ stats, year, term, fees, students, attendance, grades_missing: missing }) => (
          <>
            {year ? <p className="text-sm text-muted-foreground">{[year, term].filter(Boolean).join(" · ")}</p> : null}
            {user.school && !year && canAccess(["academics.years.manage"]) ? <NoActiveYear /> : null}
            {user.school && canAccess(["announcements.view"]) ? <LatestAnnouncements /> : null}
            {scope === "user" ? null : (
              <Grid>
                {STATS.filter(({ key }) => stats[key] !== undefined).map(({ key, icon, path }) => (
                  <InfoCard key={key} to={path} icon={icon} label={t(`dashboard.${key}`)}>
                    {stats[key]}
                  </InfoCard>
                ))}
              </Grid>
            )}
            {scope === "school" ? <SchoolDay attendance={attendance} missing={missing} /> : null}
            {fees ? <FeeOverview fees={fees} /> : null}
            {students ? (
              <Family students={students} view={canAccess(["self.children.view"]) ? "children" : "record"} />
            ) : null}
            {scope === "user" && !students ? <TeacherDay attendance={attendance} missing={missing} /> : null}
          </>
        )}
      </AsyncContent>
    </PageContainer>
  );
}
