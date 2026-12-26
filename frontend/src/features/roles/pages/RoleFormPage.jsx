import { Navigate, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AsyncContent } from "@/components/common/AsyncContent";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import {
  useCreateRoleMutation,
  useGetRolesQuery,
  useUpdateRoleMutation,
} from "@/features/roles/api/rolesApiSlice";
import { RoleForm } from "@/features/roles/components/RoleForm";
import { useApiAction } from "@/hooks/useApiAction";

export function NewRolePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const run = useApiAction();
  const [createRole, { isLoading }] = useCreateRoleMutation();

  const handleSubmit = async (body) => {
    const result = await run(createRole(body), t("common.saved"));
    if (result) navigate(`/roles/${result.id}`);
  };

  return (
    <PageContainer>
      <PageHeader title={t("roles.new")} backTo="/roles" />
      <RoleForm submitting={isLoading} submitLabel={t("roles.create")} onSubmit={handleSubmit} />
    </PageContainer>
  );
}

export function EditRolePage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const run = useApiAction();
  const query = useGetRolesQuery();
  const [updateRole, { isLoading }] = useUpdateRoleMutation();

  const handleSubmit = async (body) => {
    if (await run(updateRole(body), t("common.saved"))) navigate(`/roles/${id}`);
  };

  return (
    <PageContainer>
      <PageHeader title={t("roles.editTitle")} backTo={`/roles/${id}`} />
      <AsyncContent query={query}>
        {(roles) => {
          const role = roles.find((item) => String(item.id) === id);
          // The detail page explains a missing role, or one only the Super Admin may change.
          if (!role?.editable) return <Navigate to={`/roles/${id}`} replace />;
          return (
            <RoleForm
              key={role.id}
              role={role}
              submitting={isLoading}
              submitLabel={t("common.save")}
              onSubmit={handleSubmit}
            />
          );
        }}
      </AsyncContent>
    </PageContainer>
  );
}
