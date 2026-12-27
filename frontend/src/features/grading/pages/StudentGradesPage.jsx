import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PrinterIcon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { FilterSelect } from "@/components/common/FilterSelect";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { useGetStudentGradesQuery } from "@/features/grading/api/gradingApiSlice";
import { SheetStatus, Total } from "@/features/grading/components/gradeUi";
import { usePermissions } from "@/hooks/usePermissions";

export default function StudentGradesPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const [termId, setTerm] = useState("");
  const { canAccess } = usePermissions();
  const query = useGetStudentGradesQuery({ id, termId });
  // The card has published grades only
  const hasCard = query.data?.subjects.some(({ status }) => status === "published") && canAccess(["reportcards.view"]);

  return (
    <PageContainer>
      <PageHeader title={t("nav.grades")} description={query.data?.student.full_name} backTo={`/students/${id}`}>
        {hasCard ? (
          <Button
            nativeButton={false}
            render={<Link to={`/report-cards/print?student=${id}&term=${query.data.term.id}`} />}
          >
            <PrinterIcon />
            {t("reports.card")}
          </Button>
        ) : null}
      </PageHeader>
      <AsyncContent query={query}>
        {(data) =>
          data.term ? (
            <>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <FilterSelect
                  id="student-term"
                  className="w-full sm:w-64"
                  label={t("grades.term")}
                  value={data.term.id}
                  onChange={setTerm}
                  options={data.terms.map(({ id: value, name, year }) => ({ value, label: `${name} · ${year}` }))}
                />
                {data.average === null ? null : (
                  <p className="text-sm text-muted-foreground">
                    {t("grades.average")}:{" "}
                    <Total total={data.average} complete scale={data} className="text-lg text-foreground" />
                  </p>
                )}
              </div>
              <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                {data.subjects.map((subject) => (
                  <li key={subject.id} className="flex flex-col gap-1.5 px-4 py-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="flex flex-wrap items-center gap-2 font-medium">
                        {subject.name}
                        {/* Only the school sees those that are not published */}
                        {subject.status === "published" ? null : <SheetStatus status={subject.status} />}
                      </p>
                      <Total total={subject.total} complete={subject.complete} scale={data} className="justify-end" />
                    </div>
                    <p className="flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-muted-foreground">
                      {subject.components.map((part) => (
                        <span key={part.id} className="whitespace-nowrap">
                          {part.name}: <span className="text-foreground tabular-nums">{part.score ?? "—"}</span> / {part.max_mark}
                        </span>
                      ))}
                    </p>
                  </li>
                ))}
              </ul>
              {data.subjects.some(({ complete }) => !complete) ? (
                <p className="text-sm text-muted-foreground">{t("grades.incompleteHint")}</p>
              ) : null}
            </>
          ) : (
            <p className="rounded-xl border bg-card p-8 text-center text-muted-foreground">{t("grades.noneYet")}</p>
          )
        }
      </AsyncContent>
    </PageContainer>
  );
}
