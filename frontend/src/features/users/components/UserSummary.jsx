import { useTranslation } from "react-i18next";
import { roleLabel } from "@/i18n";
import { formatDate } from "@/lib/format";
import { DetailRow } from "@/components/common/DetailRow";
import { UserAvatar } from "@/components/common/UserAvatar";
import { Badge } from "@/components/ui/badge";

/** Photo, name, role and personal details; used for others and for oneself. */
export function UserSummary({ user, phone = user.phone, children }) {
  const { t } = useTranslation();
  const name = `${user.first_name} ${user.last_name}`.trim();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <UserAvatar name={name} src={user.img_url} className="size-20" fallbackClassName="text-lg" />
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="text-lg font-semibold">{name}</h3>
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">{roleLabel(user.role_key, user.role) || t("users.noRole")}</Badge>
            {user.active === false ? <Badge variant="destructive">{t("common.inactive")}</Badge> : null}
          </div>
        </div>
      </div>
      <div>
        <DetailRow label={t("form.username")} value={user.username} />
        <DetailRow label={t("form.phone")} value={phone} />
        <DetailRow label={t("form.email")} value={user.email} />
        <DetailRow label={t("form.gender")} value={t(user.gender === "Female" ? "common.female" : "common.male")} />
        <DetailRow label={t("form.dateOfBirth")} value={formatDate(user.date_of_birth)} />
        <DetailRow label={t("form.about")} value={user.about_me} />
        {children}
      </div>
    </div>
  );
}
