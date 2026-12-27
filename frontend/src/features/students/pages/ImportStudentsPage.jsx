import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CheckCircle2Icon, DownloadIcon, TriangleAlertIcon, UploadIcon } from "lucide-react";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ContentPanel } from "@/components/common/ContentPanel";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useGetYearsQuery } from "@/features/academics/api/academicsApiSlice";
import { NoActiveYear } from "@/features/academics/components/NoActiveYear";
import {
  useCheckImportMutation,
  useCommitImportMutation,
  useDownloadTemplateMutation,
} from "@/features/students/api/studentsApiSlice";
import { useApiAction } from "@/hooks/useApiAction";

const COLUMNS = [
  "full_name",
  "gender",
  "date_of_birth",
  "class",
  "student_code",
  "admission_date",
  "parent_name",
  "parent_phone",
  "relationship",
];
// More rows would freeze a phone; rows with problems always come first.
const MAX_SHOWN = 200;

/** Excel dates arrive as 2014-03-25; show them the way they are written here. */
const show = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? formatDate(value) : "") || value || "—";

function Problems({ items, className }) {
  const { t } = useTranslation();
  return items.map(({ field, code, known }) => (
    <p key={field + code} className={cn("text-xs whitespace-normal", className)}>
      {t(`import.column.${field}`)}: {t(`import.problem.${code}`, { name: known })}
    </p>
  ));
}

function Preview({ job }) {
  const { t } = useTranslation();
  const [onlyProblems, setOnlyProblems] = useState(job.error_rows > 0);
  const rank = ({ errors, warnings }) => (errors.length ? 0 : warnings.length ? 1 : 2);
  const rows = job.rows
    .filter((row) => !onlyProblems || rank(row) < 2)
    .sort((a, b) => rank(a) - rank(b) || a.line - b.line);

  return (
    <div className="flex flex-col gap-3">
      <Label className="flex items-center gap-2 font-normal">
        <Checkbox checked={onlyProblems} onCheckedChange={(checked) => setOnlyProblems(Boolean(checked))} />
        {t("import.onlyProblems")}
      </Label>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("import.line")}</TableHead>
              <TableHead>{t("import.result")}</TableHead>
              {COLUMNS.map((name) => (
                <TableHead key={name}>{t(`import.column.${name}`)}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.slice(0, MAX_SHOWN).map((row) => {
              const wrong = new Set(row.errors.map(({ field }) => field));
              return (
                <TableRow key={row.line}>
                  <TableCell className="tabular-nums">{row.line}</TableCell>
                  <TableCell className="min-w-56">
                    <Problems items={row.errors} className="text-destructive" />
                    <Problems items={row.warnings} className="text-muted-foreground" />
                    {rank(row) === 2 ? t("import.fine") : null}
                  </TableCell>
                  {COLUMNS.map((name) => (
                    <TableCell key={name} className={wrong.has(name) ? "bg-destructive/10 text-destructive" : null}>
                      {show(row[name])}
                    </TableCell>
                  ))}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {rows.length > MAX_SHOWN ? (
        <p className="text-sm text-muted-foreground">{t("import.shown", { shown: MAX_SHOWN, count: rows.length })}</p>
      ) : null}
    </div>
  );
}

function Done({ result, onAgain }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border bg-card p-8 text-center">
      <CheckCircle2Icon className="size-10 text-primary-ink" />
      <p className="text-lg font-semibold">{t("import.done", result)}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button nativeButton={false} render={<Link to="/students" />}>
          {t("import.seeStudents")}
        </Button>
        <Button variant="outline" onClick={onAgain}>
          {t("import.another")}
        </Button>
      </div>
    </div>
  );
}

function ImportWizard() {
  const { t, i18n } = useTranslation();
  const run = useApiAction();
  const [downloadTemplate, { isLoading: downloading }] = useDownloadTemplateMutation();
  const [checkImport, { isLoading: checking }] = useCheckImportMutation();
  const [commitImport, { isLoading: committing }] = useCommitImportMutation();
  const [job, setJob] = useState(null);
  const [done, setDone] = useState(null);

  const choose = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const body = new FormData();
    body.append("file", file);
    // So that the same file can be chosen again after correcting it
    event.target.value = "";
    setJob(null);
    setJob(await run(checkImport(body)));
  };
  const commit = async () => {
    const result = await run(commitImport(job.id), t("import.doneToast"));
    if (!result) return;
    setJob(null);
    setDone(result);
  };

  if (done) return <Done result={done} onAgain={() => setDone(null)} />;
  return (
    <>
      <ContentPanel title={t("import.step1")} description={t("import.step1Hint")}>
        <Button variant="outline" disabled={downloading} onClick={() => run(downloadTemplate(i18n.language))}>
          <DownloadIcon />
          {t("import.template")}
        </Button>
      </ContentPanel>

      <ContentPanel title={t("import.step2")} description={t("import.step2Hint")}>
        <div className="flex items-center gap-3">
          <Input
            type="file"
            aria-label={t("import.step2")}
            accept=".xlsx,.csv"
            className="max-w-sm"
            disabled={checking || committing}
            onChange={choose}
          />
          {checking ? <Spinner /> : null}
        </div>
      </ContentPanel>

      {job ? (
        <ContentPanel title={t("import.step3")} description={`${job.file_name} · ${job.year}`}>
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="flex items-center gap-2 font-medium">
                {job.error_rows ? (
                  <TriangleAlertIcon className="size-5 shrink-0 text-destructive" />
                ) : (
                  <CheckCircle2Icon className="size-5 shrink-0 text-primary-ink" />
                )}
                {job.error_rows
                  ? t("import.hasErrors", { errors: job.error_rows, count: job.total_rows })
                  : t("import.ready", { count: job.total_rows })}
              </p>
              <Button disabled={job.error_rows > 0 || committing} onClick={commit}>
                {committing ? <Spinner /> : <UploadIcon />}
                {t("import.commit", { count: job.total_rows })}
              </Button>
            </div>
            <Preview key={job.id} job={job} />
          </div>
        </ContentPanel>
      ) : null}
    </>
  );
}

export default function ImportStudentsPage() {
  const { t } = useTranslation();
  const years = useGetYearsQuery();

  return (
    <PageContainer>
      <PageHeader title={t("import.title")} description={t("import.subtitle")} backTo="/students" />
      <AsyncContent query={years}>
        {(list) => (list.some((year) => year.is_active) ? <ImportWizard /> : <NoActiveYear />)}
      </AsyncContent>
    </PageContainer>
  );
}
