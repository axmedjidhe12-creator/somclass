import { useState } from "react";
import { useStore } from "react-redux";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { refreshSession } from "@/app/api/apiSlice";
import { AsyncContent } from "@/components/common/AsyncContent";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { TemporaryPasswordDialog } from "@/components/common/TemporaryPasswordDialog";
import {
  useCreateSchoolMutation,
  useGetOwnSchoolQuery,
  useGetSchoolQuery,
  useUpdateOwnSchoolMutation,
  useUpdateSchoolMutation,
} from "@/features/schools/api/schoolsApiSlice";
import { LogoPanel } from "@/features/schools/components/LogoPanel";
import { SchoolForm } from "@/features/schools/components/SchoolForm";
import { useApiAction } from "@/hooks/useApiAction";

export function NewSchoolPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const run = useApiAction();
  const [createSchool, { isLoading }] = useCreateSchoolMutation();
  const [account, setAccount] = useState(null);

  return (
    <PageContainer>
      <PageHeader title={t("schools.new")} description={t("schools.newSubtitle")} backTo="/platform/schools" />
      <SchoolForm
        mode="create"
        submitting={isLoading}
        submitLabel={t("schools.create")}
        onSubmit={async (body) => setAccount(await run(createSchool(body), t("schools.createdToast")))}
      />
      {account ? (
        <TemporaryPasswordDialog account={account} onClose={() => navigate(`/platform/schools/${account.id}`)} />
      ) : null}
    </PageContainer>
  );
}

export function EditSchoolPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const run = useApiAction();
  const query = useGetSchoolQuery(id);
  const [updateSchool, { isLoading }] = useUpdateSchoolMutation();
  const detailPath = `/platform/schools/${id}`;

  const handleSubmit = async (body) => {
    if (await run(updateSchool({ id, ...body }), t("common.saved"))) navigate(detailPath);
  };

  return (
    <PageContainer>
      <PageHeader title={t("schools.editTitle")} backTo={detailPath} />
      <AsyncContent query={query}>
        {(school) => (
          <SchoolForm
            mode="edit"
            school={school}
            submitting={isLoading}
            submitLabel={t("common.save")}
            onSubmit={handleSubmit}
          />
        )}
      </AsyncContent>
    </PageContainer>
  );
}

export function OwnSchoolPage() {
  const { t } = useTranslation();
  const run = useApiAction();
  const query = useGetOwnSchoolQuery();
  const store = useStore();
  // The name, logo and calendar are part of the session
  const refresh = () => refreshSession(store);
  const [updateSchool, { isLoading }] = useUpdateOwnSchoolMutation();

  return (
    <PageContainer>
      <PageHeader title={t("schools.profileTitle")} description={t("schools.profileSubtitle")} />
      <AsyncContent query={query}>
        {(school) => (
          <>
            <p className="text-sm text-muted-foreground">
              {t("schools.code")}: <code className="font-semibold text-foreground">{school.code}</code> ·{" "}
              {t("schools.currency")}: {school.currency}. {t("schools.codeLocked")}
            </p>
            <LogoPanel url={school.logo_url} onSaved={refresh} />
            <SchoolForm
              mode="own"
              school={school}
              submitting={isLoading}
              submitLabel={t("common.save")}
              onSubmit={async (body) => {
                if (await run(updateSchool(body), t("common.saved"))) refresh();
              }}
            />
          </>
        )}
      </AsyncContent>
    </PageContainer>
  );
}
