import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PercentIcon, PlusIcon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { DataTable } from "@/components/common/DataTable";
import { FormDialog } from "@/components/common/FormDialog";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { RowActions } from "@/components/common/RowActions";
import { Button } from "@/components/ui/button";
import {
  useCreateDiscountMutation,
  useGetFeeItemsQuery,
  useGetPeriodsQuery,
  useGetStatementQuery,
} from "@/features/fees/api/feesApiSlice";
import { Balance } from "@/features/fees/components/Balance";
import { Discounts } from "@/features/fees/components/Discounts";
import { FeeStatus, Money, MoneyHeader } from "@/features/fees/components/feeUi";
import { useFeeActions } from "@/features/fees/components/useFeeActions";
import { useApiAction } from "@/hooks/useApiAction";
import { usePermissions } from "@/hooks/usePermissions";
import { formatDate } from "@/lib/format";

const ANY = "0";
const PLAIN = { searchable: false, enableViewToggle: false, enableColumnSelection: false, enablePrint: false };

function DiscountDialog({ student, onClose }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const items = useGetFeeItemsQuery({});
  const periods = useGetPeriodsQuery({});
  const [createDiscount] = useCreateDiscountMutation();
  if (!items.data || !periods.data) return null;

  const options = (rows) => rows.map(({ id, name }) => ({ value: id, label: name }));
  const firstOpen = periods.data.find((period) => !period.invoices) ?? periods.data.at(-1);

  return (
    <FormDialog
      title={t("fees.newDiscount")}
      description={t("fees.newDiscountHint", { name: student.full_name })}
      initial={{ type: "percent", fee_item_id: ANY, start_period_id: firstOpen?.id, end_period_id: ANY }}
      schema={{
        type: {
          type: "select",
          label: t("fees.discountType"),
          required: true,
          options: ["percent", "fixed"].map((value) => ({ value, label: t(`fees.discountTypes.${value}`) })),
        },
        value: { type: "text", inputMode: "decimal", label: t("fees.discountValue"), required: true },
        fee_item_id: {
          type: "select",
          label: t("fees.item"),
          fullWidth: true,
          options: [{ value: ANY, label: t("fees.allItems") }, ...options(items.data)],
        },
        start_period_id: {
          type: "select",
          label: t("fees.fromPeriod"),
          placeholder: t("common.select"),
          required: true,
          options: options(periods.data),
        },
        end_period_id: {
          type: "select",
          label: t("fees.toPeriod"),
          options: [{ value: ANY, label: t("fees.untilStopped") }, ...options(periods.data)],
        },
        reason: { type: "textarea", label: t("form.reason"), rows: 2, required: true },
      }}
      submitLabel={t("common.save")}
      onSubmit={(values) => {
        const chosen = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value === ANY ? null : value]));
        return run(createDiscount({ student_id: student.id, ...chosen }), t("common.saved"));
      }}
      onClose={onClose}
    />
  );
}

const Section = ({ title, children }) => (
  <section className="flex flex-col gap-3">
    <h2 className="text-lg font-semibold">{title}</h2>
    {children}
  </section>
);

export default function StatementPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const { canAccess } = usePermissions();
  const canDiscount = canAccess(["fees.discounts.manage"]);
  const query = useGetStatementQuery(id);
  const { invoiceActions, paymentActions, feeDialog } = useFeeActions();
  const [adding, setAdding] = useState(false);

  const actionColumn = (actionsOf) => ({
    id: "actions",
    header: () => <span className="sr-only">{t("common.actions")}</span>,
    cell: ({ row }) => <RowActions actions={actionsOf(row.original)} />,
  });
  const moneyColumn = (key, label) => ({
    accessorKey: key,
    header: () => <MoneyHeader>{t(label)}</MoneyHeader>,
    cell: ({ row, getValue }) => (
      <Money
        value={getValue()}
        className={["void", "cancelled"].includes(row.original.status) ? "text-muted-foreground line-through" : undefined}
      />
    ),
  });

  const lineColumns = [
    {
      accessorKey: "item.name",
      id: "item",
      header: t("fees.item"),
      cell: ({ row: { original: line } }) => (
        <span className="block">
          <b className="font-medium">{line.item.name}</b>
          <span className="block text-xs text-muted-foreground">{line.period.name}</span>
        </span>
      ),
    },
    {
      ...moneyColumn("net", "fees.toPay"),
      cell: ({ row: { original: line } }) => (
        <span>
          <Money value={line.net} className={line.status === "void" ? "text-muted-foreground line-through" : undefined} />
          {Number(line.discount) ? (
            <span className="flex justify-end gap-1 text-xs text-muted-foreground">
              {t("fees.discount")} <Money value={line.discount} />
            </span>
          ) : null}
        </span>
      ),
    },
    moneyColumn("paid", "fees.paid"),
    { accessorKey: "due_date", header: t("fees.dueDate"), cell: ({ getValue }) => formatDate(getValue()) },
    {
      accessorKey: "status",
      header: t("users.status"),
      cell: ({ row: { original: line } }) => (
        <span className="whitespace-normal">
          <FeeStatus status={line.status} />
          {line.void_reason ? <span className="block text-xs text-muted-foreground">{line.void_reason}</span> : null}
        </span>
      ),
    },
    actionColumn(invoiceActions),
  ];
  const paymentColumns = [
    {
      accessorKey: "receipt_no",
      header: t("fees.receiptNo"),
      cell: ({ row, getValue }) => (
        <Link to={`/fees/receipts/${row.original.id}`} className="font-medium whitespace-nowrap underline underline-offset-4">
          {getValue()}
        </Link>
      ),
    },
    moneyColumn("amount", "fees.amount"),
    { accessorKey: "paid_on", header: t("fees.date"), cell: ({ getValue }) => formatDate(getValue()) },
    { id: "method", accessorFn: ({ method }) => t(`fees.method.${method}`), header: t("fees.methodLabel") },
    {
      accessorKey: "status",
      header: t("users.status"),
      cell: ({ row: { original: payment } }) => (
        <span className="whitespace-normal">
          <FeeStatus status={payment.status} />
          {payment.cancel_reason ? <span className="block text-xs text-muted-foreground">{payment.cancel_reason}</span> : null}
        </span>
      ),
    },
    actionColumn(paymentActions),
  ];

  return (
    <PageContainer>
      <PageHeader title={t("fees.statementTitle")} backTo={`/students/${id}`}>
        {query.data && canDiscount && query.data.student.status === "active" ? (
          <Button variant="outline" onClick={() => setAdding(true)}>
            <PercentIcon />
            {t("fees.addDiscount")}
          </Button>
        ) : null}
        {canAccess(["fees.payments.create"]) ? (
          <Button nativeButton={false} render={<Link to={`/fees/payments/new?student=${id}`} />}>
            <PlusIcon />
            {t("nav.newPayment")}
          </Button>
        ) : null}
      </PageHeader>
      <AsyncContent query={query}>
        {({ student, class: current, balance, lines, payments }) => (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
              <div>
                <p className="text-lg font-semibold">{student.full_name}</p>
                <p className="text-sm text-muted-foreground">
                  {[current?.name, student.student_code].filter(Boolean).join(" · ")}
                </p>
              </div>
              <Balance value={balance} className="text-lg" />
            </div>
            <Section title={t("nav.invoices")}>
              <DataTable {...PLAIN} columns={lineColumns} data={lines} pageSize={20} emptyMessage={t("fees.nothingBilled")} />
            </Section>
            <Section title={t("nav.payments")}>
              <DataTable {...PLAIN} columns={paymentColumns} data={payments} emptyMessage={t("fees.nothingPaid")} />
            </Section>
            {canDiscount ? <Discounts studentId={student.id} /> : null}
            {adding ? <DiscountDialog student={student} onClose={() => setAdding(false)} /> : null}
          </>
        )}
      </AsyncContent>
      {feeDialog}
    </PageContainer>
  );
}
