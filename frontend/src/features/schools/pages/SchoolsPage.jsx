import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { EyeIcon, PencilIcon, PlusIcon } from "lucide-react";
import { formatDate, formatDateTime } from "@/lib/format";
import { AsyncContent } from "@/components/common/AsyncContent";
import { DataTable } from "@/components/common/DataTable";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { RowActions } from "@/components/common/RowActions";
import { Button } from "@/components/ui/button";
import { useGetSchoolsQuery } from "@/features/schools/api/schoolsApiSlice";
import { SchoolStatus } from "@/features/schools/components/SchoolStatus";
import { usePermissions } from "@/hooks/usePermissions";

export default function SchoolsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const query = useGetSchoolsQuery();
  const { canAccess } = usePermissions();
  const canManage = canAccess(["platform.schools.manage"]);
  const usersLabel = (school) => t("schools.activeUsers", { active: school.active_users, total: school.users });

  const columns = [
    {
      accessorKey: "full_name",
      header: t("schools.name"),
      cell: ({ row: { original: school } }) => (
        <Link to={`/platform/schools/${school.id}`} className="font-medium hover:underline">
          {school.full_name}
        </Link>
      ),
    },
    {
      accessorKey: "code",
      header: t("schools.code"),
      cell: ({ getValue }) => <code className="font-semibold">{getValue()}</code>,
    },
    {
      id: "status",
      accessorFn: ({ status }) => t(`schools.${status}`),
      header: t("schools.status"),
      meta: { printValue: ({ status }) => t(`schools.${status}`) },
      cell: ({ row }) => <SchoolStatus status={row.original.status} />,
    },
    {
      accessorKey: "active_users",
      header: t("schools.users"),
      meta: { printValue: usersLabel },
      cell: ({ row }) => usersLabel(row.original),
    },
    {
      accessorKey: "last_activity_at",
      header: t("schools.lastActivity"),
      meta: { printValue: (school) => formatDateTime(school.last_activity_at) },
      cell: ({ getValue }) => formatDateTime(getValue()) || "—",
    },
    {
      accessorKey: "createdAt",
      header: t("schools.created"),
      meta: { printValue: (school) => formatDate(school.createdAt) },
      cell: ({ getValue }) => formatDate(getValue()),
    },
    {
      id: "actions",
      header: () => <span className="sr-only">{t("common.actions")}</span>,
      enableHiding: false,
      cell: ({ row: { original: school } }) => (
        <RowActions
          actions={[
            {
              label: t("common.viewDetails"),
              icon: EyeIcon,
              onSelect: () => navigate(`/platform/schools/${school.id}`),
            },
            canManage && {
              label: t("common.edit"),
              icon: PencilIcon,
              onSelect: () => navigate(`/platform/schools/${school.id}/edit`),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <PageContainer variant="full">
      <PageHeader title={t("schools.title")} description={t("schools.subtitle")}>
        {canManage ? (
          <Button nativeButton={false} render={<Link to="/platform/schools/new" />}>
            <PlusIcon />
            {t("schools.new")}
          </Button>
        ) : null}
      </PageHeader>
      <AsyncContent query={query}>
        {(schools) => (
          <DataTable
            columns={columns}
            data={schools}
            searchPlaceholder={t("schools.search")}
            emptyMessage={t("schools.empty")}
            printTitle={t("schools.title")}
          />
        )}
      </AsyncContent>
    </PageContainer>
  );
}
