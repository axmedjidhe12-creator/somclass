import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { MessageSquareTextIcon, PrinterIcon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { FilterSelect } from "@/components/common/FilterSelect";
import { FormDialog } from "@/components/common/FormDialog";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useGetClassesQuery, useGetYearsQuery } from "@/features/academics/api/academicsApiSlice";
import { Total } from "@/features/grading/components/gradeUi";
import { MessageButton } from "@/features/messages/components/MessageButton";
import {
  useGetClassAnalysisQuery,
  useGetClassCardsQuery,
  useSaveCommentsMutation,
} from "@/features/reports/api/reportsApiSlice";
import { useApiAction } from "@/hooks/useApiAction";
import { usePermissions } from "@/hooks/usePermissions";

const Empty = ({ children }) => <p className="rounded-xl border bg-card p-8 text-center text-muted-foreground">{children}</p>;

function CommentsDialog({ card, termId, fields, onClose }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const [save] = useSaveCommentsMutation();
  return (
    <FormDialog
      title={t("reports.commentsOf", { name: card.student.full_name })}
      description={t("reports.commentsHint")}
      initial={Object.fromEntries(fields.map((name) => [name, card[name] ?? ""]))}
      schema={Object.fromEntries(fields.map((name) => [name, { type: "textarea", label: t(`reports.${name}`), rows: 3 }]))}
      submitLabel={t("common.save")}
      onSubmit={(values) => run(save({ studentId: card.student.id, termId, ...values }), t("common.saved"))}
      onClose={onClose}
    />
  );
}

function Cards({ classId, termId }) {
  const { t } = useTranslation();
  const query = useGetClassCardsQuery({ classId, termId });
  const [commenting, setCommenting] = useState(null);

  return (
    <AsyncContent query={{ ...query, data: query.currentData }}>
      {(data) => {
        const waiting = data.subjects.filter(({ published }) => !published);
        const none = waiting.length === data.subjects.length;
        if (!data.cards.length) return <Empty>{t("classes.noStudents")}</Empty>;
        if (none) return <Empty>{t("reports.nothingPublished")}</Empty>;
        return (
          <>
            {waiting.length ? (
              <p className="rounded-lg border bg-muted/50 px-4 py-3 text-sm">
                {t("reports.waiting", { subjects: waiting.map(({ name }) => name).join(", ") })}
              </p>
            ) : null}
            <div className="flex justify-end">
              <Button nativeButton={false} render={<Link to={`/report-cards/print?class=${classId}&term=${termId}`} />}>
                <PrinterIcon />
                {t("reports.printAll", { count: data.cards.length })}
              </Button>
            </div>
            <ul className="divide-y overflow-hidden rounded-xl border bg-card">
              {data.cards.map((card) => (
                <li
                  key={card.student.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      {card.student.full_name}
                      {card.incomplete ? <Badge variant="outline">{t("reports.incomplete")}</Badge> : null}
                    </p>
                    <p className="flex flex-wrap items-baseline gap-x-3 text-muted-foreground">
                      <Total total={card.average} complete scale={data} className="text-foreground" />
                      {card.rank === null ? null : t("reports.rankOf", { rank: card.rank, ranked: data.ranked })}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {data.may_comment.length ? (
                      <Button variant="outline" onClick={() => setCommenting(card)}>
                        <MessageSquareTextIcon />
                        {t(
                          data.may_comment.some((field) => card[field]) ? "reports.editComments" : "reports.addComments"
                        )}
                      </Button>
                    ) : null}
                    <Button
                      variant="outline"
                      nativeButton={false}
                      render={<Link to={`/report-cards/print?student=${card.student.id}&term=${termId}`} />}
                    >
                      <PrinterIcon />
                      {t("reports.card")}
                    </Button>
                    {card.average === null ? null : (
                      <MessageButton
                        message={{
                          title: card.student.full_name,
                          template: "results",
                          student_id: card.student.id,
                          term_id: termId,
                        }}
                      />
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {commenting ? (
              <CommentsDialog
                card={commenting}
                termId={termId}
                fields={data.may_comment}
                onClose={() => setCommenting(null)}
              />
            ) : null}
          </>
        );
      }}
    </AsyncContent>
  );
}

function Analysis({ classId, termId }) {
  const { t } = useTranslation();
  const query = useGetClassAnalysisQuery({ classId, termId });
  return (
    <AsyncContent query={{ ...query, data: query.currentData }}>
      {(data) =>
        data.students.length ? (
          <>
            <div className="overflow-hidden rounded-xl border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("reports.subject")}</TableHead>
                    {["average", "highest", "lowest", "passRate"].map((key) => (
                      <TableHead key={key} className="text-right">
                        {t(`reports.${key}`)}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.subjects.map((subject) => (
                    <TableRow key={subject.id}>
                      <TableCell className="font-medium">{subject.name}</TableCell>
                      {[
                        subject.average ?? "—",
                        subject.highest ?? "—",
                        subject.lowest ?? "—",
                        subject.pass_rate === null ? "—" : `${subject.pass_rate}% (${subject.passed}/${subject.students})`,
                      ].map((value, index) => (
                        <TableCell key={index} className="text-right tabular-nums">
                          {value}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="text-sm text-muted-foreground">{t("reports.passRateHint", { mark: data.pass_mark })}</p>
            <section className="overflow-hidden rounded-xl border bg-card">
              <h2 className="border-b bg-muted/50 px-4 py-2.5 text-sm font-semibold">{t("reports.ranking")}</h2>
              <ol className="divide-y">
                {data.students.map((student) => (
                  <li key={student.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                    <span className="w-6 text-right font-semibold tabular-nums">{student.rank}</span>
                    <Link to={`/students/${student.id}/grades`} className="min-w-0 flex-1 font-medium hover:underline">
                      {student.full_name}
                    </Link>
                    {student.incomplete ? <Badge variant="outline">{t("reports.incomplete")}</Badge> : null}
                    <Total total={student.average} complete scale={data} className="justify-end" />
                  </li>
                ))}
              </ol>
            </section>
          </>
        ) : (
          <Empty>{t("reports.nothingPublished")}</Empty>
        )
      }
    </AsyncContent>
  );
}

/** Chooses a class and a term; both are in the address, so "back" returns here. */
export default function ReportCardsPage() {
  const { t } = useTranslation();
  const { canAccess } = usePermissions();
  const [params, setParams] = useSearchParams();
  const years = useGetYearsQuery();
  const wantedTerm = Number(params.get("term"));
  const year =
    years.data?.find(({ terms }) => terms.some(({ id }) => id === wantedTerm)) ??
    years.data?.find(({ is_active: active }) => active);
  const term =
    year?.terms.find(({ id }) => id === wantedTerm) ?? year?.terms.find(({ is_current: current }) => current) ?? year?.terms[0];
  const classes = useGetClassesQuery({ yearId: year?.id }, { skip: !year });
  const classId = classes.currentData?.find(({ id }) => id === Number(params.get("class")))?.id ?? classes.currentData?.[0]?.id;
  const choose = (change) => setParams({ class: classId, term: term.id, ...change }, { replace: true });
  const chosen = { classId, termId: term?.id };

  return (
    <PageContainer>
      <PageHeader title={t("nav.reportCards")} description={t("reports.subtitle")} />
      <AsyncContent query={years}>
        {(all) =>
          term ? (
            <>
              <div className="grid grid-cols-2 gap-3 sm:flex">
                <FilterSelect
                  id="cards-term"
                  className="sm:w-64"
                  label={t("grades.term")}
                  value={term.id}
                  onChange={(id) => choose({ term: id })}
                  options={all.flatMap(({ name, terms }) =>
                    terms.map((item) => ({ value: item.id, label: `${item.name} · ${name}` }))
                  )}
                />
                <FilterSelect
                  id="cards-class"
                  className="sm:w-48"
                  label={t("students.class")}
                  value={classId ?? ""}
                  onChange={(id) => choose({ class: id })}
                  options={(classes.currentData ?? []).map(({ id, name }) => ({ value: id, label: name }))}
                />
              </div>
              {classId ? (
                canAccess(["reports.academic.view"]) ? (
                  <Tabs defaultValue="cards">
                    <TabsList>
                      <TabsTrigger value="cards">{t("nav.reportCards")}</TabsTrigger>
                      <TabsTrigger value="analysis">{t("reports.analysis")}</TabsTrigger>
                    </TabsList>
                    <TabsContent value="cards" className="flex flex-col gap-4 pt-2">
                      <Cards {...chosen} />
                    </TabsContent>
                    <TabsContent value="analysis" className="flex flex-col gap-4 pt-2">
                      <Analysis {...chosen} />
                    </TabsContent>
                  </Tabs>
                ) : (
                  <Cards {...chosen} />
                )
              ) : classes.isSuccess ? (
                <Empty>{t("attendance.noClasses")}</Empty>
              ) : null}
            </>
          ) : (
            <Empty>{t("reports.noTerm")}</Empty>
          )
        }
      </AsyncContent>
    </PageContainer>
  );
}
