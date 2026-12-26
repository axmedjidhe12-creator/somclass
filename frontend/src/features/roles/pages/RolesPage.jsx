import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { EyeIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { roleLabel } from "@/i18n";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { DataTable } from "@/components/common/DataTable";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { RowActions } from "@/components/common/RowActions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useDeleteRoleMutation, useGetRolesQuery } from "@/features/roles/api/rolesApiSlice";
import { useApiAction } from "@/hooks/useApiAction";
import { usePermissions } from "@/hooks/usePermissions";

const typeOf = ({ system, shared }) => (system ? "roles.builtIn" : shared ? "roles.sharedCustom" : "roles.custom");

export default function RolesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const run = useApiAction();
  const { canAccess, isSuperAdmin } = usePermissions();
  const query = useGetRolesQuery();
  const [deleteRole] = useDeleteRoleMutation();
  const [toDelete, setToDelete] = useState(null);

  const columns = [
    {
      id: "role",
      accessorFn: ({ key, role }) => roleLabel(key, role),
      header: t("roles.name"),
      meta: { printValue: ({ key, role }) => roleLabel(key, role) },
      cell: ({ row: { original: role }, getValue }) => (
        <Link to={`/roles/${role.id}`} className="flex items-center gap-3 font-medium hover:underline">
          <span className="size-4 shrink-0 rounded-full border" style={{ backgroundColor: role.color }} />
          {getValue()}
        </Link>
      ),
    },
    {
      id: "users",
      // On the platform: everyone with the role, in every school
      accessorFn: ({ users, user_count: count }) => count ?? users.length,
      header: t("roles.users"),
      meta: { printValue: ({ users, user_count: count }) => count ?? users.length },
      cell: ({ getValue }) => <Badge variant="secondary">{getValue()}</Badge>,
    },
    {
      id: "type",
      accessorFn: (role) => t(typeOf(role)),
      header: t("roles.type"),
      meta: { printValue: (role) => t(typeOf(role)) },
      cell: ({ getValue }) => <Badge variant="outline">{getValue()}</Badge>,
    },
    {
      id: "actions",
      header: () => <span className="sr-only">{t("common.actions")}</span>,
      enableHiding: false,
      cell: ({ row: { original: role } }) => (
        <RowActions
          actions={[
            { label: t("common.viewDetails"), icon: EyeIcon, onSelect: () => navigate(`/roles/${role.id}`) },
            role.editable && {
                label: t("common.edit"),
                icon: PencilIcon,
                onSelect: () => navigate(`/roles/${role.id}/edit`),
              },
            role.editable &&
              !role.system && {
                label: t("common.delete"),
                icon: Trash2Icon,
                destructive: true,
                onSelect: () => setToDelete(role),
              },
          ]}
        />
      ),
    },
  ];

  return (
    <PageContainer variant="full">
      <PageHeader title={t("roles.title")} description={t("roles.subtitle")}>
        {isSuperAdmin && canAccess(["Add Role"]) ? (
          <Button nativeButton={false} render={<Link to="/roles/new" />}>
            <PlusIcon />
            {t("roles.new")}
          </Button>
        ) : null}
      </PageHeader>
      <AsyncContent query={query}>
        {(roles) => (
          <DataTable
            columns={columns}
            data={roles}
            searchPlaceholder={t("roles.search")}
            printTitle={t("roles.title")}
          />
        )}
      </AsyncContent>
      {toDelete ? (
        <ConfirmDialog
          title={t("roles.deleteTitle", { name: toDelete.role })}
          description={t("roles.deleteHint")}
          confirmLabel={t("common.delete")}
          destructive
          onConfirm={() => run(deleteRole({ id: toDelete.id }), t("common.saved"))}
          onClose={() => setToDelete(null)}
        />
      ) : null}
    </PageContainer>
  );
}
