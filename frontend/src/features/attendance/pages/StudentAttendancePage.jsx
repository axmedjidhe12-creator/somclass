import { useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ContentPanel } from "@/components/common/ContentPanel";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { useGetStudentAttendanceQuery } from "@/features/attendance/api/attendanceApiSlice";
import { AttendanceStatus, StatusCounts } from "@/features/attendance/components/attendanceUi";
import { TONES, percent } from "@/features/attendance/utils/statuses";
import { formatDate, today } from "@/lib/format";
import { cn } from "@/lib/utils";

const WEEK = [1, 2, 3, 4, 5, 6, 7];

/** "2026-12" and 1 → "2027-01" */
const addMonths = (month, step) => {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + step, 1)).toISOString().slice(0, 7);
};

/** The month by weeks, Monday first; every day attendance was taken has its colour. */
function MonthGrid({ month, days, weekend }) {
  const { t } = useTranslation();
  const [year, number] = month.split("-").map(Number);
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const first = new Date(Date.UTC(year, number - 1, 1)).getUTCDay() || 7;
  const statusOf = new Map(days.map(({ date, status }) => [Number(date.slice(-2)), status]));

  return (
    <div className="grid max-w-md grid-cols-7 gap-1 text-center text-sm">
      {WEEK.map((day) => (
        <span key={day} className="py-1 text-xs text-muted-foreground">
          {t(`calendar.short.${day}`)}
        </span>
      ))}
      {Array.from({ length }, (_, index) => index + 1).map((day) => {
        const status = statusOf.get(day);
        const weekday = ((first + day - 2) % 7) + 1;
        return (
          <span
            key={day}
            style={day === 1 ? { gridColumnStart: first } : undefined}
            className={cn(
              "flex aspect-square items-center justify-center rounded-md tabular-nums",
              TONES[status] ?? (weekend.includes(weekday) ? "text-muted-foreground/60" : "bg-muted/50")
            )}
          >
            {day}
            {status ? <span className="sr-only">{t(`attendance.status.${status}`)}</span> : null}
          </span>
        );
      })}
    </div>
  );
}

const Totals = ({ totals, label }) => (
  <div className="flex flex-col gap-1">
    <p className="text-sm text-muted-foreground">
      {label}: <b className="text-lg font-semibold text-foreground tabular-nums">{percent(totals.rate)}</b>
    </p>
    <StatusCounts counts={totals} />
  </div>
);

export default function StudentAttendancePage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const [month, setMonth] = useState("");
  const query = useGetStudentAttendanceQuery({ id, month });

  return (
    <PageContainer>
      <PageHeader title={t("nav.attendance")} description={query.data?.student.full_name} backTo={`/students/${id}`} />
      <AsyncContent query={query}>
        {(data) => {
          const missed = data.days.filter(({ status }) => status !== "present");
          const [year, number] = data.month.split("-");
          return (
            <>
              <ContentPanel bodyClassName="flex flex-col gap-4">
                <div className="flex max-w-md items-center justify-between gap-2">
                  <Button variant="outline" size="icon" onClick={() => setMonth(addMonths(data.month, -1))}>
                    <ChevronLeftIcon />
                    <span className="sr-only">{t("attendance.previousMonth")}</span>
                  </Button>
                  <h2 className="font-semibold">
                    {t(`calendar.months.${Number(number)}`)} {year}
                  </h2>
                  <Button
                    variant="outline"
                    size="icon"
                    disabled={data.month >= today().slice(0, 7)}
                    onClick={() => setMonth(addMonths(data.month, 1))}
                  >
                    <ChevronRightIcon />
                    <span className="sr-only">{t("attendance.nextMonth")}</span>
                  </Button>
                </div>
                <MonthGrid month={data.month} days={data.days} weekend={data.weekend_days} />
                <div className="flex flex-col gap-4 border-t pt-4 sm:flex-row sm:gap-12">
                  <Totals label={t("attendance.thisMonth")} totals={data.month_totals} />
                  {data.year_totals ? <Totals label={t("attendance.thisYear")} totals={data.year_totals} /> : null}
                </div>
              </ContentPanel>
              {missed.length ? (
                <ContentPanel title={t("attendance.missedDays")} bodyClassName="p-0">
                  <ul className="divide-y">
                    {missed.map(({ date, status, note }) => (
                      <li key={date} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm">
                        <span className="w-24 tabular-nums">{formatDate(date)}</span>
                        <AttendanceStatus status={status} />
                        {note ? <span className="text-muted-foreground">{note}</span> : null}
                      </li>
                    ))}
                  </ul>
                </ContentPanel>
              ) : null}
            </>
          );
        }}
      </AsyncContent>
    </PageContainer>
  );
}
