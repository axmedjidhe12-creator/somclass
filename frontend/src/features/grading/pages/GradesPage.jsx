import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronRightIcon, MegaphoneIcon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { FilterSelect } from "@/components/common/FilterSelect";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { useGetYearsQuery } from "@/features/academics/api/academicsApiSlice";
import { useGetGradeSheetsQuery, usePublishGradesMutation } from "@/features/grading/api/gradingApiSlice";
import { SheetStatus } from "@/features/grading/components/gradeUi";
import { useApiAction } from "@/hooks/useApiAction";
import { usePermissions } from "@/hooks/usePermissions";

const STATUSES = ["missing", "draft", "submitted", "published"];
const countOf = (sheets, status) => sheets.filter((sheet) => sheet.status === status).length;

function byClass(sheets) {
  const classes = new Map();
  for (const sheet of sheets) {
    const found = classes.get(sheet.class.id);
    if (found) found.sheets.push(sheet);
    else classes.set(sheet.class.id, { ...sheet.class, sheets: [sheet] });
  }
  return [...classes.values()];
}

/** For a teacher the own subjects, for the office every subject of the school. */
export default function GradesPage() {
  const { t } = useTranslation();
  const run = useApiAction();
  const { canAccess } = usePermissions();
  const canPublish = canAccess(["grades.publish"]);
  const [params, setParams] = useSearchParams();
  const termId = params.get("term") ?? "";
  const query = useGetGradeSheetsQuery({ termId });
  const years = useGetYearsQuery();
  const [publish] = usePublishGradesMutation();
  const [status, setStatus] = useState("");
  // { class } to publish one class, {} for the whole term
  const [publishing, setPublishing] = useState(null);

  const year = years.data?.find((item) => item.terms.some(({ id }) => id === (Number(termId) || query.data?.term.id)));

  return (
    <PageContainer>
      <PageHeader title={t("nav.grades")} description={t(canPublish ? "grades.subtitleOffice" : "grades.subtitle")}>
        {canPublish && query.currentData && countOf(query.currentData.sheets, "submitted") ? (
          <Button onClick={() => setPublishing({})}>
            <MegaphoneIcon />
            {t("grades.publishAll", { count: countOf(query.currentData.sheets, "submitted") })}
          </Button>
        ) : null}
      </PageHeader>
      <AsyncContent query={{ ...query, data: query.currentData }}>
        {({ term, sheets }) => {
          const classes = byClass(status ? sheets.filter((sheet) => sheet.status === status) : sheets);
          const chosen = publishing?.class;
          return (
            <>
              <div className="grid grid-cols-2 gap-3 sm:flex">
                <FilterSelect
                  id="grades-term"
                  className="sm:w-48"
                  label={t("grades.term")}
                  value={term.id}
                  onChange={(id) => setParams({ term: id }, { replace: true })}
                  options={(year?.terms ?? [term]).map(({ id, name }) => ({ value: id, label: name }))}
                />
                <FilterSelect
                  id="grades-status"
                  className="sm:w-56"
                  label={t("users.status")}
                  value={status}
                  onChange={setStatus}
                  options={[
                    { value: "", label: `${t("activity.all")} (${sheets.length})` },
                    ...STATUSES.map((name) => ({
                      value: name,
                      label: `${t(`grades.status.${name}`)} (${countOf(sheets, name)})`,
                    })),
                  ]}
                />
              </div>
              {classes.length ? (
                classes.map((group) => (
                  <section key={group.id} className="overflow-hidden rounded-xl border bg-card">
                    <div className="flex min-h-12 items-center justify-between gap-3 border-b bg-muted/50 px-4 py-2">
                      <h2 className="font-semibold">{group.name}</h2>
                      {canPublish && countOf(group.sheets, "submitted") ? (
                        <Button variant="outline" size="sm" onClick={() => setPublishing({ class: group })}>
                          {t("grades.publishCount", { count: countOf(group.sheets, "submitted") })}
                        </Button>
                      ) : null}
                    </div>
                    <ul className="divide-y">
                      {group.sheets.map((sheet) => (
                        <li key={sheet.class_subject_id}>
                          <Link
                            to={`/grades/${sheet.class_subject_id}${termId ? `?term=${termId}` : ""}`}
                            className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-muted/50"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="font-medium">{sheet.subject}</p>
                              <p className="text-muted-foreground">
                                {canPublish ? `${sheet.teacher ?? t("classes.noTeacher")} · ` : null}
                                {t("grades.entered", { entered: sheet.entered, needed: sheet.needed })}
                              </p>
                            </div>
                            <SheetStatus status={sheet.status} />
                            <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))
              ) : (
                <p className="rounded-xl border bg-card p-8 text-center text-muted-foreground">
                  {t(sheets.length ? "table.empty" : canPublish ? "grades.emptyOffice" : "grades.empty")}
                </p>
              )}
              {publishing ? (
                <ConfirmDialog
                  title={t("grades.publishTermTitle", { term: term.name, class: chosen?.name ?? t("grades.allClasses") })}
                  description={`${t("grades.publishCountHint", { count: countOf(chosen?.sheets ?? sheets, "submitted") })} ${t("grades.publishHint")}`}
                  confirmLabel={t("grades.publish")}
                  onConfirm={() => run(publish({ termId: term.id, class_id: chosen?.id }), t("grades.publishedToast"))}
                  onClose={() => setPublishing(null)}
                />
              ) : null}
            </>
          );
        }}
      </AsyncContent>
    </PageContainer>
  );
}
