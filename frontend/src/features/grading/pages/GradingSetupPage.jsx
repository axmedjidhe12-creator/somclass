import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CheckIcon, CopyIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { ContentPanel } from "@/components/common/ContentPanel";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { RowActions } from "@/components/common/RowActions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  useCreateTemplateMutation,
  useDeleteTemplateMutation,
  useGetBandsQuery,
  useGetTemplatesQuery,
  useMakeDefaultTemplateMutation,
  useSaveBandsMutation,
  useUpdateTemplateMutation,
} from "@/features/grading/api/gradingApiSlice";
import { MarksDialog } from "@/features/grading/components/MarksDialog";
import { useBands } from "@/features/grading/hooks/useBands";
import { useApiAction } from "@/hooks/useApiAction";

const toRows = (template) => template.components.map(({ name, max_mark }) => ({ text: name, mark: Number(max_mark) }));

/** How the 100 marks of a subject are divided over its exams. */
function TemplateDialog({ template, onClose }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const [createTemplate] = useCreateTemplateMutation();
  const [updateTemplate] = useUpdateTemplateMutation();

  return (
    <MarksDialog
      title={t(template.id ? "grading.edit" : "grading.new")}
      description={t(template.used ? "grading.usedHint" : "grading.sumHint")}
      name={{ label: t("form.name"), value: template.name }}
      rows={template.rows}
      textLabel={t("grading.exam")}
      markLabel={t("grading.maxMark")}
      locked={template.used}
      summary={(rows) => {
        const sum = rows.reduce((total, { mark }) => total + (mark || 0), 0);
        return { text: t("grading.sum", { sum }), wrong: sum !== 100 };
      }}
      onSave={({ name, rows }) => {
        const body = { name, components: rows.map(({ text, mark }) => ({ name: text, max_mark: mark })) };
        return run(template.id ? updateTemplate({ id: template.id, ...body }) : createTemplate(body), t("common.saved"));
      }}
      onClose={onClose}
    />
  );
}

function Templates({ onEdit }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const query = useGetTemplatesQuery();
  const [makeDefault] = useMakeDefaultTemplateMutation();
  const [deleteTemplate] = useDeleteTemplateMutation();
  const [toDelete, setToDelete] = useState(null);

  return (
    <AsyncContent query={query}>
      {(templates) => (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {templates.map((template) => (
            <li key={template.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {template.name}
                  {template.is_default ? <Badge variant="secondary">{t("grading.default")}</Badge> : null}
                </p>
                <p className="text-sm text-muted-foreground">
                  {template.components.map(({ name, max_mark }) => `${name} ${Number(max_mark)}`).join(" + ")} = 100
                </p>
                {template.subjects ? (
                  <p className="text-sm text-muted-foreground">{t("grading.chosenBy", { count: template.subjects })}</p>
                ) : null}
              </div>
              <RowActions
                actions={[
                  !template.is_default && {
                    label: t("grading.makeDefault"),
                    icon: CheckIcon,
                    onSelect: () => run(makeDefault(template.id), t("common.saved")),
                  },
                  {
                    label: t("common.edit"),
                    icon: PencilIcon,
                    onSelect: () => onEdit({ id: template.id, name: template.name, used: template.used, rows: toRows(template) }),
                  },
                  {
                    label: t("grading.copy"),
                    icon: CopyIcon,
                    onSelect: () => onEdit({ name: "", rows: toRows(template) }),
                  },
                  !template.is_default &&
                    !template.used && {
                      label: t("common.delete"),
                      icon: Trash2Icon,
                      destructive: true,
                      onSelect: () => setToDelete(template),
                    },
                ]}
              />
            </li>
          ))}
          {toDelete ? (
            <ConfirmDialog
              title={t("grading.deleteTitle", { name: toDelete.name })}
              description={t("grading.deleteHint")}
              confirmLabel={t("common.delete")}
              destructive
              onConfirm={() => run(deleteTemplate(toDelete.id), t("common.deleted"))}
              onClose={() => setToDelete(null)}
            />
          ) : null}
        </ul>
      )}
    </AsyncContent>
  );
}

function BandList({ scale }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const bands = useBands(scale);
  const [saveBands] = useSaveBandsMutation();
  const [editing, setEditing] = useState(false);

  return (
    <ContentPanel title={t("grading.bands")} description={t("grading.bandsHint", { mark: scale.pass_mark })}>
      <ul className="mb-4 flex flex-col gap-1 text-sm">
        {bands.map(({ min, label }, index) => (
          <li key={min} className="flex gap-4">
            <span className="w-24 tabular-nums">
              {index ? (min === bands[index - 1].min - 1 ? min : `${min} – <${bands[index - 1].min}`) : `${min} – 100`}
            </span>
            <span className="font-medium">{label}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
          <PencilIcon />
          {t("common.edit")}
        </Button>
        {scale.bands ? (
          <Button variant="ghost" size="sm" onClick={() => run(saveBands(null), t("common.saved"))}>
            {t("grading.usualBands")}
          </Button>
        ) : null}
      </div>
      {editing ? (
        <MarksDialog
          title={t("grading.bands")}
          description={t("grading.bandsEditHint")}
          rows={bands.map(({ min, label }) => ({ text: label, mark: min }))}
          textLabel={t("grading.bandName")}
          markLabel={t("grading.from")}
          summary={(rows) => {
            const marks = rows.map(({ mark }) => mark);
            const wrong =
              !marks.includes(0) ||
              new Set(marks).size !== marks.length ||
              marks.some((mark) => !Number.isInteger(mark) || mark < 0 || mark > 100);
            return { text: wrong ? t("grading.bandsWrong") : "", wrong };
          }}
          onSave={({ rows }) =>
            run(saveBands(rows.map(({ text, mark }) => ({ min: mark, label: text }))), t("common.saved"))
          }
          onClose={() => setEditing(false)}
        />
      ) : null}
    </ContentPanel>
  );
}

export default function GradingSetupPage() {
  const { t } = useTranslation();
  const bands = useGetBandsQuery();
  // { id, name, used, rows }; without an id a new one
  const [editing, setEditing] = useState(null);

  return (
    <PageContainer>
      <PageHeader title={t("nav.gradingSetup")} description={t("grading.subtitle")}>
        <Button onClick={() => setEditing({ name: "", rows: [{ text: "", mark: "" }] })}>
          <PlusIcon />
          {t("grading.new")}
        </Button>
      </PageHeader>
      <Templates onEdit={setEditing} />
      <AsyncContent query={bands}>{(scale) => <BandList scale={scale} />}</AsyncContent>
      {editing ? <TemplateDialog template={editing} onClose={() => setEditing(null)} /> : null}
    </PageContainer>
  );
}
