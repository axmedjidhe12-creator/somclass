import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { DataTable } from "@/components/common/DataTable";
import { FormDialog } from "@/components/common/FormDialog";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { RowActions } from "@/components/common/RowActions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  useCreateSubjectMutation,
  useDeleteSubjectMutation,
  useGetSubjectsQuery,
  useUpdateSubjectMutation,
} from "@/features/academics/api/academicsApiSlice";
import { useApiAction } from "@/hooks/useApiAction";

export default function SubjectsPage() {
  const { t } = useTranslation();
  const run = useApiAction();
  const query = useGetSubjectsQuery();
  const [createSubject] = useCreateSubjectMutation();
  const [updateSubject] = useUpdateSubjectMutation();
  const [deleteSubject] = useDeleteSubjectMutation();
  // { subject } to edit, {} for a new one
  const [editing, setEditing] = useState(null);
  const [toDelete, setToDelete] = useState(null);

  const columns = [
    { accessorKey: "name", header: t("subjects.name"), cell: ({ getValue }) => <b className="font-medium">{getValue()}</b> },
    { accessorKey: "code", header: t("subjects.code") },
    { accessorKey: "classes", header: t("nav.classes") },
    {
      id: "status",
      accessorFn: (subject) => t(subject.is_active ? "common.active" : "common.inactive"),
      header: t("users.status"),
      meta: { printValue: (subject) => t(subject.is_active ? "common.active" : "common.inactive") },
      cell: ({ row, getValue }) => <Badge variant={row.original.is_active ? "outline" : "secondary"}>{getValue()}</Badge>,
    },
    {
      id: "actions",
      header: () => <span className="sr-only">{t("common.actions")}</span>,
      enableHiding: false,
      cell: ({ row: { original: subject } }) => (
        <RowActions
          actions={[
            { label: t("common.edit"), icon: PencilIcon, onSelect: () => setEditing({ subject }) },
            !subject.classes && {
              label: t("common.delete"),
              icon: Trash2Icon,
              destructive: true,
              onSelect: () => setToDelete(subject),
            },
          ]}
        />
      ),
    },
  ];

  const subject = editing?.subject;
  const save = (values) =>
    run(subject ? updateSubject({ id: subject.id, ...values }) : createSubject(values), t("common.saved"));

  return (
    <PageContainer variant="full">
      <PageHeader title={t("subjects.title")} description={t("subjects.subtitle")}>
        <Button onClick={() => setEditing({})}>
          <PlusIcon />
          {t("subjects.new")}
        </Button>
      </PageHeader>
      <AsyncContent query={query}>
        {(subjects) => (
          <DataTable
            columns={columns}
            data={subjects}
            searchPlaceholder={t("subjects.search")}
            emptyMessage={t("subjects.empty")}
            printTitle={t("subjects.title")}
          />
        )}
      </AsyncContent>
      {editing ? (
        <FormDialog
          title={t(subject ? "subjects.edit" : "subjects.new")}
          initial={subject ?? { is_active: true }}
          schema={{
            name: { type: "text", label: t("subjects.name"), placeholder: t("subjects.nameExample"), required: true, fullWidth: true },
            code: { type: "text", label: t("subjects.code"), helperText: t("subjects.codeHint"), required: true, fullWidth: true },
            ...(subject && { is_active: { type: "switch", label: t("subjects.active"), fullWidth: true } }),
          }}
          submitLabel={t("common.save")}
          onSubmit={save}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {toDelete ? (
        <ConfirmDialog
          title={t("subjects.deleteTitle", { name: toDelete.name })}
          description={t("common.cannotUndo")}
          confirmLabel={t("common.delete")}
          destructive
          onConfirm={() => run(deleteSubject(toDelete.id), t("common.deleted"))}
          onClose={() => setToDelete(null)}
        />
      ) : null}
    </PageContainer>
  );
}
