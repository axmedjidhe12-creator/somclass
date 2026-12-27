import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { FilePlusIcon, Undo2Icon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { DataTable } from "@/components/common/DataTable";
import { FormDialog } from "@/components/common/FormDialog";
import { FilterSelect } from "@/components/common/FilterSelect";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Pager } from "@/components/common/Pager";
import { RowActions } from "@/components/common/RowActions";
import { SearchInput } from "@/components/common/SearchInput";
import { Button } from "@/components/ui/button";
import { useGetClassesQuery } from "@/features/academics/api/academicsApiSlice";
import {
  useGetFeeItemsQuery,
  useGetInvoicesQuery,
  useGetPeriodsQuery,
  useUndoInvoicesMutation,
} from "@/features/fees/api/feesApiSlice";
import { FeeStatus, Figures, Money, MoneyHeader } from "@/features/fees/components/feeUi";
import { GenerateInvoices } from "@/features/fees/components/GenerateInvoices";
import { useFeeActions } from "@/features/fees/components/useFeeActions";
import { currentPeriod } from "@/features/fees/utils/payment";
import { useApiAction } from "@/hooks/useApiAction";
import { usePermissions } from "@/hooks/usePermissions";

const PAGE_SIZE = 20;
const ALL_ITEMS = "0";

function PeriodInvoices({ periods }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const { canAccess } = usePermissions();
  const classes = useGetClassesQuery({});
  const items = useGetFeeItemsQuery({});
  const [undoInvoices] = useUndoInvoicesMutation();
  const { invoiceActions, feeDialog } = useFeeActions();
  const [filters, setFilters] = useState({ billingPeriodId: currentPeriod(periods).id, classId: "", status: "", q: "", page: 1 });
  const [dialog, setDialog] = useState(null);
  const set = useCallback((change) => setFilters((current) => ({ ...current, page: 1, ...change })), []);
  const search = useCallback((q) => set({ q }), [set]);
  const query = useGetInvoicesQuery({ ...filters, pageSize: PAGE_SIZE });
  const period = periods.find(({ id }) => id === Number(filters.billingPeriodId));

  const undo = () =>
    setDialog(
      <FormDialog
        title={t("fees.undoTitle", { name: period.name })}
        description={t("fees.undoHint")}
        initial={{ fee_item_id: ALL_ITEMS }}
        schema={{
          fee_item_id: {
            type: "select",
            label: t("fees.item"),
            fullWidth: true,
            options: [
              { value: ALL_ITEMS, label: t("fees.allItems") },
              ...(items.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
            ],
          },
          reason: { type: "textarea", label: t("form.reason"), helperText: t("form.reasonHint", { count: 10 }), rows: 2, required: true },
        }}
        submitLabel={t("fees.undoDo")}
        onSubmit={async ({ fee_item_id: itemId, reason }) => {
          const body = { billing_period_id: period.id, fee_item_id: itemId === ALL_ITEMS ? null : itemId, reason };
          const result = await run(undoInvoices(body));
          if (result) toast.success(t("fees.undone", { count: result.deleted, kept: result.kept }));
          return result;
        }}
        onClose={() => setDialog(null)}
      />
    );

  const columns = [
    {
      accessorKey: "student.full_name",
      id: "student",
      header: t("fees.student"),
      enableSorting: false,
      cell: ({ row: { original: line } }) => (
        <Link to={`/students/${line.student.id}/fees`} className="font-medium hover:underline">
          {line.student.full_name}
          <span className="block text-xs font-normal text-muted-foreground">
            {[line.class?.name, line.student.student_code].filter(Boolean).join(" · ")}
          </span>
        </Link>
      ),
    },
    { accessorKey: "item.name", id: "item", header: t("fees.item") },
    ...["net", "paid"].map((key) => ({
      accessorKey: key,
      header: () => <MoneyHeader>{t(key === "net" ? "fees.toPay" : "fees.paid")}</MoneyHeader>,
      cell: ({ getValue }) => <Money value={getValue()} />,
    })),
    { accessorKey: "status", header: t("users.status"), cell: ({ getValue }) => <FeeStatus status={getValue()} /> },
    {
      id: "actions",
      header: () => <span className="sr-only">{t("common.actions")}</span>,
      cell: ({ row: { original: line } }) => <RowActions actions={invoiceActions(line)} />,
    },
  ];

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <FilterSelect
          id="invoice-period"
          className="w-full sm:w-64"
          label={t("fees.period")}
          value={filters.billingPeriodId}
          onChange={(billingPeriodId) => set({ billingPeriodId })}
          options={periods.map(({ id, name, invoices }) => ({
            value: id,
            label: invoices ? name : `${name} (${t("fees.notBilled")})`,
          }))}
        />
        <div className="flex flex-wrap gap-2">
          {canAccess(["fees.payments.cancel"]) && period.invoices ? (
            <Button variant="outline" onClick={undo}>
              <Undo2Icon />
              {t("fees.undo")}
            </Button>
          ) : null}
          {canAccess(["fees.invoices.generate"]) ? (
            <Button onClick={() => setDialog(<GenerateInvoices period={period} onClose={() => setDialog(null)} />)}>
              <FilePlusIcon />
              {t("fees.generate")}
            </Button>
          ) : null}
        </div>
      </div>
      <div className="grid grid-cols-2 items-end gap-3 sm:flex">
        <SearchInput
          className="col-span-2 sm:max-w-xs"
          aria-label={t("students.search")}
          placeholder={t("students.search")}
          onSearch={search}
        />
        <FilterSelect
          id="invoice-class"
          label={t("students.class")}
          value={filters.classId}
          onChange={(classId) => set({ classId })}
          options={[
            { value: "", label: t("students.allClasses") },
            ...(classes.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
          ]}
        />
        <FilterSelect
          id="invoice-status"
          label={t("users.status")}
          value={filters.status}
          onChange={(status) => set({ status })}
          options={[
            { value: "", label: t("fees.allStatuses") },
            ...["unpaid", "partial", "paid", "void"].map((value) => ({ value, label: t(`fees.status.${value}`) })),
          ]}
        />
      </div>
      <AsyncContent query={query}>
        {({ data, meta, totals }) => (
          <>
            <Figures
              figures={[
                { label: t("fees.gross"), value: totals.gross },
                { label: t("fees.discount"), value: totals.discount },
                { label: t("fees.expected"), value: totals.net },
                { label: t("fees.collected"), value: totals.paid },
                { label: t("fees.remaining"), value: totals.net - totals.paid, strong: true },
              ]}
            />
            <DataTable
              columns={columns}
              data={data}
              pageSize={PAGE_SIZE}
              searchable={false}
              enableViewToggle={false}
              enableColumnSelection={false}
              enablePrint={false}
              emptyMessage={t(period.invoices ? "activity.empty" : "fees.noInvoices")}
              footer={<Pager meta={meta} onPage={(page) => set({ page })} />}
            />
          </>
        )}
      </AsyncContent>
      {dialog}
      {feeDialog}
    </>
  );
}

export default function InvoicesPage() {
  const { t } = useTranslation();
  const { canAccess } = usePermissions();
  const query = useGetPeriodsQuery({});

  return (
    <PageContainer variant="full">
      <PageHeader title={t("nav.invoices")} description={t("fees.invoicesSubtitle")} />
      <AsyncContent query={query}>
        {(periods) =>
          periods.length ? (
            <PeriodInvoices periods={periods} />
          ) : (
            <div className="flex flex-col items-center gap-4 rounded-xl border bg-card p-8 text-center text-muted-foreground">
              <p>{t("fees.setupFirst")}</p>
              {canAccess(["fees.structure.manage"]) ? (
                <Button nativeButton={false} render={<Link to="/fees/setup" />}>
                  {t("nav.feeSetup")}
                </Button>
              ) : null}
            </div>
          )
        }
      </AsyncContent>
    </PageContainer>
  );
}
