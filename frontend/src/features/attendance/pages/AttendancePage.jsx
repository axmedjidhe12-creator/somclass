import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronRightIcon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { useGetAttendanceClassesQuery } from "@/features/attendance/api/attendanceApiSlice";
import { ClosedNotice, DayInput, StatusCounts } from "@/features/attendance/components/attendanceUi";

/** The user's classes on one day: which are done and which are still waiting. */
export default function AttendancePage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const date = params.get("date") ?? "";
  const query = useGetAttendanceClassesQuery({ date });

  return (
    <PageContainer>
      <PageHeader title={t("nav.attendance")} description={t("attendance.subtitle")} />
      <AsyncContent query={{ ...query, data: query.currentData }}>
        {(day) => (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <DayInput value={day.date} onChange={(value) => setParams({ date: value }, { replace: true })} />
              {day.classes.length ? (
                <p className="text-sm text-muted-foreground">
                  {t("attendance.doneOf", {
                    done: day.classes.filter(({ taken }) => taken).length,
                    total: day.classes.length,
                  })}
                </p>
              ) : null}
            </div>
            <ClosedNotice closed={day.closed} />
            {day.classes.length ? (
              <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                {day.classes.map((item) => (
                  <li key={item.id}>
                    <Link
                      to={`/attendance/${item.id}${date ? `?date=${date}` : ""}`}
                      className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50"
                    >
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <b className="text-lg font-semibold">{item.name}</b>
                          <span className="text-sm text-muted-foreground">
                            {t("classes.studentsTitle", { count: item.students })}
                          </span>
                        </p>
                        {item.taken ? <StatusCounts counts={item} /> : null}
                      </div>
                      <Badge variant={item.taken ? "success" : "warning"}>
                        {t(item.taken ? "attendance.taken" : "attendance.notTaken")}
                      </Badge>
                      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl border bg-card p-8 text-center text-muted-foreground">{t("attendance.noClasses")}</p>
            )}
          </>
        )}
      </AsyncContent>
    </PageContainer>
  );
}
