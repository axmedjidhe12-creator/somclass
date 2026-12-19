import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { CalendarPlusIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { DataTable } from "@/components/common/DataTable";
import { FormDialog } from "@/components/common/FormDialog";
import { RowActions } from "@/components/common/RowActions";
import { Button } from "@/components/ui/button";
import {
  useCreatePeriodMutation,
  useDeletePeriodMutation,
  useGeneratePeriodsMutation,
  useGetPeriodsQuery,
  useUpdatePeriodMutation,
} from "@/features/fees/api/feesApiSlice";
import { useApiAction } from "@/hooks/useApiAction";
import { formatDate } from "@/lib/format";

export function BillingPeriods({ yearId, canManage }) {
  const { t, i18n } = useTranslation();
  const run = useApiAction();
  const query = useGetPeriodsQuery({ yearId });
  const [createPeriod] = useCreatePeriodMutation();
  const [generatePeriods] = useGeneratePeriodsMutation();
  const [updatePeriod] = useUpdatePeriodMutation();
  const [deletePeriod] = useDeletePeriodMutation();
  // The open dialog, if any
  const [dialog, setDialog] = useState(null);
  const close = () => setDialog(null);
  const form = (props) => setDialog(<FormDialog submitLabel={t("common.save")} onClose={close} {...props} />);

  const types = {
    type: {
      type: "select",
      label: t("fees.periodType"),
      required: true,
      fullWidth: true,
      options: ["month", "term"].map((value) => ({ value, label: t(`fees.type.${value}`) })),
    },
  };
  const periodFields = {
    name: { type: "text", label: t("form.name"), required: true, fullWidth: true },
    start_date: { type: "date", label: t("years.start"), required: true },
    end_date: { type: "date", label: t("years.end"), required: true },
    due_date: { type: "date", label: t("fees.dueDate"), helperText: t("fees.dueDateHint"), required: true, fullWidth: true },
  };

  const wizard = () =>
    form({
      title: t("fees.wizard"),
      description: t("fees.wizardHint"),
      initial: { type: "month", calendar: "gregorian", due_day: 10 },
      schema: {
        ...types,
        calendar: {
          type: "select",
          label: t("fees.calendar"),
          helperText: t("fees.calendarHint"),
          fullWidth: true,
          options: ["gregorian", "ethiopian"].map((value) => ({ value, label: t(`fees.calendars.${value}`) })),
        },
        due_day: {
          type: "text",
          inputMode: "numeric",
          label: t("fees.dueDay"),
          helperText: t("fees.dueDayHint"),
          required: true,
          fullWidth: true,
        },
      },
      submitLabel: t("fees.wizardDo"),
      onSubmit: async (values) => {
        const result = await run(generatePeriods({ ...values, academic_year_id: yearId, lang: i18n.language }));
        if (result) toast.success(t("fees.periodsAdded", { count: result.added }));
        return result;
      },
    });

  const add = () =>
    form({
      title: t("fees.newPeriod"),
      initial: { type: "month" },
      schema: { ...types, ...periodFields },
      onSubmit: (values) => run(createPeriod({ ...values, academic_year_id: yearId }), t("common.saved")),
    });

  const columns = [
    { accessorKey: "name", header: t("form.name"), cell: ({ getValue }) => <b className="font-medium">{getValue()}</b> },
    { id: "type", accessorFn: ({ type }) => t(`fees.type.${type}`), header: t("fees.periodType") },
    {
      accessorKey: "start_date",
      header: t("fees.dates"),
      cell: ({ row: { original: of } }) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatDate(of.start_date)} – {formatDate(of.end_date)}
        </span>
      ),
    },
    { accessorKey: "due_date", header: t("fees.dueDate"), cell: ({ getValue }) => formatDate(getValue()) },
    { accessorKey: "invoices", header: t("nav.invoices") },
    {
      id: "actions",
      header: () => <span className="sr-only">{t("common.actions")}</span>,
      cell: ({ row: { original: period } }) =>
        canManage ? (
          <RowActions
            actions={[
              {
                label: t("common.edit"),
                icon: PencilIcon,
                onSelect: () =>
                  form({
                    title: t("fees.editPeriod"),
                    initial: period,
                    schema: periodFields,
                    onSubmit: (values) => run(updatePeriod({ id: period.id, ...values }), t("common.saved")),
                  }),
              },
              !period.invoices && {
                label: t("common.delete"),
                icon: Trash2Icon,
                destructive: true,
                onSelect: () =>
                  setDialog(
                    <ConfirmDialog
                      title={t("subjects.deleteTitle", { name: period.name })}
                      description={t("common.cannotUndo")}
                      confirmLabel={t("common.delete")}
                      destructive
                      onConfirm={() => run(deletePeriod(period.id), t("common.deleted"))}
                      onClose={close}
                    />
                  ),
              },
            ]}
          />
        ) : null,
    },
  ];

  return (
    <>
      <AsyncContent query={query}>
        {(periods) => (
          <DataTable
            columns={columns}
            data={periods}
            pageSize={20}
            searchable={false}
            enableViewToggle={false}
            enableColumnSelection={false}
            enablePrint={false}
            emptyMessage={t("fees.noPeriods")}
            toolbar={
              canManage ? (
                <>
                  <Button variant="outline" onClick={add}>
                    <PlusIcon />
                    {t("fees.newPeriod")}
                  </Button>
                  <Button onClick={wizard}>
                    <CalendarPlusIcon />
                    {t("fees.wizard")}
                  </Button>
                </>
              ) : null
            }
          />
        )}
      </AsyncContent>
      {dialog}
    </>
  );
}
