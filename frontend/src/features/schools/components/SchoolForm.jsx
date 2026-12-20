import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SchemaForm, buildInitialFormData } from "@/components/common/SchemaForm";
import { LANGUAGES } from "@/i18n";

const PROFILE = ["full_name", "motto", "phone", "email", "address"];
const BILLING = ["receipt_prefix", "billing_cutoff_day"];
const TEACHING = ["weekend_days", "pass_mark"];
const DISPLAY = ["language", "calendar", "show_rank"];
const PLATFORM = ["code", "currency"];
const ADMIN = ["first_name", "last_name", "username", "admin_phone", "admin_email"];
const CURRENCIES = ["ETB", "USD"];

/**
 * School details. `mode`: "create" also asks for the first administrator,
 * "edit" is the platform's, and "own" is the school's own profile.
 */
export function SchoolForm({ mode, school, submitting, submitLabel, onSubmit }) {
  const { t } = useTranslation();
  const schoolFields = mode === "own" ? [...PROFILE, ...BILLING, ...TEACHING, ...DISPLAY] : [...PLATFORM, ...PROFILE];
  const fields = mode === "create" ? [...schoolFields, ...ADMIN] : schoolFields;
  const [formData, setFormData] = useState(() =>
    buildInitialFormData(
      Object.fromEntries(fields.map((name) => [name, {}])),
      school ? Object.fromEntries(fields.map((name) => [name, school[name] ?? ""])) : { currency: "ETB" }
    )
  );

  const all = {
    full_name: { type: "text", label: t("schools.name"), group: "school", required: true },
    code: {
      type: "text",
      label: t("schools.code"),
      helperText: t("schools.codeHint"),
      group: "school",
      required: true,
    },
    phone: { type: "phone", label: t("form.phone"), group: "school" },
    email: { type: "email", label: t("form.email"), group: "school" },
    address: { type: "text", label: t("form.address"), group: "school" },
    motto: { type: "text", label: t("schools.motto"), group: "school" },
    receipt_prefix: {
      type: "text",
      label: t("schools.receiptPrefix"),
      helperText: t("schools.receiptPrefixHint", { code: school?.code }),
      group: "billing",
    },
    billing_cutoff_day: {
      type: "text",
      inputMode: "numeric",
      label: t("schools.cutoffDay"),
      helperText: t("schools.cutoffDayHint"),
      group: "billing",
      required: true,
    },
    weekend_days: {
      type: "checklist",
      label: t("schools.weekendDays"),
      helperText: t("schools.weekendDaysHint"),
      group: "teaching",
      fullWidth: true,
      options: [1, 2, 3, 4, 5, 6, 7].map((day) => ({ value: day, label: t(`calendar.days.${day}`) })),
    },
    pass_mark: {
      type: "text",
      inputMode: "numeric",
      label: t("schools.passMark"),
      helperText: t("schools.passMarkHint"),
      group: "teaching",
      required: true,
    },
    language: {
      type: "select",
      label: t("schools.language"),
      helperText: t("schools.languageHint"),
      group: "display",
      required: true,
      options: LANGUAGES.map(({ code, label }) => ({ value: code, label })),
    },
    calendar: {
      type: "select",
      label: t("schools.calendar"),
      helperText: t("schools.calendarHint"),
      group: "display",
      required: true,
      options: ["gregorian", "ethiopian"].map((value) => ({ value, label: t(`schools.calendars.${value}`) })),
    },
    show_rank: {
      type: "switch",
      label: t("schools.showRank"),
      helperText: t("schools.showRankHint"),
      group: "display",
    },
    currency: {
      type: "select",
      label: t("schools.currency"),
      group: "school",
      required: true,
      options: CURRENCIES.map((value) => ({ value, label: value })),
    },
    first_name: { type: "text", label: t("form.firstName"), group: "admin", required: true },
    last_name: { type: "text", label: t("form.lastName"), group: "admin", required: true },
    username: {
      type: "text",
      label: t("form.username"),
      helperText: t("form.usernameHint"),
      group: "admin",
      required: true,
    },
    admin_phone: { type: "phone", label: t("form.phone"), group: "admin" },
    admin_email: { type: "email", label: t("form.email"), group: "admin" },
  };
  const schema = Object.fromEntries(Object.entries(all).filter(([name]) => fields.includes(name)));

  const groups = [
    { id: "school", name: t("schools.details") },
    { id: "billing", name: t("nav.fees") },
    { id: "teaching", name: t("nav.teaching") },
    { id: "display", name: t("schools.display") },
    { id: "admin", name: t("schools.firstAdmin"), description: t("schools.firstAdminHint") },
  ];

  const handleSubmit = () => {
    const pick = (names) => Object.fromEntries(names.map((name) => [name, formData[name].value]));
    const body = pick(schoolFields);
    if (mode === "create") {
      const { admin_phone: phone, admin_email: email, ...admin } = pick(ADMIN);
      body.admin = { ...admin, phone, email };
    }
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
