import { useTranslation } from "react-i18next";

/** Choices that several student screens share, in the user's language. */
export function useStudentOptions() {
  const { t } = useTranslation();
  const options = (values, labelOf) => values.map((value) => ({ value, label: labelOf(value) }));

  return {
    statuses: options(["active", "transferred", "graduated", "withdrawn"], (value) => t(`students.status.${value}`)),
    relationships: options(["father", "mother", "guardian", "other"], (value) => t(`parents.relation.${value}`)),
    genders: [
      { value: "male", label: t("common.male") },
      { value: "female", label: t("common.female") },
    ],
  };
}
