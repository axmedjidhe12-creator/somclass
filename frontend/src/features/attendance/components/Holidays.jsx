import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { FormDialog } from "@/components/common/FormDialog";
import { Button } from "@/components/ui/button";
import {
  useCreateHolidayMutation,
  useDeleteHolidayMutation,
  useGetHolidaysQuery,
} from "@/features/attendance/api/attendanceApiSlice";
import { useApiAction } from "@/hooks/useApiAction";
import { formatDate } from "@/lib/format";

/** Days of the active year without school; no attendance is taken on them. */
export function Holidays() {
  const { t } = useTranslation();
  const run = useApiAction();
  const query = useGetHolidaysQuery({});
  const [createHoliday] = useCreateHolidayMutation();
  const [deleteHoliday] = useDeleteHolidayMutation();
  const [adding, setAdding] = useState(false);
  const [toDelete, setToDelete] = useState(null);

  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="flex items-center justify-between gap-3 border-b bg-muted/50 px-4 py-3">
        <div>
          <h2 className="font-semibold">{t("holidays.title")}</h2>
          <p className="text-sm text-muted-foreground">{t("holidays.hint")}</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
          <PlusIcon />
          {t("holidays.add")}
        </Button>
      </div>
      <AsyncContent query={query}>
        {(holidays) =>
          holidays.length ? (
            <ul className="divide-y">
              {holidays.map((item) => (
                <li key={item.id} className="flex items-center gap-3 px-4 py-1.5 text-sm">
                  <div className="flex min-w-0 flex-1 flex-col sm:flex-row sm:gap-4">
                    <span className="font-medium sm:w-48">{item.name}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {formatDate(item.start_date)}
                      {item.end_date === item.start_date ? null : ` – ${formatDate(item.end_date)}`}
                    </span>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => setToDelete(item)}>
                    <Trash2Icon />
                    <span className="sr-only">{t("holidays.deleteTitle", { name: item.name })}</span>
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-4 text-sm text-muted-foreground">{t("holidays.empty")}</p>
          )
        }
      </AsyncContent>
      {adding ? (
        <FormDialog
          title={t("holidays.add")}
          schema={{
            name: { type: "text", label: t("holidays.name"), required: true, fullWidth: true },
            start_date: { type: "date", label: t("years.start"), required: true },
            end_date: { type: "date", label: t("years.end"), helperText: t("holidays.endHint") },
          }}
          submitLabel={t("common.save")}
          onSubmit={(values) => run(createHoliday(values), t("common.saved"))}
          onClose={() => setAdding(false)}
        />
      ) : null}
      {toDelete ? (
        <ConfirmDialog
          title={t("holidays.deleteTitle", { name: toDelete.name })}
          description={t("holidays.deleteHint")}
          confirmLabel={t("common.delete")}
          destructive
          onConfirm={() => run(deleteHoliday(toDelete.id), t("common.deleted"))}
          onClose={() => setToDelete(null)}
        />
      ) : null}
    </section>
  );
}
