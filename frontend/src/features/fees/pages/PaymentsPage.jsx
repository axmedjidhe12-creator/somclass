import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PlusIcon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { DataTable } from "@/components/common/DataTable";
import { FilterSelect } from "@/components/common/FilterSelect";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Pager } from "@/components/common/Pager";
import { RowActions } from "@/components/common/RowActions";
import { SearchInput } from "@/components/common/SearchInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useGetPaymentsQuery } from "@/features/fees/api/feesApiSlice";
import { FeeStatus, Money, MoneyHeader } from "@/features/fees/components/feeUi";
import { useFeeActions } from "@/features/fees/components/useFeeActions";
import { usePermissions } from "@/hooks/usePermissions";
import { formatDate } from "@/lib/format";

const PAGE_SIZE = 20;

export default function PaymentsPage() {
  const { t } = useTranslation();
  const { canAccess } = usePermissions();
  const { paymentActions, feeDialog } = useFeeActions();
  const [filters, setFilters] = useState({ q: "", from: "", to: "", method: "", status: "", page: 1 });
  const set = useCallback((change) => setFilters((current) => ({ ...current, page: 1, ...change })), []);
  const search = useCallback((q) => set({ q }), [set]);
  const query = useGetPaymentsQuery({ ...filters, pageSize: PAGE_SIZE });

  const columns = [
    {
      accessorKey: "receipt_no",
      header: t("fees.receiptNo"),
      enableSorting: false,
      cell: ({ row: { original: payment } }) => (
        <Link to={`/fees/receipts/${payment.id}`} className="font-medium whitespace-nowrap hover:underline">
          {payment.receipt_no}
        </Link>
      ),
    },
    {
      accessorKey: "student.full_name",
      id: "student",
      header: t("fees.student"),
      cell: ({ row: { original: payment } }) => (
        <Link to={`/students/${payment.student.id}/fees`} className="hover:underline">
          {payment.student.full_name}
        </Link>
      ),
    },
    {
      accessorKey: "amount",
      header: () => <MoneyHeader>{t("fees.amount")}</MoneyHeader>,
      cell: ({ row: { original: payment } }) => (
        <Money value={payment.amount} className={payment.status === "cancelled" ? "text-muted-foreground line-through" : "font-medium"} />
      ),
    },
    {
      id: "method",
      accessorFn: ({ method }) => t(`fees.method.${method}`),
      header: t("fees.methodLabel"),
      cell: ({ row, getValue }) => [getValue(), row.original.reference].filter(Boolean).join(" · "),
    },
    { accessorKey: "paid_on", header: t("fees.date"), cell: ({ getValue }) => formatDate(getValue()) },
    { accessorKey: "cashier", header: t("fees.cashier") },
    {
      accessorKey: "status",
      header: t("users.status"),
      cell: ({ getValue }) => <FeeStatus status={getValue()} />,
    },
    {
      id: "actions",
      header: () => <span className="sr-only">{t("common.actions")}</span>,
      cell: ({ row: { original: payment } }) => <RowActions actions={paymentActions(payment)} />,
    },
  ];

  return (
    <PageContainer variant="full">
      <PageHeader title={t("nav.payments")} description={t("fees.paymentsSubtitle")}>
        {canAccess(["fees.payments.create"]) ? (
          <Button nativeButton={false} render={<Link to="/fees/payments/new" />}>
            <PlusIcon />
            {t("nav.newPayment")}
          </Button>
        ) : null}
      </PageHeader>
      <div className="grid grid-cols-2 items-end gap-3 sm:flex">
        <SearchInput
          className="col-span-2 sm:max-w-xs"
          aria-label={t("fees.searchPayments")}
          placeholder={t("fees.searchPayments")}
          onSearch={search}
        />
        {["from", "to"].map((name) => (
          <div key={name} className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={`payment-${name}`}>{t(`activity.${name}`)}</Label>
            <Input
              id={`payment-${name}`}
              type="date"
              value={filters[name]}
              onChange={(event) => set({ [name]: event.target.value })}
            />
          </div>
        ))}
        <FilterSelect
          id="payment-method"
          label={t("fees.methodLabel")}
          value={filters.method}
          onChange={(method) => set({ method })}
          options={[
            { value: "", label: t("activity.all") },
            ...["cash", "bank", "mobile_money"].map((value) => ({ value, label: t(`fees.method.${value}`) })),
          ]}
        />
        <FilterSelect
          id="payment-status"
          label={t("users.status")}
          value={filters.status}
          onChange={(status) => set({ status })}
          options={[
            { value: "", label: t("activity.all") },
            ...["valid", "cancelled"].map((value) => ({ value, label: t(`fees.status.${value}`) })),
          ]}
        />
      </div>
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
            emptyMessage={t("fees.noPayments")}
            footer={<Pager meta={meta} onPage={(page) => set({ page })} />}
          />
        )}
      </AsyncContent>
      {feeDialog}
    </PageContainer>
  );
}
