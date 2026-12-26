import { useState } from "react";
import { useTranslation } from "react-i18next";
import { roleLabel } from "@/i18n";
import { PermissionPicker } from "@/components/common/PermissionPicker";
import { SchemaForm, buildInitialFormData } from "@/components/common/SchemaForm";
import { useGrantablePermissions } from "@/features/roles/hooks/useGrantablePermissions";
import { usePermissions } from "@/hooks/usePermissions";
import { ProfileImageField } from "./ProfileImageField";

const FIELDS = ["first_name", "last_name", "phone", "email", "date_of_birth", "gender", "about_me", "username", "role"];

const idsOf = (role) => new Set((role?.permissions ?? []).flatMap((group) => group.permissions.map(({ id }) => id)));
const nameOf = (role, id) =>
  role.permissions.flatMap((group) => group.permissions).find((permission) => permission.id === id).permission;

/**
 * Create or edit a user. `isSelf`: nobody changes their own role or
 * permissions, so those fields are left out. Submits a FormData.
 */
export function UserForm({ user, roles, isSelf = false, submitting, submitLabel, onSubmit }) {
  const { t } = useTranslation();
  const grantable = useGrantablePermissions();
  // Rights beyond the role: the Super Admin's to give
  const { isSuperAdmin, permissions: own } = usePermissions();
  const givesExtras = isSuperAdmin && !isSelf;
  // Others give only roles within their own rights; the current one stays listed.
  const offered = roles.filter(
    (option) =>
      isSuperAdmin ||
      option.id === user?.role_id ||
      [...idsOf(option)].every((id) => {
        const name = nameOf(option, id);
        return name.startsWith("self.") || own.includes(name);
      })
  );
  const [photo, setPhoto] = useState(null);
  const [extra, setExtra] = useState(() => new Set(user?.direct_permissions ?? []));
  const [formData, setFormData] = useState(() =>
    buildInitialFormData(Object.fromEntries(FIELDS.map((name) => [name, {}])), {
      gender: "Male",
      ...(user && {
        ...Object.fromEntries(FIELDS.map((name) => [name, user[name] ?? ""])),
        date_of_birth: user.date_of_birth?.slice(0, 10) ?? "",
        role: String(user.role_id ?? ""),
      }),
    })
  );

  const role = roles.find(({ id }) => String(id) === String(formData.role.value));
  const inherited = idsOf(role);
  // `extra` holds names, as the API sends them; the picker works with ids.
  const nameById = new Map(grantable.flatMap((group) => group.permissions.map((p) => [p.id, p.permission])));
  const extraIds = new Set([...nameById].filter(([, name]) => extra.has(name)).map(([id]) => id));

  const schema = {
    photo: {
      type: "custom",
      group: "basics",
      render: () => (
        <ProfileImageField file={photo} existingUrl={user?.img_url} disabled={submitting} onChange={setPhoto} />
      ),
    },
    first_name: { type: "text", label: t("form.firstName"), group: "basics", required: true },
    last_name: { type: "text", label: t("form.lastName"), group: "basics", required: true },
    phone: { type: "phone", label: t("form.phone"), group: "basics" },
    email: { type: "email", label: t("form.email"), group: "basics" },
    date_of_birth: { type: "date", label: t("form.dateOfBirth"), group: "basics" },
    gender: {
      type: "radio",
      label: t("form.gender"),
      row: true,
      group: "basics",
      options: [
        { value: "Male", label: t("common.male") },
        { value: "Female", label: t("common.female") },
      ],
    },
    about_me: { type: "textarea", label: t("form.about"), group: "basics", rows: 2 },
    username: {
      type: "text",
      label: t("form.username"),
      helperText: t("form.usernameHint"),
      group: "access",
      required: true,
    },
    ...(!isSelf && {
      role: {
        type: "select",
        label: t("users.role"),
        placeholder: t("common.select"),
        group: "access",
        required: true,
        options: offered.map(({ id, key, role: name }) => ({ value: id, label: roleLabel(key, name) })),
      },
    }),
    ...(givesExtras && {
      permissions: {
        type: "custom",
        group: "extra",
        render: () =>
          role ? (
            <PermissionPicker
              groups={grantable}
              selected={extraIds}
              locked={inherited}
              onChange={(ids) => setExtra(new Set([...ids].map((id) => nameById.get(id))))}
            />
          ) : (
            <p className="text-sm text-muted-foreground">{t("users.chooseRole")}</p>
          ),
      },
    }),
  };

  const groups = [
    { id: "basics", name: t("users.basics") },
    { id: "access", name: t("users.access") },
    ...(givesExtras ? [{ id: "extra", name: t("users.extra"), description: t("users.extraHint") }] : []),
  ];

  const handleSubmit = () => {
    const body = new FormData();
    if (user) body.append("id", user.id);
    FIELDS.filter((name) => schema[name]).forEach((name) => body.append(name, formData[name].value ?? ""));
    if (givesExtras) body.append("permissions", [...extraIds].filter((id) => !inherited.has(id)).join(","));
    if (photo) body.append("file", photo);
    onSubmit(body);
  };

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
