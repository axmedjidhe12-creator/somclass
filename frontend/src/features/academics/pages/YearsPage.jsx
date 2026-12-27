import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CheckIcon, CopyIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { formatDate } from "@/lib/format";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { FormDialog } from "@/components/common/FormDialog";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { RowActions } from "@/components/common/RowActions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  useActivateYearMutation,
  useCopyYearMutation,
  useCreateTermMutation,
  useCreateYearMutation,
  useDeleteTermMutation,
  useDeleteYearMutation,
  useGetYearsQuery,
  useSetCurrentTermMutation,
  useUpdateTermMutation,
  useUpdateYearMutation,
} from "@/features/academics/api/academicsApiSlice";
import { splitIntoTerms } from "@/features/academics/utils/terms";
import { Holidays } from "@/features/attendance/components/Holidays";
import { useApiAction } from "@/hooks/useApiAction";

const Period = ({ of }) => (
  <span className="text-sm text-muted-foreground tabular-nums">
    {formatDate(of.start_date)} – {formatDate(of.end_date)}
  </span>
);

export default function YearsPage() {
  const { t } = useTranslation();
  const run = useApiAction();
  const query = useGetYearsQuery();
  const [createYear] = useCreateYearMutation();
  const [updateYear] = useUpdateYearMutation();
  const [deleteYear] = useDeleteYearMutation();
  const [activateYear] = useActivateYearMutation();
  const [copyYear] = useCopyYearMutation();
  const [createTerm] = useCreateTermMutation();
  const [updateTerm] = useUpdateTermMutation();
  const [deleteTerm] = useDeleteTermMutation();
  const [setCurrentTerm] = useSetCurrentTermMutation();
  // The open dialog, if any
  const [dialog, setDialog] = useState(null);
  const close = () => setDialog(null);
  const form = (props) => setDialog(<FormDialog submitLabel={t("common.save")} onClose={close} {...props} />);
  const confirm = (props) => setDialog(<ConfirmDialog onClose={close} {...props} />);

  const periodFields = (name) => ({
    name: { type: "text", required: true, fullWidth: true, ...name },
    start_date: { type: "date", label: t("years.start"), required: true },
    end_date: { type: "date", label: t("years.end"), required: true },
  });
  const yearFields = periodFields({ label: t("years.name"), placeholder: "2026/2027" });
  const termFields = periodFields({ label: t("years.termName"), placeholder: t("years.term", { number: 1 }) });

  const newYear = () =>
    form({
      title: t("years.new"),
      description: t("years.newHint"),
      initial: { term_count: "2" },
      schema: {
        ...yearFields,
        term_count: {
          type: "select",
          label: t("years.termCount"),
          helperText: t("years.termCountHint"),
          fullWidth: true,
          options: [2, 3, 4].map((count) => ({ value: count, label: t("years.terms", { count }) })),
        },
      },
      onSubmit: ({ term_count: count, ...values }) => {
        const names = (number) => t("years.term", { number });
        const terms = splitIntoTerms(values.start_date, values.end_date, Number(count), names);
        return run(createYear({ ...values, terms }), t("years.createdToast"));
      },
    });

  const yearActions = (year, years) => [
    { label: t("common.edit"), icon: PencilIcon, onSelect: () =>
        form({
          title: t("years.edit"),
          initial: year,
          schema: yearFields,
          onSubmit: (values) => run(updateYear({ id: year.id, ...values }), t("common.saved")),
        }) },
    { label: t("years.addTerm"), icon: PlusIcon, onSelect: () =>
        form({
          title: t("years.addTerm"),
          description: year.name,
          schema: termFields,
          onSubmit: (values) => run(createTerm({ yearId: year.id, ...values }), t("common.saved")),
        }) },
    years.length > 1 && {
      label: t("years.copy"),
      icon: CopyIcon,
      onSelect: () =>
        form({
          title: t("years.copy"),
          description: t("years.copyHint", { name: year.name }),
          schema: {
            from_year_id: {
              type: "select",
              label: t("years.copyFrom"),
              placeholder: t("common.select"),
              required: true,
              fullWidth: true,
              options: years
                .filter(({ id }) => id !== year.id)
                .map(({ id, name, classes }) => ({ value: id, label: `${name} (${t("years.classes", { count: classes })})` })),
            },
          },
          submitLabel: t("years.copyDo"),
          onSubmit: (values) => run(copyYear({ id: year.id, ...values }), t("years.copiedToast")),
        }),
    },
    !year.is_active &&
      !year.classes && {
        label: t("common.delete"),
        icon: Trash2Icon,
        destructive: true,
        onSelect: () =>
          confirm({
            title: t("years.deleteTitle", { name: year.name }),
            description: t("common.cannotUndo"),
            confirmLabel: t("common.delete"),
            destructive: true,
            onConfirm: () => run(deleteYear(year.id), t("common.deleted")),
          }),
      },
  ];

  const termActions = (term, year) => [
    year.is_active &&
      !term.is_current && {
        label: t("years.makeCurrent"),
        icon: CheckIcon,
        onSelect: () => run(setCurrentTerm(term.id), t("common.saved")),
      },
    { label: t("common.edit"), icon: PencilIcon, onSelect: () =>
        form({
          title: t("years.editTerm"),
          description: year.name,
          initial: term,
          schema: termFields,
          onSubmit: (values) => run(updateTerm({ id: term.id, ...values }), t("common.saved")),
        }) },
    !term.is_current && {
      label: t("common.delete"),
      icon: Trash2Icon,
      destructive: true,
      onSelect: () =>
        confirm({
          title: t("years.deleteTitle", { name: term.name }),
          description: t("common.cannotUndo"),
          confirmLabel: t("common.delete"),
          destructive: true,
          onConfirm: () => run(deleteTerm(term.id), t("common.deleted")),
        }),
    },
  ];

  const askActivate = (year) =>
    confirm({
      title: t("years.activateTitle", { name: year.name }),
      description: t("years.activateHint"),
      confirmLabel: t("years.activate"),
      onConfirm: () => run(activateYear(year.id), t("common.saved")),
    });

  return (
    <PageContainer>
      <PageHeader title={t("years.title")} description={t("years.subtitle")}>
        <Button onClick={newYear}>
          <PlusIcon />
          {t("years.new")}
        </Button>
      </PageHeader>
      <AsyncContent query={query}>
        {(years) =>
          years.length ? (
            years.map((year) => (
              <section key={year.id} className="overflow-hidden rounded-xl border bg-card">
                <div className="flex items-center gap-3 border-b bg-muted/50 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="flex flex-wrap items-center gap-2 font-semibold">
                      {year.name}
                      {year.is_active ? <Badge variant="success">{t("years.active")}</Badge> : null}
                    </h2>
                    <Period of={year} />
                  </div>
                  {year.is_active ? null : (
                    <Button variant="outline" size="sm" onClick={() => askActivate(year)}>
                      {t("years.activate")}
                    </Button>
                  )}
                  <RowActions actions={yearActions(year, years)} />
                </div>
                {year.terms.length ? (
                  <ul className="divide-y">
                    {year.terms.map((term) => (
                      <li key={term.id} className="flex items-center gap-3 px-4 py-2">
                        <div className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-4">
                          <span className="flex items-center gap-2 text-sm font-medium sm:w-48">
                            {term.name}
                            {term.is_current ? <Badge variant="secondary">{t("years.current")}</Badge> : null}
                          </span>
                          <Period of={term} />
                        </div>
                        <RowActions actions={termActions(term, year)} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="p-4 text-sm text-muted-foreground">{t("years.noTerms")}</p>
                )}
              </section>
            ))
          ) : (
            <p className="rounded-xl border bg-card p-8 text-center text-muted-foreground">{t("years.empty")}</p>
          )
        }
      </AsyncContent>
      {query.data?.some((year) => year.is_active) ? <Holidays /> : null}
      {dialog}
    </PageContainer>
  );
}
