import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AsyncContent } from "@/components/common/AsyncContent";
import { DataTable } from "@/components/common/DataTable";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Pager } from "@/components/common/Pager";
import { SearchInput } from "@/components/common/SearchInput";
import { Badge } from "@/components/ui/badge";
import { Phone } from "@/features/messages/components/MessageButton";
import { useGetParentsQuery } from "@/features/students/api/studentsApiSlice";

const PAGE_SIZE = 20;

export default function ParentsPage() {
  const { t } = useTranslation();
  const [filters, setFilters] = useState({ q: "", page: 1 });
  const query = useGetParentsQuery({ ...filters, pageSize: PAGE_SIZE });
  const search = useCallback((q) => setFilters({ q, page: 1 }), []);

  const columns = [
    {
      accessorKey: "full_name",
      header: t("form.name"),
      cell: ({ row: { original: parent } }) => (
        <Link to={`/parents/${parent.id}`} className="font-medium hover:underline">
          {parent.full_name}
        </Link>
      ),
    },
    {
      accessorKey: "phone",
      header: t("form.phone"),
      cell: ({ row: { original: parent } }) => (
        <Phone phone={parent.phone} message={{ title: parent.full_name, parent_id: parent.id }} />
      ),
    },
    {
      id: "children",
      header: t("parents.children"),
      cell: ({ row }) => row.original.children.map((child) => child.full_name).join(", ") || "—",
    },
    {
      id: "login",
      header: t("login.title"),
      cell: ({ row }) => (row.original.has_login ? <Badge variant="success">{t("login.has")}</Badge> : "—"),
    },
  ];

  return (
    <PageContainer variant="full">
      <PageHeader title={t("parents.title")} description={t("parents.subtitle")} />
      <SearchInput
        className="sm:max-w-xs"
        aria-label={t("parents.search")}
        placeholder={t("parents.search")}
        onSearch={search}
      />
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
            emptyMessage={t("parents.empty")}
            footer={<Pager meta={meta} onPage={(page) => setFilters((current) => ({ ...current, page }))} />}
          />
        )}
      </AsyncContent>
    </PageContainer>
  );
}
