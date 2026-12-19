import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FormDialog } from "@/components/common/FormDialog";
import {
  useCreateClassMutation,
  useGetTeachersQuery,
  useUpdateClassMutation,
} from "@/features/academics/api/academicsApiSlice";
import { useApiAction } from "@/hooks/useApiAction";
import { usePermissions } from "@/hooks/usePermissions";

const GRADES = Array.from({ length: 13 }, (_, grade) => grade);

/** `gradeLabel(8)`: "Class 8"; 0 is kindergarten. */
export function useGradeLabel() {
  const { t } = useTranslation();
  return (grade) => (grade ? t("classes.gradeNumber", { grade }) : t("classes.kindergarten"));
}

/** The dialog that creates or changes a class. openForm(class), or openForm({ academic_year_id }). */
export function useClassForm() {
  const { t } = useTranslation();
  const run = useApiAction();
  const gradeLabel = useGradeLabel();
  const { canAccess } = usePermissions();
  const teachers = useGetTeachersQuery(undefined, { skip: !canAccess(["academics.classes.manage"]) });
  const [createClass] = useCreateClassMutation();
  const [updateClass] = useUpdateClassMutation();
  const [editing, setEditing] = useState(null);

  const isNew = !editing?.id;
  const save = (values) =>
    run(
      isNew
        ? createClass({ ...values, academic_year_id: editing.academic_year_id })
        : updateClass({ id: editing.id, ...values }),
      t("common.saved")
    );

  const classDialog = editing ? (
    <FormDialog
      title={t(isNew ? "classes.new" : "classes.edit")}
      initial={{
        ...editing,
        class_teacher_id: editing.class_teacher_id ?? "",
        capacity: editing.capacity ?? "",
      }}
      schema={{
        grade_level: {
          type: "select",
          label: t("classes.grade"),
          placeholder: t("common.select"),
          required: true,
          options: GRADES.map((grade) => ({ value: grade, label: gradeLabel(grade) })),
        },
        section: { type: "text", label: t("classes.section"), placeholder: "A" },
        name: { type: "text", label: t("classes.name"), helperText: t("classes.nameHint") },
        capacity: { type: "number", label: t("classes.capacity"), helperText: t("classes.capacityHint") },
        class_teacher_id: {
          type: "select",
          label: t("classes.teacher"),
          placeholder: t("common.select"),
          helperText: t("classes.teacherHint"),
          fullWidth: true,
          options: [
            { value: "", label: t("classes.noTeacher") },
            ...(teachers.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
          ],
        },
      }}
      submitLabel={t("common.save")}
      onSubmit={save}
      onClose={() => setEditing(null)}
    />
  ) : null;

  return { openForm: setEditing, classDialog };
}
