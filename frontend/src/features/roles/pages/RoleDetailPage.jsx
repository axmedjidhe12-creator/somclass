import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PencilIcon } from "lucide-react";
import { permissionGroupLabel, permissionLabel, roleLabel } from "@/i18n";
import { ErrorAlert } from "@/components/error-alert";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ContentPanel } from "@/components/common/ContentPanel";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { UserAvatar } from "@/components/common/UserAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useGetRolesQuery } from "@/features/roles/api/rolesApiSlice";

export default function RoleDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const query = useGetRolesQuery();
  const role = query.data?.find((item) => String(item.id) === id);

  return (
    <PageContainer>
      <PageHeader
        title={role ? roleLabel(role.key, role.role) : t("roles.detailTitle")}
        description={role ? t(role.editable ? (role.shared ? "roles.sharedHint" : "roles.ownHint") : "roles.readOnlyHint") : undefined}
        backTo="/roles"
      >
        {role?.editable ? (
          <Button nativeButton={false} render={<Link to={`/roles/${id}/edit`} />}>
            <PencilIcon />
            {t("common.edit")}
          </Button>
        ) : null}
      </PageHeader>
      <AsyncContent query={query}>
        {() =>
          role ? (
            <>
              <ContentPanel title={t("roles.members", { count: role.user_count ?? role.users.length })}>
                {role.users.length ? (
                  <div className="flex flex-wrap gap-2">
                    {role.users.map((user) => (
                      <span key={user.id} className="flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-sm">
                        <UserAvatar
                          name={user.name}
                          src={user.img_url}
                          className="size-6"
                          fallbackClassName="text-[10px]"
                        />
                        {user.name}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {role.user_count ? t("roles.inSchools", { count: role.user_count }) : t("roles.noMembers")}
                  </p>
                )}
              </ContentPanel>
              <ContentPanel
                title={t("roles.permissions", {
                  count: role.permissions.reduce((sum, group) => sum + group.permissions.length, 0),
                })}
              >
                {role.permissions.length ? (
                  <div className="flex flex-col gap-4">
                    {role.permissions.map((group) => (
                      <div key={group.id}>
                        <h4 className="mb-2 text-sm font-medium">{permissionGroupLabel(group.category)}</h4>
                        <div className="flex flex-wrap gap-1.5">
                          {group.permissions.map(({ id: permissionId, permission }) => (
                            <Badge key={permissionId} variant="outline">
                              {permissionLabel(permission)}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">{t("roles.noPermissions")}</p>
                )}
              </ContentPanel>
            </>
          ) : (
            <ErrorAlert title={t("errors.NOT_FOUND")} />
          )
        }
      </AsyncContent>
    </PageContainer>
  );
}
