import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PencilIcon } from "lucide-react";
import { permissionLabel } from "@/i18n";
import { formatDate, formatDateTime } from "@/lib/format";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ContentPanel } from "@/components/common/ContentPanel";
import { DetailRow } from "@/components/common/DetailRow";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Phone } from "@/features/messages/components/MessageButton";
import { useGetUserQuery } from "@/features/users/api/usersApiSlice";
import { UserSummary } from "@/features/users/components/UserSummary";
import { useUserActions } from "@/features/users/components/useUserActions";
import { usePermissions } from "@/hooks/usePermissions";

export default function UserDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const query = useGetUserQuery(id);
  const { canAccess } = usePermissions();
  const { actionsFor, dialogs } = useUserActions();

  return (
    <PageContainer>
      <PageHeader title={t("users.detailTitle")} backTo="/users">
        {query.data
          ? actionsFor(query.data).map(({ label, icon: Icon, onSelect, destructive }) => (
              <Button key={label} variant={destructive ? "destructive" : "outline"} onClick={onSelect}>
                <Icon />
                {label}
              </Button>
            ))
          : null}
        {canAccess(["Edit Users"]) ? (
          <Button nativeButton={false} render={<Link to={`/users/${id}/edit`} />}>
            <PencilIcon />
            {t("common.edit")}
          </Button>
        ) : null}
      </PageHeader>
      <AsyncContent query={query}>
        {(user) => (
          <>
            <ContentPanel title={t("users.basics")}>
              <UserSummary
                user={user}
                phone={<Phone phone={user.phone} message={{ title: user.first_name, user_id: user.id }} />}
              >
                <DetailRow
                  label={t("users.lastLogin")}
                  value={formatDateTime(user.last_login_at) || t("users.never")}
                />
                <DetailRow label={t("schools.created")} value={formatDate(user.createdAt)} />
              </UserSummary>
            </ContentPanel>
            <ContentPanel title={t("users.permissions", { count: user.permissions.length })}>
              <div className="flex flex-wrap gap-1.5">
                {user.permissions.map((permission) => (
                  <Badge key={permission} variant="outline">
                    {permissionLabel(permission)}
                  </Badge>
                ))}
              </div>
            </ContentPanel>
          </>
        )}
      </AsyncContent>
      {dialogs}
    </PageContainer>
  );
}
