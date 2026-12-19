import { useState } from "react";
import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { auditFieldLabel, auditLabel, permissionLabel } from "@/i18n";
import { formatDateTime } from "@/lib/format";
import { AsyncContent } from "@/components/common/AsyncContent";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useGetAuditLogQuery } from "@/features/audit/api/auditApiSlice";
import { selectCurrentUser } from "@/features/auth/store/authSlice";

const PAGE_SIZE = 20;

const show = (value) => {
  if (Array.isArray(value)) return value.map((item) => permissionLabel(item)).join(", ") || "—";
  return value === null || value === "" ? "—" : String(value);
};

/** "phone: +2519… → +2519…" for each recorded value. */
function Changes({ before, after }) {
  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])];
  return keys.map((key) => (
    <p key={key} className="text-xs wrap-anywhere text-muted-foreground">
      {auditFieldLabel(key)}: {before && key in before ? show(before[key]) : null}
      {before && after && key in before && key in after ? " → " : null}
      {after && key in after ? show(after[key]) : null}
    </p>
  ));
}

export default function AuditPage() {
  const { t } = useTranslation();
  const isSchool = Boolean(useSelector(selectCurrentUser).school);
  const [filters, setFilters] = useState({ action: "", from: "", to: "", page: 1 });
  const query = useGetAuditLogQuery({ ...filters, pageSize: PAGE_SIZE });
  const set = (name) => (event) => setFilters((current) => ({ ...current, [name]: event.target.value, page: 1 }));
  const goTo = (page) => setFilters((current) => ({ ...current, page }));

  const types = [
    ["", "all"],
    ["auth", "signIns"],
    ["user", "users"],
    ["role", "roles"],
    ...(isSchool ? [] : [["school", "schools"]]),
    ["settings", "settings"],
  ];

  return (
    <PageContainer variant="full">
      <PageHeader title={t("activity.title")} description={t("activity.subtitle")} />

      <div className="grid grid-cols-2 gap-3 sm:flex">
        <div className="col-span-2 flex flex-col gap-1.5">
          <Label htmlFor="audit-type">{t("activity.type")}</Label>
          <NativeSelect id="audit-type" value={filters.action} onChange={set("action")} className="w-full">
            {types.map(([value, label]) => (
              <NativeSelectOption key={label} value={value}>
                {t(`activity.${label}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        {["from", "to"].map((name) => (
          <div key={name} className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={`audit-${name}`}>{t(`activity.${name}`)}</Label>
            <Input id={`audit-${name}`} type="date" value={filters[name]} onChange={set(name)} />
          </div>
        ))}
      </div>

      <AsyncContent query={query}>
        {({ data: rows, meta }) => {
          const pages = Math.max(1, Math.ceil(meta.total / PAGE_SIZE));
          return (
            <>
              {rows.length ? (
                <ul className="divide-y rounded-lg border">
                  {rows.map((row) => (
                    <li key={row.id} className="flex flex-col gap-1 p-3 sm:flex-row sm:gap-4">
                      <span className="shrink-0 text-sm text-muted-foreground tabular-nums sm:w-36">
                        {formatDateTime(row.createdAt)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm">
                          <span className="font-medium">
                            {row.user ? `${row.user.first_name} ${row.user.last_name}` : t("activity.unknownUser")}
                          </span>{" "}
                          · {auditLabel(row.action)}
                          {row.target && row.entity_id !== row.user?.id ? <>: {row.target}</> : null}
                        </p>
                        <Changes before={row.old_value} after={row.new_value} />
                      </div>
                      <span className="text-xs text-muted-foreground">{row.ip}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-lg border p-8 text-center text-muted-foreground">{t("activity.empty")}</p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm text-muted-foreground">
                  {t("table.total", { count: meta.total })} · {t("table.pageOf", { page: meta.page, pages })}
                </span>
                <div className="flex gap-2">
                  <Button variant="outline" disabled={meta.page <= 1} onClick={() => goTo(meta.page - 1)}>
                    {t("table.previous")}
                  </Button>
                  <Button variant="outline" disabled={meta.page >= pages} onClick={() => goTo(meta.page + 1)}>
                    {t("table.next")}
                  </Button>
                </div>
              </div>
            </>
          );
        }}
      </AsyncContent>
    </PageContainer>
  );
}
