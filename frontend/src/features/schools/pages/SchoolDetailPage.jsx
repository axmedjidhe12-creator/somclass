import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { KeyRoundIcon, LogInIcon, PauseIcon, PencilIcon, PlayIcon } from "lucide-react";
import { formatDate, formatDateTime } from "@/lib/format";
import { ErrorAlert } from "@/components/error-alert";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { ContentPanel } from "@/components/common/ContentPanel";
import { DetailRow } from "@/components/common/DetailRow";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { TemporaryPasswordDialog } from "@/components/common/TemporaryPasswordDialog";
import { Button } from "@/components/ui/button";
import {
  useActivateSchoolMutation,
  useEnterSchoolMutation,
  useGetSchoolQuery,
  useResetAdminPasswordMutation,
  useSuspendSchoolMutation,
} from "@/features/schools/api/schoolsApiSlice";
import { SchoolStatus } from "@/features/schools/components/SchoolStatus";
import { switchSchool } from "@/features/auth/store/authSlice";
import { useApiAction } from "@/hooks/useApiAction";
import { usePermissions } from "@/hooks/usePermissions";

export default function SchoolDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const run = useApiAction();
  const { canAccess } = usePermissions();
  const canManage = canAccess(["platform.schools.manage"]);
  const query = useGetSchoolQuery(id);
  const [suspend] = useSuspendSchoolMutation();
  const [activate] = useActivateSchoolMutation();
  const [resetPassword] = useResetAdminPasswordMutation();
  const [enter, { isLoading: entering }] = useEnterSchoolMutation();
  const [dialog, setDialog] = useState(null); // "suspend", "activate" or an administrator
  const [account, setAccount] = useState(null);

  const school = query.data;
  const isActive = school?.status === "active";

  // Works in the school as its administrator would, until "Leave the school".
  const handleEnter = async () => {
    if (await run(enter(id))) switchSchool(school.id, "/dashboard");
  };

  const handleReset = async (admin) => {
    const result = await run(resetPassword({ id, userId: admin.id }));
    if (result) setAccount(result);
    return result;
  };

  return (
    <PageContainer>
      <PageHeader title={school?.full_name ?? t("schools.details")} backTo="/platform/schools">
        {school && canManage ? (
          <>
            <Button variant="outline" disabled={entering} onClick={handleEnter}>
              <LogInIcon />
              {t("schools.enter")}
            </Button>
            <Button
              variant={isActive ? "destructive" : "outline"}
              onClick={() => setDialog(isActive ? "suspend" : "activate")}
            >
              {isActive ? <PauseIcon /> : <PlayIcon />}
              {t(isActive ? "schools.suspend" : "schools.activate")}
            </Button>
            <Button nativeButton={false} render={<Link to={`/platform/schools/${id}/edit`} />}>
              <PencilIcon />
              {t("common.edit")}
            </Button>
          </>
        ) : null}
      </PageHeader>

      <AsyncContent query={query}>
        {() => (
          <>
            {isActive ? null : (
              <ErrorAlert title={t("schools.suspendedBecause", { reason: school.suspended_reason })} />
            )}
            <div className="grid gap-6 lg:grid-cols-2">
              <ContentPanel title={t("schools.details")}>
                <DetailRow label={t("schools.code")} value={<code className="font-semibold">{school.code}</code>} />
                <DetailRow label={t("schools.status")} value={<SchoolStatus status={school.status} />} />
                <DetailRow label={t("schools.motto")} value={school.motto} />
                <DetailRow label={t("form.phone")} value={school.phone} />
                <DetailRow label={t("form.email")} value={school.email} />
                <DetailRow label={t("form.address")} value={school.address} />
                <DetailRow label={t("schools.currency")} value={school.currency} />
              </ContentPanel>
              <ContentPanel title={t("schools.users")}>
                <DetailRow
                  label={t("schools.users")}
                  value={t("schools.activeUsers", { active: school.active_users, total: school.users })}
                />
                <DetailRow label={t("schools.lastActivity")} value={formatDateTime(school.last_activity_at)} />
                <DetailRow label={t("schools.created")} value={formatDate(school.createdAt)} />
              </ContentPanel>
            </div>
            <ContentPanel title={t("schools.admins")} bodyClassName="p-0">
              <ul className="divide-y">
                {school.admins.map((admin) => (
                  <li key={admin.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <p className="font-medium">
                        {admin.first_name} {admin.last_name}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {[admin.username, admin.phone, admin.active ? null : t("common.inactive")]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    {canManage ? (
                      <Button variant="outline" onClick={() => setDialog(admin)}>
                        <KeyRoundIcon />
                        {t("users.resetPassword")}
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </ContentPanel>
          </>
        )}
      </AsyncContent>

      {dialog === "suspend" ? (
        <ConfirmDialog
          title={t("schools.suspendTitle", { name: school.full_name })}
          description={t("schools.suspendHint")}
          confirmLabel={t("schools.suspend")}
          destructive
          needsReason
          onConfirm={(reason) => run(suspend({ id, reason }), t("common.saved"))}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === "activate" ? (
        <ConfirmDialog
          title={t("schools.activateTitle", { name: school.full_name })}
          description={t("schools.activateHint")}
          confirmLabel={t("schools.activate")}
          onConfirm={() => run(activate(id), t("common.saved"))}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.id ? (
        <ConfirmDialog
          title={t("users.resetTitle", { name: `${dialog.first_name} ${dialog.last_name}` })}
          description={t("users.resetHint")}
          confirmLabel={t("users.resetPassword")}
          onConfirm={() => handleReset(dialog)}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {account ? <TemporaryPasswordDialog account={account} onClose={() => setAccount(null)} /> : null}
    </PageContainer>
  );
}
