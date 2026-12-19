import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { DownloadIcon, PlusIcon, UploadIcon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { DataTable } from "@/components/common/DataTable";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Pager } from "@/components/common/Pager";
import { SearchInput } from "@/components/common/SearchInput";
import { UserAvatar } from "@/components/common/UserAvatar";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useGetClassesQuery } from "@/features/academics/api/academicsApiSlice";
import { useExportStudentsMutation, useGetStudentsQuery } from "@/features/students/api/studentsApiSlice";
import { StudentStatus } from "@/features/students/components/StudentStatus";
import { useStudentOptions } from "@/features/students/components/useStudentOptions";
import { useApiAction } from "@/hooks/useApiAction";
import { usePermissions } from "@/hooks/usePermissions";

const PAGE_SIZE = 20;

/** "children" for a parent, "record" for a student, else "list". */
const viewOf = (canAccess) => {
  if (canAccess(["students.manage"])) return "list";
  if (canAccess(["self.children.view"])) return "children";
  return canAccess(["self.records.view"]) ? "record" : "list";
};

export default function StudentsPage() {
  const { t, i18n } = useTranslation();
  const run = useApiAction();
  const { canAccess } = usePermissions();
  const view = viewOf(canAccess);
  const { statuses } = useStudentOptions();
  const [filters, setFilters] = useState({ q: "", classId: "", status: "active", page: 1 });
  const set = useCallback((change) => setFilters((current) => ({ ...current, page: 1, ...change })), []);
  const search = useCallback((q) => set({ q }), [set]);

  // A family does not filter: show all its children, also former students.
  const query = useGetStudentsQuery({ ...filters, pageSize: PAGE_SIZE, ...(view !== "list" && { status: "all" }) });
  const classes = useGetClassesQuery({}, { skip: view !== "list" || !canAccess(["academics.classes.view"]) });
  const [exportStudents, { isLoading: exporting }] = useExportStudentsMutation();

  const columns = [
    {
      accessorKey: "full_name",
      header: t("form.name"),
      enableSorting: false,
      cell: ({ row: { original: student } }) => (
        <Link to={`/students/${student.id}`} className="flex items-center gap-3 font-medium hover:underline">
          <UserAvatar name={student.full_name} src={student.img_url} className="size-8" fallbackClassName="text-xs" />
          {student.full_name}
        </Link>
      ),
    },
    { accessorKey: "class.name", id: "class", header: t("students.class"), cell: ({ row }) => row.original.class?.name ?? "—" },
    { accessorKey: "student_code", header: t("students.code") },
    { accessorKey: "gender", header: t("form.gender"), cell: ({ getValue }) => t(`common.${getValue()}`) },
    { accessorKey: "status", header: t("users.status"), cell: ({ getValue }) => <StudentStatus status={getValue()} /> },
  ];

  return (
    <PageContainer variant="full">
      <PageHeader title={t(`students.title.${view}`)} description={t(`students.subtitle.${view}`)}>
        {canAccess(["students.export"]) ? (
          <Button
            variant="outline"
            disabled={exporting}
            onClick={() => run(exportStudents({ ...filters, lang: i18n.language }))}
          >
            <DownloadIcon />
            {t("students.export")}
          </Button>
        ) : null}
        {canAccess(["students.import"]) ? (
          <Button variant="outline" nativeButton={false} render={<Link to="/students/import" />}>
            <UploadIcon />
            {t("students.import")}
          </Button>
        ) : null}
        {canAccess(["students.manage"]) ? (
          <Button nativeButton={false} render={<Link to="/students/new" />}>
            <PlusIcon />
            {t("students.new")}
          </Button>
        ) : null}
      </PageHeader>

      {view === "list" ? (
        <div className="grid grid-cols-2 gap-3 sm:flex">
          <SearchInput
            className="col-span-2 sm:max-w-xs"
            aria-label={t("students.search")}
            placeholder={t("students.search")}
            onSearch={search}
          />
          <NativeSelect
            aria-label={t("students.class")}
            className="w-full sm:w-auto"
            value={filters.classId}
            onChange={(event) => set({ classId: event.target.value })}
          >
            <NativeSelectOption value="">{t("students.allClasses")}</NativeSelectOption>
            <NativeSelectOption value="none">{t("students.withoutClass")}</NativeSelectOption>
            {classes.data?.map(({ id, name }) => (
              <NativeSelectOption key={id} value={id}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label={t("users.status")}
            className="w-full sm:w-auto"
            value={filters.status}
            onChange={(event) => set({ status: event.target.value })}
          >
            {statuses.map(({ value, label }) => (
              <NativeSelectOption key={value} value={value}>
                {label}
              </NativeSelectOption>
            ))}
            <NativeSelectOption value="all">{t("students.allStatuses")}</NativeSelectOption>
          </NativeSelect>
        </div>
      ) : null}

      <AsyncContent query={query}>
        {({ data, meta }) => (
          <DataTable
            columns={columns}
            data={data}
            pageSize={PAGE_SIZE}
            searchable={false}
            enableViewToggle={false}
            enableColumnSelection={false}
            enablePrint={false}
            emptyMessage={t(`students.empty.${view}`)}
            footer={<Pager meta={meta} onPage={(page) => set({ page })} />}
          />
        )}
      </AsyncContent>
    </PageContainer>
  );
}
