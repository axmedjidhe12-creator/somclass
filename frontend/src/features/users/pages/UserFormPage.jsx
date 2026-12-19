import { useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AsyncContent } from "@/components/common/AsyncContent";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { TemporaryPasswordDialog } from "@/components/common/TemporaryPasswordDialog";
import { selectCurrentUser } from "@/features/auth/store/authSlice";
import { useGetRolesQuery } from "@/features/roles/api/rolesApiSlice";
import {
  useCreateUserMutation,
  useGetUserQuery,
  useUpdateUserMutation,
} from "@/features/users/api/usersApiSlice";
import { UserForm } from "@/features/users/components/UserForm";
import { useApiAction } from "@/hooks/useApiAction";

export function NewUserPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const run = useApiAction();
  const school = useSelector(selectCurrentUser).school;
  const roles = useGetRolesQuery();
  const [createUser, { isLoading }] = useCreateUserMutation();
  const [account, setAccount] = useState(null);

  const handleSubmit = async (body) => {
    const result = await run(createUser(body), t("users.createdToast"));
    if (result) setAccount({ ...result, code: school?.code });
  };

  return (
    <PageContainer>
      <PageHeader title={t("users.new")} description={t("users.newSubtitle")} backTo="/users" />
      <AsyncContent query={roles}>
        {(list) => (
          <UserForm roles={list} submitting={isLoading} submitLabel={t("users.create")} onSubmit={handleSubmit} />
        )}
      </AsyncContent>
      {account ? <TemporaryPasswordDialog account={account} onClose={() => navigate("/users")} /> : null}
    </PageContainer>
  );
}

export function EditUserPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const run = useApiAction();
  const me = useSelector(selectCurrentUser);
  const roles = useGetRolesQuery();
  const query = useGetUserQuery(id);
  const [updateUser, { isLoading }] = useUpdateUserMutation();

  const handleSubmit = async (body) => {
    if (await run(updateUser(body), t("common.saved"))) navigate(`/users/${id}`);
  };

  return (
    <PageContainer>
      <PageHeader title={t("users.editTitle")} backTo={`/users/${id}`} />
      <AsyncContent query={query}>
        {(user) => (
          <AsyncContent query={roles}>
            {(list) => (
              <UserForm
                key={user.id}
                user={user}
                roles={list}
                isSelf={user.id === me.id}
                submitting={isLoading}
                submitLabel={t("common.save")}
                onSubmit={handleSubmit}
              />
            )}
          </AsyncContent>
        )}
      </AsyncContent>
    </PageContainer>
  );
}
