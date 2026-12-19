import { useCallback, useState } from "react";
import { useSelector } from "react-redux";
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
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useGetClassesQuery } from "@/features/academics/api/academicsApiSlice";
import { selectCurrentUser } from "@/features/auth/store/authSlice";
import { useExportReportMutation, useGetOutstandingQuery } from "@/features/fees/api/feesApiSlice";
import { Figures, Money, MoneyHeader } from "@/features/fees/components/feeUi";
import { useMoney } from "@/features/fees/components/useMoney";
import { useApiAction } from "@/hooks/useApiAction";
import { usePermissions } from "@/hooks/usePermissions";
import { whatsappLink } from "@/lib/format";

/** One parent after the other: WhatsApp opens with the text, the user sends it. */
function ReminderSteps({ rows, onClose }) {
  const { t } = useTranslation();
  const money = useMoney();
  const school = useSelector(selectCurrentUser).school.name;
  const [step, setStep] = useState(0);
  const row = rows[step];
  const last = step === rows.length - 1;
  const text = t("fees.reminderMessage", { school, parent: row.parent.name, name: row.full_name, amount: money(row.owed) });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {rows.length > 1 ? `${step + 1} / ${rows.length}: ` : null}
            {row.parent.name}
          </DialogTitle>
          <DialogDescription>{t("fees.reminderHint", { phone: row.parent.phone })}</DialogDescription>
        </DialogHeader>
        <p className="rounded-lg border bg-muted/50 p-4 text-sm whitespace-pre-line">{text}</p>
        <DialogFooter className="flex-wrap">
          <Button variant="ghost" onClick={last ? onClose : () => setStep(step + 1)}>
            {t(last ? "common.close" : "fees.nextParent")}
          </Button>
          <Button
            nativeButton={false}
            render={<a href={whatsappLink(row.parent.phone, text)} target="_blank" rel="noreferrer" />}
          >
            <MessageCircleIcon />
            {t("fees.openWhatsapp")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function OutstandingPage() {
  const { t, i18n } = useTranslation();
  const run = useApiAction();
  const { canAccess } = usePermissions();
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
        row.parent ? (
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
                  reachable.length > 1 ? (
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
      {reminding ? <ReminderSteps rows={reminding} onClose={() => setReminding(null)} /> : null}
    </PageContainer>
  );
}
