import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { EyeIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { DataTable } from "@/components/common/DataTable";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { RowActions } from "@/components/common/RowActions";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  useDeleteClassMutation,
  useGetClassesQuery,
  useGetYearsQuery,
} from "@/features/academics/api/academicsApiSlice";
import { NoActiveYear } from "@/features/academics/components/NoActiveYear";
import { useClassForm, useGradeLabel } from "@/features/academics/components/useClassForm";
import { useApiAction } from "@/hooks/useApiAction";
import { usePermissions } from "@/hooks/usePermissions";

function ClassTable({ yearId, canManage, openForm }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const run = useApiAction();
  const gradeLabel = useGradeLabel();
  const query = useGetClassesQuery({ yearId });
  const [deleteClass] = useDeleteClassMutation();
  const [toDelete, setToDelete] = useState(null);
  const places = ({ students, capacity }) => (capacity ? `${students} / ${capacity}` : students);

  const columns = [
    {
      accessorKey: "name",
      header: t("classes.name"),
      cell: ({ row: { original: item } }) => (
        <Link to={`/academics/classes/${item.id}`} className="font-medium hover:underline">
          {item.name}
        </Link>
      ),
    },
    {
      accessorKey: "grade_level",
      header: t("classes.grade"),
      meta: { printValue: (item) => gradeLabel(item.grade_level) },
      cell: ({ getValue }) => gradeLabel(getValue()),
    },
    { accessorKey: "class_teacher", header: t("classes.teacher"), cell: ({ getValue }) => getValue() || "—" },
    { accessorKey: "students", header: t("nav.students"), meta: { printValue: places }, cell: ({ row }) => places(row.original) },
    { accessorKey: "subjects", header: t("nav.subjects") },
    {
      id: "actions",
      header: () => <span className="sr-only">{t("common.actions")}</span>,
      enableHiding: false,
      cell: ({ row: { original: item } }) => (
        <RowActions
          actions={[
            { label: t("common.viewDetails"), icon: EyeIcon, onSelect: () => navigate(`/academics/classes/${item.id}`) },
            canManage && { label: t("common.edit"), icon: PencilIcon, onSelect: () => openForm(item) },
            canManage &&
              !item.students && {
                label: t("common.delete"),
                icon: Trash2Icon,
                destructive: true,
                onSelect: () => setToDelete(item),
              },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <AsyncContent query={query}>
        {(classes) => (
          <DataTable
            columns={columns}
            data={classes}
            pageSize={20}
            searchPlaceholder={t("classes.search")}
            emptyMessage={t(canManage ? "classes.empty" : "classes.emptyOwn")}
            printTitle={t("classes.title")}
          />
        )}
      </AsyncContent>
      {toDelete ? (
        <ConfirmDialog
          title={t("classes.deleteTitle", { name: toDelete.name })}
          description={t("common.cannotUndo")}
          confirmLabel={t("common.delete")}
          destructive
          onConfirm={() => run(deleteClass(toDelete.id), t("common.deleted"))}
          onClose={() => setToDelete(null)}
        />
      ) : null}
    </>
  );
}

export default function ClassesPage() {
  const { t } = useTranslation();
  const { canAccess } = usePermissions();
  const canManage = canAccess(["academics.classes.manage"]);
  const years = useGetYearsQuery();
  const { openForm, classDialog } = useClassForm();
  const [chosen, setChosen] = useState("");
  const yearId = chosen || years.data?.find((year) => year.is_active)?.id;

  return (
    <PageContainer variant="full">
      <PageHeader title={t("classes.title")} description={t("classes.subtitle")}>
        {years.data?.length ? (
          <NativeSelect
            aria-label={t("years.name")}
            value={yearId ?? ""}
            onChange={(event) => setChosen(event.target.value)}
          >
            {years.data.map((year) => (
              <NativeSelectOption key={year.id} value={year.id}>
                {year.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        ) : null}
        {canManage && yearId ? (
          <Button onClick={() => openForm({ academic_year_id: yearId })}>
            <PlusIcon />
            {t("classes.new")}
          </Button>
        ) : null}
      </PageHeader>
      <AsyncContent query={years}>
        {() => (yearId ? <ClassTable yearId={yearId} canManage={canManage} openForm={openForm} /> : <NoActiveYear />)}
      </AsyncContent>
      {classDialog}
    </PageContainer>
  );
}
