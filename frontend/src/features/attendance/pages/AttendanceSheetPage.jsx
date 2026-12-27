import { useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AsyncContent } from "@/components/common/AsyncContent";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useGetAttendanceSheetQuery, useSaveAttendanceMutation } from "@/features/attendance/api/attendanceApiSlice";
import {
  AttendanceStatus,
  ClosedNotice,
  DayInput,
  StatusCounts,
  TellParent,
} from "@/features/attendance/components/attendanceUi";
import { STATUSES, TONES } from "@/features/attendance/utils/statuses";
import { useApiAction } from "@/hooks/useApiAction";
import { useUnsavedWarning } from "@/hooks/useUnsavedWarning";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const isAway = (status) => status === "absent" || status === "late";

/** One tap sets a student, whatever was chosen before. */
function StatusButtons({ name, value, onChange }) {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={name} className="grid grid-cols-4 gap-1 sm:w-96">
      {STATUSES.map((status) => (
        <button
          key={status}
          type="button"
          aria-pressed={value === status}
          onClick={() => onChange(status)}
          className={cn(
            "h-10 rounded-md border px-1 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:text-sm",
            value === status ? cn("border-transparent", TONES[status]) : "text-muted-foreground hover:bg-muted"
          )}
        >
          {t(`attendance.status.${status}`)}
        </button>
      ))}
    </div>
  );
}

function Sheet({ sheet }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const [save, { isLoading: saving }] = useSaveAttendanceMutation();
  // What was changed here, by student id. Everybody starts as present.
  const [marks, setMarks] = useState({});
  const { students, date, refused } = sheet;

  const markOf = ({ id, status, note }) => marks[id] ?? { status: status ?? "present", note: note ?? "" };
  const noteOf = ({ status, note }) => (status === "present" ? "" : note.trim());
  const set = (student, change) =>
    setMarks((current) => ({ ...current, [student.id]: { ...markOf(student), ...change } }));
  const unsaved = students.some((student) => {
    const mark = markOf(student);
    return mark.status !== student.status || noteOf(mark) !== (student.note ?? "");
  });
  useUnsavedWarning(!refused && unsaved && Object.keys(marks).length > 0);

  const counts = Object.fromEntries(
    STATUSES.map((status) => [status, students.filter((student) => markOf(student).status === status).length])
  );
  const submit = () =>
    run(
      save({
        class_id: sheet.class.id,
        date,
        records: students.map((student) => {
          const mark = markOf(student);
          return { student_id: student.id, status: mark.status, note: noteOf(mark) };
        }),
      }),
      t("attendance.savedToast")
    );

  if (!students.length) {
    return <p className="rounded-xl border bg-card p-8 text-center text-muted-foreground">{t("classes.noStudents")}</p>;
  }
  return (
    <>
      <div className="flex flex-col gap-1 text-sm text-muted-foreground">
        {sheet.taken ? (
          <p>{t("attendance.takenBy", { name: sheet.taken.by, time: formatDateTime(sheet.taken.at) })}</p>
        ) : null}
        {refused && !sheet.closed ? (
          <p>{t(refused === "FORBIDDEN" ? "attendance.viewOnly" : `errors.${refused}`)}</p>
        ) : null}
        {!refused && !sheet.taken ? <p>{t("attendance.howTo")}</p> : null}
      </div>
      <ol className="divide-y rounded-xl border bg-card">
        {students.map((student, index) => {
          const mark = markOf(student);
          return (
            <li key={student.id} className="flex flex-col gap-2 px-3 py-2.5 sm:px-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex min-w-0 gap-2 text-sm">
                  <span className="w-6 shrink-0 text-right text-muted-foreground tabular-nums">{index + 1}</span>
                  <span className="font-medium">{student.full_name}</span>
                </p>
                {refused ? (
                  <span className="pl-8">
                    <AttendanceStatus status={student.status} />
                  </span>
                ) : (
                  <StatusButtons
                    name={student.full_name}
                    value={mark.status}
                    onChange={(status) => set(student, { status })}
                  />
                )}
              </div>
              {refused && student.note ? <p className="pl-8 text-sm text-muted-foreground">{student.note}</p> : null}
              {mark.status === "present" ? null : (
                <div className="flex flex-wrap gap-2 sm:justify-end">
                  {refused ? null : (
                    <Input
                      aria-label={t("attendance.noteOf", { name: student.full_name })}
                      placeholder={t("attendance.note")}
                      maxLength={255}
                      className="min-w-0 flex-1 sm:max-w-96"
                      value={mark.note}
                      onChange={(event) => set(student, { note: event.target.value })}
                    />
                  )}
                  {/* A parent is only told what has been saved */}
                  {isAway(student.status) && mark.status === student.status ? (
                    <TellParent template={student.status} student={student} date={date} />
                  ) : null}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {refused ? null : (
        <div className="sticky bottom-0 z-10 -mx-4 flex items-center justify-between gap-3 border-t bg-background px-4 py-3 md:mx-0">
          <StatusCounts counts={counts} className="max-sm:grid max-sm:grid-cols-2" />
          <Button size="lg" disabled={!unsaved || saving} onClick={submit}>
            {saving ? <Spinner /> : t(unsaved ? "attendance.save" : "attendance.allSaved")}
          </Button>
        </div>
      )}
    </>
  );
}

export default function AttendanceSheetPage() {
  const { t } = useTranslation();
  const { classId } = useParams();
  const [params, setParams] = useSearchParams();
  const date = params.get("date") ?? "";
  const query = useGetAttendanceSheetQuery({ classId, date });

  return (
    <PageContainer>
      <PageHeader
        title={query.data ? t("attendance.ofClass", { name: query.data.class.name }) : t("nav.attendance")}
        backTo={`/attendance${date ? `?date=${date}` : ""}`}
      />
      <AsyncContent query={{ ...query, data: query.currentData }}>
        {(sheet) => (
          <>
            <DayInput value={sheet.date} onChange={(value) => setParams({ date: value }, { replace: true })} />
            <ClosedNotice closed={sheet.closed} />
            {/* No list on a day without school, unless attendance was taken before it became one */}
            {sheet.closed && !sheet.taken ? null : <Sheet key={`${sheet.class.id}-${sheet.date}`} sheet={sheet} />}
          </>
        )}
      </AsyncContent>
    </PageContainer>
  );
}
