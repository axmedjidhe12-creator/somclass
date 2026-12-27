import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CalendarCheck, ClipboardCheck, DoorOpen, TriangleAlert } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { Button } from "@/components/ui/button";
import { useGetClassesQuery } from "@/features/academics/api/academicsApiSlice";
import { ClosedNotice } from "@/features/attendance/components/attendanceUi";
import { Empty, Grid, InfoCard } from "@/features/dashboard/components/InfoCard";

/** Attendance and grades of the whole school, for the office. */
export function SchoolDay({ attendance, missing }) {
  const { t } = useTranslation();
  if (!attendance && missing === undefined) return null;
  return (
    <Grid>
      {attendance ? (
        <InfoCard
          to="/attendance"
          icon={CalendarCheck}
          tone="slate"
          label={t("dashboard.attendanceToday")}
          footer={
            attendance.closed
              ? t("dashboard.noSchoolToday")
              : t("attendance.doneOf", {
                  done: attendance.classes - attendance.waiting.length,
                  total: attendance.classes,
                })
          }
        >
          {attendance.rate === null ? "—" : `${attendance.rate}%`}
        </InfoCard>
      ) : null}
      {missing === undefined ? null : (
        <InfoCard
          to="/grades"
          icon={TriangleAlert}
          tone="rose"
          label={t("dashboard.gradesMissing")}
          footer={t("dashboard.gradesMissingHint")}
        >
          {missing}
        </InfoCard>
      )}
    </Grid>
  );
}

function AttendanceToTake({ attendance }) {
  const { t } = useTranslation();
  if (!attendance.classes) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t("dashboard.attendanceToday")}</h2>
      {attendance.closed ? <ClosedNotice closed={attendance.closed} /> : null}
      {attendance.closed ? null : attendance.waiting.length ? (
        <div className="grid gap-3 sm:flex sm:flex-wrap">
          {attendance.waiting.map(({ id, name }) => (
            <Button key={id} size="lg" nativeButton={false} render={<Link to={`/attendance/${id}`} />}>
              <ClipboardCheck />
              {t("attendance.ofClass", { name })}
            </Button>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("dashboard.attendanceDone")}</p>
      )}
    </section>
  );
}

/** What a teacher still has to do, and the classes they teach or lead. */
export function TeacherDay({ attendance, missing }) {
  const { t } = useTranslation();
  const query = useGetClassesQuery({});
  return (
    <>
      {attendance ? <AttendanceToTake attendance={attendance} /> : null}
      {missing === undefined ? null : (
        <Grid>
          <InfoCard
            to="/grades"
            icon={TriangleAlert}
            tone="rose"
            label={t("dashboard.gradesPending")}
            footer={t("dashboard.gradesPendingHint")}
          >
            {missing}
          </InfoCard>
        </Grid>
      )}
      <h2 className="text-lg font-semibold">{t("dashboard.myClasses")}</h2>
      <AsyncContent query={query}>
        {(classes) =>
          classes.length ? (
            <Grid>
              {classes.map((item) => (
                <InfoCard
                  key={item.id}
                  to={`/academics/classes/${item.id}`}
                  icon={DoorOpen}
                  label={t("classes.studentsTitle", { count: item.students })}
                >
                  {item.name}
                </InfoCard>
              ))}
            </Grid>
          ) : (
            <Empty>{t("classes.emptyOwn")}</Empty>
          )
        }
      </AsyncContent>
    </>
  );
}
