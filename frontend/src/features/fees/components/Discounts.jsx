import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { BanIcon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { DataTable } from "@/components/common/DataTable";
import { RowActions } from "@/components/common/RowActions";
import { Badge } from "@/components/ui/badge";
import { useGetDiscountsQuery, useStopDiscountMutation } from "@/features/fees/api/feesApiSlice";
import { useMoney } from "@/features/fees/components/useMoney";
import { useApiAction } from "@/hooks/useApiAction";

/** Of one student, or of the whole school. New ones are added on the student's fee page. */
export function Discounts({ studentId }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const money = useMoney();
  const query = useGetDiscountsQuery({ studentId });
  const [stopDiscount] = useStopDiscountMutation();
  const [toStop, setToStop] = useState(null);

  const columns = [
    !studentId && {
      accessorKey: "student.full_name",
      id: "student",
      header: t("fees.student"),
      cell: ({ row: { original: of } }) => (
        <Link to={`/students/${of.student.id}/fees`} className="font-medium hover:underline">
          {of.student.full_name}
        </Link>
      ),
    },
    {
      accessorKey: "value",
      header: t("fees.discount"),
      cell: ({ row: { original: of } }) => (
        <b className="font-medium tabular-nums">{of.type === "percent" ? `${Number(of.value)}%` : money(of.value)}</b>
      ),
    },
    { id: "item", accessorFn: (of) => of.item?.name ?? t("fees.allItems"), header: t("fees.item") },
    {
      id: "periods",
      accessorFn: (of) => `${of.start_period.name} – ${of.end_period?.name ?? "…"}`,
      header: t("fees.period"),
    },
    {
      accessorKey: "reason",
      header: t("form.reason"),
      cell: ({ row: { original: of } }) => (
        <span className="whitespace-normal">
          {of.reason}
          {of.approver ? <span className="block text-xs text-muted-foreground">{of.approver}</span> : null}
        </span>
      ),
    },
    {
      id: "status",
      accessorFn: (of) => t(of.is_active ? "common.active" : "fees.stopped"),
      header: t("users.status"),
      cell: ({ row, getValue }) => <Badge variant={row.original.is_active ? "outline" : "secondary"}>{getValue()}</Badge>,
    },
    {
      id: "actions",
      header: () => <span className="sr-only">{t("common.actions")}</span>,
      cell: ({ row: { original: of } }) => (
        <RowActions
          actions={[of.is_active && { label: t("fees.stop"), icon: BanIcon, destructive: true, onSelect: () => setToStop(of) }]}
        />
      ),
    },
  ].filter(Boolean);

  return (
    <>
      <AsyncContent query={query}>
        {(discounts) =>
          // On a student's page the section is only there when it has something to say
          studentId && !discounts.length ? null : (
            <>
              {studentId ? <h2 className="text-lg font-semibold">{t("fees.discounts")}</h2> : null}
              <DataTable
                columns={columns}
                data={discounts}
                searchable={!studentId}
                enableViewToggle={false}
                enableColumnSelection={false}
                enablePrint={false}
                emptyMessage={t("fees.noDiscounts")}
              />
            </>
          )
        }
      </AsyncContent>
      {toStop ? (
        <ConfirmDialog
          title={t("fees.stopTitle")}
          description={t("fees.stopHint")}
          confirmLabel={t("fees.stop")}
          destructive
          onConfirm={() => run(stopDiscount({ id: toStop.id }), t("common.saved"))}
          onClose={() => setToStop(null)}
        />
      ) : null}
    </>
  );
}
