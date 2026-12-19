import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { School, UserCheck, Users } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { selectCurrentUser } from "@/features/auth/store/authSlice";
import { useGetDashboardOverviewQuery } from "@/features/dashboard/api/dashboardApiSlice";

// Labels in i18n, dashboard
const STATS = [
  { key: "schools", icon: School },
  { key: "active_schools", icon: School },
  { key: "users", icon: Users },
  { key: "active_users", icon: UserCheck },
];

export default function DashboardPage() {
  const { t } = useTranslation();
  const user = useSelector(selectCurrentUser);
  const query = useGetDashboardOverviewQuery();
  const scope = query.data?.scope;

  return (
    <PageContainer variant="full">
      <PageHeader
        title={t("dashboard.greeting", { name: user.first_name })}
        description={scope ? t(`dashboard.${scope}`, { school: user.school?.name }) : null}
      />
      <AsyncContent query={query}>
        {({ stats = {} }) => (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {STATS.filter(({ key }) => stats[key] !== undefined).map(({ key, icon: Icon }) => (
              <Card key={key}>
                <CardHeader>
                  <CardDescription className="flex items-center gap-2">
                    <Icon className="size-4" />
                    {t(`dashboard.${key}`)}
                  </CardDescription>
                  <CardTitle className="text-3xl font-semibold tabular-nums">{stats[key]}</CardTitle>
                </CardHeader>
              </Card>
            ))}
          </div>
        )}
      </AsyncContent>
    </PageContainer>
  );
}
