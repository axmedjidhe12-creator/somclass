import { usualBands } from "@/features/grading/utils/scores";
import { formatDate, today } from "@/lib/format";
import { cn } from "@/lib/utils";

/** When every subject has the same parts they become columns. Otherwise null. */
function commonParts(cards) {
  const shape = (subject) => subject.components.map(({ name, max_mark }) => `${name}/${max_mark}`).join("|");
  const marked = cards.flatMap(({ subjects }) => subjects).filter(({ components }) => components.length);
  if (!marked.length || marked.some((subject) => shape(subject) !== shape(marked[0]))) return null;
  // More would not fit on the paper
  return marked[0].components.length <= 6 ? marked[0].components : null;
}

/** On a phone only the total is shown, on paper always everything. */
const WIDE_ONLY = "max-sm:hidden print:table-cell";

const Cell = ({ as: Tag = "td", className, ...props }) => (
  <Tag className={cn("border border-neutral-400 px-2 py-1", className)} {...props} />
);

const Fact = ({ label, children }) => (
  <div className="flex gap-2">
    <dt className="text-neutral-600">{label}:</dt>
    <dd className="font-semibold">{children}</dd>
  </div>
);

const Figure = ({ label, children }) => (
  <div className="border border-neutral-400 px-2 py-1.5 text-center">
    <dt className="text-xs text-neutral-600">{label}</dt>
    <dd className="text-lg font-bold tabular-nums">{children}</dd>
  </div>
);

/** Room to write by hand when nothing was typed. */
const Comment = ({ label, text }) => (
  <div className="min-h-16 border border-neutral-400 px-2 py-1.5">
    <p className="text-xs text-neutral-600">{label}</p>
    <p className="wrap-break-word whitespace-pre-line">{text}</p>
  </div>
);

const Signature = ({ label, name }) => (
  <div className="flex-1 text-center">
    <p className="h-5 text-sm">{name}</p>
    <p className="border-t border-neutral-500 pt-1 text-xs text-neutral-600">{label}</p>
  </div>
);

/**
 * One student on one sheet of A4. Black on white whatever the theme is. `t`
 * speaks the language of the card, which need not be that of the app.
 */
function ReportCard({ card, data, parts, color, t }) {
  const { school, class: ofClass, term, ranked } = data;
  const { student, subjects, average, rank, attendance, incomplete } = card;
  const bands = data.bands ?? usualBands(data.pass_mark).map(({ min, key }) => ({ min, label: t(`grades.band.${key}`) }));
  const gradeOf = (total) => bands.find(({ min }) => total >= min)?.label;
  const contact = [school.address, school.phone, school.email].filter(Boolean).join(" · ");

  return (
    <article className="mx-auto flex min-h-[273mm] w-full max-w-[186mm] flex-col gap-4 bg-white text-sm text-black shadow-sm not-last:break-after-page max-sm:min-h-0 max-sm:p-3 sm:p-[8mm] print:min-h-0 print:max-w-none print:p-0 print:shadow-none">
      <header className="flex items-center gap-4 border-b-4 pb-3" style={{ borderColor: color }}>
        {school.logo_url ? <img src={school.logo_url} alt="" className="size-20 shrink-0 object-contain" /> : null}
        <div className="min-w-0 flex-1 text-center">
          <h1 className="text-xl font-bold" style={{ color }}>
            {school.full_name}
          </h1>
          {school.motto ? <p className="italic">{school.motto}</p> : null}
          {contact ? <p className="text-xs">{contact}</p> : null}
        </div>
        {/* Keeps the name in the middle */}
        {school.logo_url ? <span className="size-20 shrink-0 max-sm:hidden print:block" /> : null}
      </header>

      <h2 className="text-center text-base font-bold uppercase">
        {t("reports.card")} · {term.name} · {term.year}
      </h2>
      <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2 print:grid-cols-2">
        <Fact label={t("fees.student")}>{student.full_name}</Fact>
        <Fact label={t("students.class")}>{ofClass.name}</Fact>
        <Fact label={t("students.code")}>{student.student_code}</Fact>
        <Fact label={t("classes.teacher")}>{ofClass.class_teacher ?? "—"}</Fact>
      </dl>

      <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-neutral-100 text-left print:[print-color-adjust:exact]">
              <Cell as="th">{t("reports.subject")}</Cell>
              {parts ? (
                parts.map((part) => (
                  <Cell as="th" key={part.name} className={cn("text-center text-xs", WIDE_ONLY)}>
                    {part.name}
                    <span className="block font-normal">/ {part.max_mark}</span>
                  </Cell>
                ))
              ) : (
                <Cell as="th">{t("reports.scores")}</Cell>
              )}
              <Cell as="th" className="text-center">
                {t("grades.total")}
                <span className="block text-xs font-normal">/ 100</span>
              </Cell>
              <Cell as="th">{t("reports.result")}</Cell>
            </tr>
          </thead>
          <tbody>
            {subjects.map((subject) => (
              <tr key={subject.id}>
                <Cell className="font-medium">{subject.name}</Cell>
                {parts ? (
                  parts.map((part, index) => (
                    <Cell key={part.name} className={cn("text-center tabular-nums", WIDE_ONLY)}>
                      {subject.components[index]?.score ?? "—"}
                    </Cell>
                  ))
                ) : (
                  <Cell className="text-xs">
                    {subject.components.map((part) => `${part.name}: ${part.score ?? "—"}/${part.max_mark}`).join(", ") || "—"}
                  </Cell>
                )}
                <Cell className="text-center font-bold tabular-nums">
                  {subject.total === null ? "—" : `${subject.total}${subject.complete ? "" : "*"}`}
                </Cell>
                <Cell>{subject.complete ? gradeOf(subject.total) : t("reports.missing")}</Cell>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {incomplete ? <p className="text-xs">* {t("reports.incompleteHint")}</p> : null}

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(0,1fr))] print:grid-cols-[repeat(auto-fit,minmax(0,1fr))] sm:[grid-auto-flow:column] print:[grid-auto-flow:column]">
        <Figure label={t("grades.average")}>{average ?? "—"}</Figure>
        <Figure label={t("reports.result")}>{average === null ? "—" : gradeOf(average)}</Figure>
        {ranked === null || rank === null ? null : (
          <Figure label={t("reports.rank")}>
            {rank} <span className="text-sm font-normal">/ {ranked}</span>
          </Figure>
        )}
        <Figure label={t("nav.attendance")}>{attendance.rate === null ? "—" : `${attendance.rate}%`}</Figure>
        <Figure label={t("reports.daysAbsent")}>
          {attendance.total ? attendance.absent + attendance.excused : "—"}
        </Figure>
      </dl>

      <Comment label={t("reports.class_teacher_comment")} text={card.class_teacher_comment} />
      <Comment label={t("reports.director_comment")} text={card.director_comment} />

      <footer className="mt-auto flex flex-col gap-4 pt-8">
        <div className="flex gap-6">
          <Signature label={t("classes.teacher")} name={ofClass.class_teacher} />
          <Signature label={t("reports.director")} />
          <Signature label={t("reports.parent")} />
        </div>
        <p className="text-right text-xs text-neutral-600">{formatDate(today())}</p>
      </footer>
    </article>
  );
}

export function ReportCards({ data, color, t }) {
  const parts = commonParts(data.cards);
  return data.cards.map((card) => (
    <ReportCard key={card.student.id} card={card} data={data} parts={parts} color={color} t={t} />
  ));
}
