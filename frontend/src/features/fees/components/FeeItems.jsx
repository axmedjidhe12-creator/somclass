import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { DataTable } from "@/components/common/DataTable";
import { FormDialog } from "@/components/common/FormDialog";
import { RowActions } from "@/components/common/RowActions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useGetClassesQuery } from "@/features/academics/api/academicsApiSlice";
import {
  useCreateFeeItemMutation,
  useDeleteFeeItemMutation,
  useGetFeeItemsQuery,
  useUpdateFeeItemMutation,
} from "@/features/fees/api/feesApiSlice";
import { Money, MoneyHeader } from "@/features/fees/components/feeUi";
import { useApiAction } from "@/hooks/useApiAction";

const FREQUENCIES = ["monthly", "termly", "one_time"];

export function FeeItems({ yearId, canManage }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const query = useGetFeeItemsQuery({ yearId });
  const classes = useGetClassesQuery({ yearId });
  const [createItem] = useCreateFeeItemMutation();
  const [updateItem] = useUpdateFeeItemMutation();
  const [deleteItem] = useDeleteFeeItemMutation();
  // { item } to edit, {} for a new one
  const [editing, setEditing] = useState(null);
  const [toDelete, setToDelete] = useState(null);

  const classNames = (item) => item.classes.map(({ name }) => name).join(", ") || t("fees.allClasses");
  const columns = [
    { accessorKey: "name", header: t("fees.itemName"), cell: ({ getValue }) => <b className="font-medium">{getValue()}</b> },
    {
      accessorKey: "amount",
      header: () => <MoneyHeader>{t("fees.amount")}</MoneyHeader>,
      cell: ({ getValue }) => <Money value={getValue()} />,
    },
    { id: "frequency", accessorFn: (item) => t(`fees.frequency.${item.frequency}`), header: t("fees.frequencyLabel") },
    { id: "classes", accessorFn: classNames, header: t("nav.classes"), cell: ({ getValue }) => <span className="whitespace-normal">{getValue()}</span> },
    {
      id: "status",
      accessorFn: (item) => t(item.is_active ? "common.active" : "common.inactive"),
      header: t("users.status"),
      cell: ({ row, getValue }) => <Badge variant={row.original.is_active ? "outline" : "secondary"}>{getValue()}</Badge>,
    },
    {
      id: "actions",
      header: () => <span className="sr-only">{t("common.actions")}</span>,
      cell: ({ row: { original: item } }) =>
        canManage ? (
          <RowActions
            actions={[
              { label: t("common.edit"), icon: PencilIcon, onSelect: () => setEditing({ item }) },
              !item.invoices && {
                label: t("common.delete"),
                icon: Trash2Icon,
                destructive: true,
                onSelect: () => setToDelete(item),
              },
            ]}
          />
        ) : null,
    },
  ];

  const item = editing?.item;
  const save = (values) =>
    run(
      item ? updateItem({ id: item.id, ...values }) : createItem({ ...values, academic_year_id: yearId }),
      t("common.saved")
    );

  return (
    <>
      <AsyncContent query={query}>
        {(items) => (
          <DataTable
            columns={columns}
            data={items}
            searchable={false}
            enableViewToggle={false}
            enableColumnSelection={false}
            enablePrint={false}
            emptyMessage={t("fees.noItems")}
            toolbar={
              canManage ? (
                <Button onClick={() => setEditing({})}>
                  <PlusIcon />
                  {t("fees.newItem")}
                </Button>
              ) : null
            }
          />
        )}
      </AsyncContent>
      {editing ? (
        <FormDialog
          title={t(item ? "fees.editItem" : "fees.newItem")}
          description={t(item?.invoices ? "fees.editItemHint" : "fees.newItemHint")}
          initial={
            item
              ? { ...item, class_ids: item.classes.map(({ id }) => id) }
              : { frequency: "monthly", priority: (query.data?.length ?? 0) + 1, class_ids: [] }
          }
          schema={{
            name: { type: "text", label: t("fees.itemName"), placeholder: t("fees.itemExample"), required: true, fullWidth: true },
            amount: { type: "text", inputMode: "decimal", label: t("fees.amount"), required: true },
            frequency: {
              type: "select",
              label: t("fees.frequencyLabel"),
              required: true,
              options: FREQUENCIES.map((value) => ({ value, label: t(`fees.frequency.${value}`) })),
            },
            class_ids: {
              type: "checklist",
              label: t("nav.classes"),
              helperText: t("fees.classesHint"),
              fullWidth: true,
              options: (classes.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
            },
            priority: {
              type: "text",
              inputMode: "numeric",
              label: t("fees.priority"),
              helperText: t("fees.priorityHint"),
              required: true,
              fullWidth: true,
            },
            ...(item && { is_active: { type: "switch", label: t("fees.itemActive"), fullWidth: true } }),
          }}
          submitLabel={t("common.save")}
          onSubmit={save}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {toDelete ? (
        <ConfirmDialog
          title={t("subjects.deleteTitle", { name: toDelete.name })}
          description={t("common.cannotUndo")}
          confirmLabel={t("common.delete")}
          destructive
          onConfirm={() => run(deleteItem(toDelete.id), t("common.deleted"))}
          onClose={() => setToDelete(null)}
        />
      ) : null}
    </>
  );
}
