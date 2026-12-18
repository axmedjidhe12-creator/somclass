import { useSelector } from "react-redux";
import { School, UserCheck, Users } from "lucide-react";

import { selectCurrentUser } from "@/features/auth/store/authSlice";
import { useGetDashboardOverviewQuery } from "@/features/dashboard/api/dashboardApiSlice";
import { ErrorAlert } from "@/components/error-alert";
import { PageContainer } from "@/components/common/PageContainer";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const STATS = [
  { key: "schools", label: "Schools", icon: School },
  { key: "users", label: "Users", icon: Users },
  { key: "active_users", label: "Active users", icon: UserCheck },
];

const SUBTITLES = {
  platform: "Platform overview",
  school: "School overview",
};

export default function DashboardPage() {
  const user = useSelector(selectCurrentUser);
  const { data, isLoading, isError } = useGetDashboardOverviewQuery();
  const stats = STATS.filter(({ key }) => data?.stats?.[key] !== undefined);

  return (
    <PageContainer variant="full">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          Welcome back, {user?.first_name} {user?.last_name}.{" "}
          {SUBTITLES[data?.scope]}
        </p>
      </div>

      {isError || data?.error ? (
        <ErrorAlert
          title="Failed to load dashboard"
          description="Check your connection and try again."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {isLoading
            ? STATS.map(({ key }) => <Skeleton key={key} className="h-24" />)
            : stats.map(({ key, label, icon: Icon }) => (
                <Card key={key}>
                  <CardHeader>
                    <CardDescription className="flex items-center gap-2">
                      <Icon className="size-4" />
                      {label}
                    </CardDescription>
                    <CardTitle className="text-3xl font-semibold tabular-nums">
                      {data.stats[key]}
                    </CardTitle>
                  </CardHeader>
                </Card>
              ))}
        </div>
      )}
    </PageContainer>
  );
}
