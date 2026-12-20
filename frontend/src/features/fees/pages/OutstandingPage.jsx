import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { DownloadIcon, MessageCircleIcon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { DataTable } from "@/components/common/DataTable";
import { FilterSelect } from "@/components/common/FilterSelect";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Pager } from "@/components/common/Pager";
import { SearchInput } from "@/components/common/SearchInput";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useGetClassesQuery } from "@/features/academics/api/academicsApiSlice";
import { useExportReportMutation, useGetOutstandingQuery } from "@/features/fees/api/feesApiSlice";
import { Figures, Money, MoneyHeader } from "@/features/fees/components/feeUi";
import { MessageDialog } from "@/features/messages/components/MessageDialog";
import { useApiAction } from "@/hooks/useApiAction";
import { usePermissions } from "@/hooks/usePermissions";

const reminderOf = (row) => ({ title: row.parent.name, template: "fee_reminder", student_id: row.id });

export default function OutstandingPage() {
  const { t, i18n } = useTranslation();
  const run = useApiAction();
  const { canAccess } = usePermissions();
  const canSend = canAccess(["messages.send"]);
  const classes = useGetClassesQuery({});
  const [exportReport, { isLoading: exporting }] = useExportReportMutation();
  const [filters, setFilters] = useState({ q: "", classId: "", months: "", sort: "amount", page: 1 });
  const [reminding, setReminding] = useState(null);
  const set = useCallback((change) => setFilters((current) => ({ ...current, page: 1, ...change })), []);
  const search = useCallback((q) => set({ q }), [set]);
  const query = useGetOutstandingQuery(filters);

  const columns = [
    {
      accessorKey: "full_name",
      header: t("fees.student"),
      enableSorting: false,
      cell: ({ row: { original: row } }) => (
        <Link to={`/students/${row.id}/fees`} className="font-medium hover:underline">
          {row.full_name}
          <span className="block text-xs font-normal text-muted-foreground">
            {[row.class_name ?? t(row.status === "active" ? "students.withoutClass" : `students.status.${row.status}`), row.student_code].join(" · ")}
          </span>
        </Link>
      ),
    },
    {
      accessorKey: "owed",
      header: () => <MoneyHeader>{t("fees.owed")}</MoneyHeader>,
      cell: ({ getValue }) => <Money value={getValue()} className="font-medium" />,
    },
    {
      accessorKey: "overdue",
      header: () => <MoneyHeader>{t("fees.overdue")}</MoneyHeader>,
      cell: ({ getValue }) => <Money value={getValue()} />,
    },
    {
      accessorKey: "overdue_periods",
      header: t("fees.monthsOverdue"),
      cell: ({ getValue }) =>
        getValue() ? <Badge variant={getValue() > 1 ? "destructive" : "secondary"}>{getValue()}</Badge> : "—",
    },
    {
      id: "remind",
      header: () => <span className="sr-only">{t("fees.remind")}</span>,
      cell: ({ row: { original: row } }) =>
        !canSend ? null : row.parent ? (
          <Button variant="outline" size="sm" onClick={() => setReminding([row])}>
            <MessageCircleIcon />
            {t("fees.remind")}
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">{t("fees.noPhone")}</span>
        ),
    },
  ];

  return (
    <PageContainer variant="full">
      <PageHeader title={t("nav.outstanding")} description={t("fees.outstandingSubtitle")}>
        {canAccess(["fees.reports.view"]) ? (
          <Button
            variant="outline"
            disabled={exporting}
            onClick={() => run(exportReport({ ...filters, report: "outstanding", lang: i18n.language }))}
          >
            <DownloadIcon />
            Excel
          </Button>
        ) : null}
      </PageHeader>
      <div className="grid grid-cols-2 items-end gap-3 sm:flex">
        <SearchInput
          className="col-span-2 sm:max-w-xs"
          aria-label={t("students.search")}
          placeholder={t("students.search")}
          onSearch={search}
        />
        <FilterSelect
          id="owing-class"
          label={t("students.class")}
          value={filters.classId}
          onChange={(classId) => set({ classId })}
          options={[
            { value: "", label: t("students.allClasses") },
            ...(classes.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
          ]}
        />
        <FilterSelect
          id="owing-months"
          label={t("fees.monthsOverdue")}
          value={filters.months}
          onChange={(months) => set({ months })}
          options={[
            { value: "", label: t("activity.all") },
            ...[1, 2, 3, 6].map((count) => ({ value: count, label: t("fees.orMore", { count }) })),
          ]}
        />
        <FilterSelect
          id="owing-sort"
          className="col-span-2"
          label={t("fees.sort")}
          value={filters.sort}
          onChange={(sort) => set({ sort })}
          options={["amount", "months", "name"].map((value) => ({ value, label: t(`fees.sorts.${value}`) }))}
        />
      </div>
      <AsyncContent query={query}>
        {({ data, meta, totals }) => {
          const reachable = data.filter((row) => row.parent);
          return (
            <>
              <Figures
                figures={[
                  { label: t("fees.owed"), value: totals.owed, strong: true },
                  { label: t("fees.overdue"), value: totals.overdue },
                ]}
              />
              <DataTable
                columns={columns}
                data={data}
                pageSize={meta.pageSize}
                searchable={false}
                enableViewToggle={false}
                enableColumnSelection={false}
                enablePrint={false}
                emptyMessage={t("fees.nobodyOwes")}
                toolbar={
                  canSend && reachable.length > 1 ? (
                    <Button variant="outline" onClick={() => setReminding(reachable)}>
                      <MessageCircleIcon />
                      {t("fees.remindAll", { count: reachable.length })}
                    </Button>
                  ) : null
                }
                footer={<Pager meta={meta} onPage={(page) => set({ page })} />}
              />
            </>
          );
        }}
      </AsyncContent>
      {reminding ? <MessageDialog messages={reminding.map(reminderOf)} onClose={() => setReminding(null)} /> : null}
    </PageContainer>
  );
}
