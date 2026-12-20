import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { EyeIcon, PencilIcon, PlusIcon } from "lucide-react";
import { roleLabel } from "@/i18n";
import { formatDateTime } from "@/lib/format";
import { AsyncContent } from "@/components/common/AsyncContent";
import { DataTable } from "@/components/common/DataTable";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { RowActions } from "@/components/common/RowActions";
import { UserAvatar } from "@/components/common/UserAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Phone } from "@/features/messages/components/MessageButton";
import { useGetUsersQuery } from "@/features/users/api/usersApiSlice";
import { useUserActions } from "@/features/users/components/useUserActions";
import { usePermissions } from "@/hooks/usePermissions";

export default function UsersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const query = useGetUsersQuery();
  const { canAccess } = usePermissions();
  const { actionsFor, dialogs } = useUserActions();

  const columns = [
    {
      accessorKey: "full_name",
      header: t("form.name"),
      cell: ({ row: { original: user } }) => (
        <Link to={`/users/${user.id}`} className="flex items-center gap-3 font-medium hover:underline">
          <UserAvatar name={user.full_name} src={user.img_url} className="size-8" fallbackClassName="text-xs" />
          {user.full_name}
        </Link>
      ),
    },
    { accessorKey: "username", header: t("form.username") },
    {
      accessorKey: "phone",
      header: t("form.phone"),
      cell: ({ row: { original: user } }) => (
        <Phone phone={user.phone} message={{ title: user.full_name, user_id: user.id }} />
      ),
    },
    {
      id: "role",
      accessorFn: (user) => roleLabel(user.role_key, user.role),
      header: t("users.role"),
      meta: { printValue: (user) => roleLabel(user.role_key, user.role) },
      cell: ({ getValue }) => <Badge variant="secondary">{getValue() || t("users.noRole")}</Badge>,
    },
    {
      id: "status",
      accessorFn: (user) => t(user.active ? "common.active" : "common.inactive"),
      header: t("users.status"),
      meta: { printValue: (user) => t(user.active ? "common.active" : "common.inactive") },
      cell: ({ row, getValue }) => (
        <Badge variant={row.original.active ? "outline" : "destructive"}>{getValue()}</Badge>
      ),
    },
    {
      accessorKey: "last_login_at",
      header: t("users.lastLogin"),
      meta: { printValue: (user) => formatDateTime(user.last_login_at) || t("users.never") },
      cell: ({ getValue }) => formatDateTime(getValue()) || t("users.never"),
    },
    {
      id: "actions",
      header: () => <span className="sr-only">{t("common.actions")}</span>,
      enableHiding: false,
      cell: ({ row: { original: user } }) => (
        <RowActions
          actions={[
            { label: t("common.viewDetails"), icon: EyeIcon, onSelect: () => navigate(`/users/${user.id}`) },
            canAccess(["Edit Users"]) && {
              label: t("common.edit"),
              icon: PencilIcon,
              onSelect: () => navigate(`/users/${user.id}/edit`),
            },
            ...actionsFor(user),
          ]}
        />
      ),
    },
  ];

  return (
    <PageContainer variant="full">
      <PageHeader title={t("users.title")} description={t("users.subtitle")}>
        {canAccess(["Add Users"]) ? (
          <Button nativeButton={false} render={<Link to="/users/new" />}>
            <PlusIcon />
            {t("users.new")}
          </Button>
        ) : null}
      </PageHeader>
      <AsyncContent query={query}>
        {(users) => (
          <DataTable
            columns={columns}
            data={users}
            searchPlaceholder={t("users.search")}
            emptyMessage={t("users.empty")}
            printTitle={t("users.title")}
          />
        )}
      </AsyncContent>
      {dialogs}
    </PageContainer>
  );
}
