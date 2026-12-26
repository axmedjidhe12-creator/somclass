import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PermissionPicker } from "@/components/common/PermissionPicker";
import { SchemaForm, buildInitialFormData } from "@/components/common/SchemaForm";
import { useGrantablePermissions } from "@/features/roles/hooks/useGrantablePermissions";

const FIELDS = { role: {}, plural: {}, color: {} };

export function RoleForm({ role, submitting, submitLabel, onSubmit }) {
  const { t } = useTranslation();
  // Platform permissions are only for the platform's own roles, not those of the schools.
  const forSchools = !role || role.shared;
  const grantable = useGrantablePermissions()
    .map((group) => ({
      ...group,
      permissions: group.permissions.filter(({ permission }) => !(forSchools && permission.startsWith("platform."))),
    }))
    .filter((group) => group.permissions.length);
  const shown = new Set(grantable.flatMap((group) => group.permissions.map(({ id }) => id)));
  const [selected, setSelected] = useState(
    () => new Set((role?.permissions ?? []).flatMap((group) => group.permissions.map(({ id }) => id)))
  );
  const [formData, setFormData] = useState(() =>
    buildInitialFormData(FIELDS, {
      role: role?.role ?? "",
      plural: role?.plural ?? "",
      color: role?.color?.slice(0, 7) ?? "#3b82f6",
    })
  );

  // The names of built-in roles come with the system, in both languages.
  const builtIn = Boolean(role?.system);
  const schema = {
    ...(!builtIn && {
      role: { type: "text", label: t("roles.name"), group: "details", required: true },
      plural: { type: "text", label: t("roles.plural"), group: "details" },
    }),
    color: { type: "color", label: t("roles.color"), group: "details" },
    permissions: {
      type: "custom",
      group: "permissions",
      render: () => <PermissionPicker groups={grantable} selected={selected} onChange={setSelected} />,
    },
  };
  const groups = [
    { id: "details", name: t("roles.details") },
    {
      id: "permissions",
      name: t("roles.permissions", { count: selected.size }),
      description: t("roles.permissionsHint"),
    },
  ];

  const handleSubmit = () =>
    onSubmit({
      id: role?.id,
      ...(!builtIn && { role: formData.role.value, plural: formData.plural.value }),
      color: formData.color.value,
      // Only what the picker shows: a platform permission left on a school role goes.
      // (all of them while the list is still loading, so nothing is lost)
      permissions: shown.size ? [...selected].filter((id) => shown.has(id)) : [...selected],
    });

  return (
    <SchemaForm
      schema={schema}
      groups={groups}
      formData={formData}
      setFormData={setFormData}
      onSubmit={handleSubmit}
      submitLabel={submitLabel}
      loading={submitting}
    />
  );
}
