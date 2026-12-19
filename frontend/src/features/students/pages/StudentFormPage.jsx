import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AsyncContent } from "@/components/common/AsyncContent";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { SchemaForm, buildInitialFormData } from "@/components/common/SchemaForm";
import { useGetClassesQuery } from "@/features/academics/api/academicsApiSlice";
import {
  useCreateStudentMutation,
  useGetStudentQuery,
  useUpdateStudentMutation,
} from "@/features/students/api/studentsApiSlice";
import { useStudentOptions } from "@/features/students/components/useStudentOptions";
import { ProfileImageField } from "@/features/users/components/ProfileImageField";
import { useApiAction } from "@/hooks/useApiAction";

const now = new Date();
const TODAY = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

/** Class and parent are only asked for a new student; later they have their own actions. */
function StudentForm({ student, submitting, submitLabel, onSubmit }) {
  const { t } = useTranslation();
  const { genders, relationships } = useStudentOptions();
  const classes = useGetClassesQuery({}, { skip: Boolean(student) });
  const [photo, setPhoto] = useState(null);

  const schema = {
    photo: {
      type: "custom",
      group: "student",
      render: () => (
        <ProfileImageField file={photo} existingUrl={student?.img_url} disabled={submitting} onChange={setPhoto} />
      ),
    },
    full_name: { type: "text", label: t("students.fullName"), group: "student", required: true },
    student_code: {
      type: "text",
      label: t("students.code"),
      helperText: student ? null : t("students.codeHint"),
      group: "student",
      required: Boolean(student),
    },
    gender: { type: "radio", row: true, label: t("form.gender"), group: "student", options: genders, required: true },
    date_of_birth: { type: "date", label: t("form.dateOfBirth"), group: "student" },
    admission_date: { type: "date", label: t("students.admissionDate"), group: "student", required: true },
    ...(!student && {
      class_id: {
        type: "select",
        label: t("students.class"),
        placeholder: t("common.select"),
        helperText: classes.data?.length === 0 ? t("students.noClasses") : null,
        group: "student",
        options: [
          { value: "", label: t("students.classLater") },
          ...(classes.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
        ],
      },
      parent_phone: { type: "phone", label: t("form.phone"), group: "parent" },
      parent_name: { type: "text", label: t("students.fullName"), group: "parent" },
      relationship: { type: "select", label: t("parents.relationship"), group: "parent", options: relationships },
    }),
  };
  const [formData, setFormData] = useState(() =>
    buildInitialFormData(schema, student ?? { admission_date: TODAY, relationship: "father" })
  );

  const handleSubmit = () => {
    const body = new FormData();
    Object.entries(formData).forEach(([name, { value }]) => body.append(name, value ?? ""));
    if (photo) body.append("file", photo);
    onSubmit(body);
  };

  return (
    <SchemaForm
      schema={schema}
      groups={[
        { id: "student", name: t("students.details") },
        { id: "parent", name: t("students.parent"), description: t("students.parentHint") },
      ]}
      formData={formData}
      setFormData={setFormData}
      onSubmit={handleSubmit}
      submitLabel={submitLabel}
      loading={submitting}
    />
  );
}

export function NewStudentPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const run = useApiAction();
  const [createStudent, { isLoading }] = useCreateStudentMutation();

  const handleSubmit = async (body) => {
    const result = await run(createStudent(body), t("students.createdToast"));
    if (result) navigate(`/students/${result.id}`, { replace: true });
  };

  return (
    <PageContainer>
      <PageHeader title={t("students.new")} description={t("students.newSubtitle")} backTo="/students" />
      <StudentForm submitting={isLoading} submitLabel={t("students.create")} onSubmit={handleSubmit} />
    </PageContainer>
  );
}

export function EditStudentPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const run = useApiAction();
  const query = useGetStudentQuery(id);
  const [updateStudent, { isLoading }] = useUpdateStudentMutation();

  const handleSubmit = async (body) => {
    const result = await run(updateStudent({ id, body }), t("common.saved"));
    if (result) navigate(`/students/${id}`, { replace: true });
  };

  return (
    <PageContainer>
      <PageHeader title={t("students.edit")} backTo={`/students/${id}`} />
      <AsyncContent query={query}>
        {(student) => (
          <StudentForm
            student={student}
            submitting={isLoading}
            submitLabel={t("common.save")}
            onSubmit={handleSubmit}
          />
        )}
      </AsyncContent>
    </PageContainer>
  );
}
